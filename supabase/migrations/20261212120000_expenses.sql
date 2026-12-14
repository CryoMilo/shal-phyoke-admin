-- Phase 4: Daily expenses without categories (docs/overhaul/phase4-expenses-design.md). Runs on
-- stage 2 night with the other phase 4 migrations.

-- "What for" lives in description; the old categories were really names.
update public.daily_expenses set description = category where coalesce(trim(description), '') = '';
alter table public.daily_expenses alter column category drop not null;
-- Paid from: cash drawer or admin transfer. No CHECK: old pages write "bank" until they reload.
update public.daily_expenses set paid_by = 'admin_transfer' where paid_by in ('bank', 'oak', 'ei');

-- Who entered it, by name, set by the database the way orders set created_by_name.
alter table public.daily_expenses add column recorded_by_name text;
update public.daily_expenses d set recorded_by_name = coalesce(
  (select e.name from public.shop_accounts a join public.employees e on e.id = a.employee_id where a.id = d.recorded_by),
  (select a.username from public.shop_accounts a where a.id = d.recorded_by),
  (select u.email from auth.users u where u.id = d.recorded_by))
where d.recorded_by is not null;

create function public.daily_expenses_set_recorder() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.recorded_by := auth.uid();
      new.recorded_by_name := public.current_actor_name();
    else
      new.recorded_by := old.recorded_by;
      new.recorded_by_name := old.recorded_by_name;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.daily_expenses_set_recorder() from public, anon, authenticated;
create trigger daily_expenses_set_recorder before insert or update on public.daily_expenses
  for each row execute function public.daily_expenses_set_recorder();

-- ── Access: admins everything; other staff only today's and yesterday's rows (Bangkok) ──
create function public.expense_day_open(d date) returns boolean
language sql stable security invoker set search_path = '' as $$
  select d between (now() at time zone 'Asia/Bangkok')::date - 1 and (now() at time zone 'Asia/Bangkok')::date
$$;
grant execute on function public.expense_day_open(date) to authenticated;

drop policy "daily_expenses: staff all" on public.daily_expenses;
create policy "daily_expenses: admin all" on public.daily_expenses for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "daily_expenses: staff recent" on public.daily_expenses for all to authenticated
  using ((select public.is_staff()) and public.expense_day_open(date))
  with check ((select public.is_staff()) and public.expense_day_open(date));

-- ── Suggestions: every past name, most used first, with its last amount ──
-- Definer so staff get names and amounts without reading old rows.
create function public.expense_suggestions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', name, 'uses', uses, 'last_amount', last_amount, 'hidden', hidden)
                     order by uses desc, last_at desc)
    from (
      select g.*, exists (select 1 from public.suggestion_hidden h
                          where h.kind = 'expense' and lower(h.text) = g.key) as hidden
      from (
        select lower(trim(e.description)) as key,
               (array_agg(trim(e.description) order by e.date desc, e.created_at desc))[1] as name,
               count(*) as uses,
               (array_agg(e.amount order by e.date desc, e.created_at desc))[1] as last_amount,
               max(e.date) as last_at
        from public.daily_expenses e
        where coalesce(trim(e.description), '') <> ''
        group by lower(trim(e.description))
      ) g
    ) s), '[]'::jsonb);
end;
$$;
revoke execute on function public.expense_suggestions() from public, anon;
grant execute on function public.expense_suggestions() to authenticated;
