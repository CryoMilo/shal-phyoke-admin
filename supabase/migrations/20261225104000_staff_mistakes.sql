-- Order mistakes (Damian, 2026-12-24; docs/overhaul/2026-12-24-staff-penalties-design.md).
-- An admin picks who is responsible; the cost is split by salary and comes off that month's payslips.

create table public.staff_mistakes (
  id uuid primary key default gen_random_uuid(),
  what text not null check (length(what) between 1 and 120),
  amount int not null check (amount > 0),
  happened_on date not null,
  order_ref text check (length(order_ref) <= 20),
  added_by text,
  created_at timestamptz not null default now()
);
create index staff_mistakes_day on public.staff_mistakes (happened_on);

create table public.staff_mistake_shares (
  mistake_id uuid not null references public.staff_mistakes (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  amount int not null check (amount >= 0),
  pay_month date not null check (extract(day from pay_month) = 1), -- the payslip it comes off
  primary key (mistake_id, employee_id)
);
create index staff_mistake_shares_pay on public.staff_mistake_shares (employee_id, pay_month);

alter table public.staff_mistakes enable row level security;
alter table public.staff_mistake_shares enable row level security;
revoke all on public.staff_mistakes, public.staff_mistake_shares from anon, authenticated;
grant select on public.staff_mistakes, public.staff_mistake_shares to authenticated;
create policy "staff_mistakes: admin select" on public.staff_mistakes for select to authenticated using ((select public.is_admin()));
create policy "staff_mistake_shares: admin select" on public.staff_mistake_shares for select to authenticated using ((select public.is_admin()));

-- Is this a day the shop opens? (Settings; Monday to Saturday when it was never saved, as in src/constants.)
create function public.is_shop_day(p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.value -> 'openingDays' from public.app_settings s where s.key = 'sidebar_permissions'), '[1,2,3,4,5,6]'::jsonb)
    @> to_jsonb(extract(dow from p_date)::int)
$$;

create function public.mistake_locked(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_mistake_shares s
    join public.payslips p on p.employee_id = s.employee_id and p.month = s.pay_month and p.status = 'paid'
    where s.mistake_id = p_id)
$$;

-- Adds a mistake, or changes one (p_id) and splits it again. src/components/penalties/mistakeLogic.js previews the same split.
create function public.save_mistake(p_id uuid, p_what text, p_amount int, p_date date, p_order text, p_people uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_month date := date_trunc('month', p_date)::date;
  v_open_days int;
begin
  perform public.require_admin();
  -- Against a payslip being marked paid at the same moment.
  perform pg_advisory_xact_lock(hashtext('staff_mistakes'));
  if nullif(trim(p_what), '') is null then raise exception 'Say what happened'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount'; end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Bangkok')::date then raise exception 'That day hasn''t come yet'; end if;
  if coalesce(cardinality(p_people), 0) = 0
     or exists (select 1 from unnest(p_people) x where not exists (select 1 from public.employees e where e.id = x)) then
    raise exception 'Choose who is responsible';
  end if;

  if v_id is null then
    insert into public.staff_mistakes (what, amount, happened_on, order_ref, added_by)
    values (trim(p_what), p_amount, p_date, nullif(trim(p_order), ''), public.my_sign_in_name()) returning id into v_id;
  else
    if public.mistake_locked(v_id) then raise exception 'Part of this is already paid, so it can''t be changed'; end if;
    update public.staff_mistakes set what = trim(p_what), amount = p_amount, happened_on = p_date, order_ref = nullif(trim(p_order), '') where id = v_id;
    if not found then raise exception 'This mistake was deleted'; end if;
    delete from public.staff_mistake_shares where mistake_id = v_id;
  end if;

  select count(*) into v_open_days from generate_series(v_month, v_month + interval '1 month' - interval '1 day', '1 day') d where public.is_shop_day(d::date);
  -- Whole baht: round down, then one more baht each to the largest remainders, so the shares add up. In satang, so it's exact.
  with w as (
    select e.id, round(coalesce(e.salary, e.daily_rate * v_open_days) * 100)::bigint as pay
    from public.employees e where e.id = any (p_people)
  ), t as (
    select w.id, case when sum(w.pay) over () > 0 then w.pay else 1 end as pay from w
  ), s as (
    select t.id, div(p_amount * t.pay, sum(t.pay) over ()) as low, mod(p_amount * t.pay, sum(t.pay) over ()) as rest from t
  ), r as (
    select s.id, s.low::int as low, row_number() over (order by s.rest desc, s.id) as place,
      p_amount - (sum(s.low) over ())::int as left_over from s
  )
  insert into public.staff_mistake_shares (mistake_id, employee_id, amount, pay_month)
  select v_id, r.id, r.low + case when r.place <= r.left_over then 1 else 0 end,
    -- The first month from the mistake's own that isn't paid yet.
    (select m::date from generate_series(v_month, v_month + interval '10 years', '1 month') m
      where not exists (select 1 from public.payslips p where p.employee_id = r.id and p.month = m::date and p.status = 'paid') order by m limit 1)
  from r;
  return v_id;
end $$;

create function public.delete_mistake(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtext('staff_mistakes'));
  if public.mistake_locked(p_id) then raise exception 'Part of this is already paid, so it can''t be changed'; end if;
  delete from public.staff_mistakes where id = p_id;
end $$;

create function public.list_mistakes(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('locked', public.mistake_locked(m.id),
      'shares', (select jsonb_agg(jsonb_build_object('employee_id', s.employee_id, 'amount', s.amount, 'pay_month', s.pay_month) order by s.amount desc, s.employee_id)
        from public.staff_mistake_shares s where s.mistake_id = m.id)) order by m.happened_on desc, m.created_at desc), '[]'::jsonb)
    from public.staff_mistakes m
    where m.happened_on >= date_trunc('month', p_month)::date and m.happened_on < (date_trunc('month', p_month) + interval '1 month')::date);
end $$;

-- A payslip is a saved copy. If a mistake was added, changed or deleted since, paying it would lose or double a share.
create function public.payslip_mistakes_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('staff_mistakes'));
  if exists (
    select 1 from (select s.mistake_id::text as id, s.amount::numeric as amount from public.staff_mistake_shares s
                   where s.employee_id = new.employee_id and s.pay_month = new.month and s.amount > 0) a
    full join (select l ->> 'id' as id, -(l ->> 'amount')::numeric as amount from jsonb_array_elements(new.lines) l where l ->> 'kind' = 'mistake') b using (id)
    where a.amount is distinct from b.amount
  ) then
    raise exception 'The mistakes on this payslip changed. Open it, check it and save first';
  end if;
  return new;
end $$;
create trigger payslips_mistakes_match before update on public.payslips
  for each row when (old.status <> 'paid' and new.status = 'paid') execute function public.payslip_mistakes_match();

revoke execute on function public.is_shop_day(date), public.mistake_locked(uuid), public.save_mistake(uuid, text, int, date, text, uuid[]),
  public.delete_mistake(uuid), public.list_mistakes(date), public.payslip_mistakes_match() from public, anon, authenticated;
grant execute on function public.save_mistake(uuid, text, int, date, text, uuid[]), public.delete_mistake(uuid), public.list_mistakes(date) to authenticated;
