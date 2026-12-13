-- Phase 4: Employees page (docs/overhaul/phase4-employees-design.md). Runs on stage 2 night with the
-- other phase 4 migrations.

-- ── Who am I: the employee linked to the signed-in shop account ──
create function public.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select a.employee_id from public.shop_accounts a where a.id = auth.uid()
$$;
revoke execute on function public.my_employee_id() from public, anon;
grant execute on function public.my_employee_id() to authenticated;

-- ── employees: more details, and private to admins plus each person's own row ──
alter table public.employees
  add column birthday date,
  add column shift_start time,
  add column shift_end time,
  add column photo_path text,
  add column bank_name text,
  add column bank_account text;

-- Every POS account could read every salary; birthdays (the starting PIN) and bank numbers join them now.
drop policy "employees: pos select" on public.employees;
create policy "employees: own select" on public.employees for select to authenticated
  using (id = (select public.my_employee_id()));

-- True while the PIN is still one the admin set (the starting PIN is the birthday); staff-accounts sets
-- it with must_change_pin and clears it when the person changes their PIN. Existing accounts: from the auth flag.
alter table public.shop_accounts add column pin_change_required boolean not null default false;
update public.shop_accounts a set pin_change_required = true
from auth.users u where u.id = a.id and coalesce((u.raw_app_meta_data ->> 'must_change_pin')::boolean, false);

-- What every shop account may know about the team: names, photos, birthdays without the year.
create function public.staff_directory() returns table (
  id uuid, name text, "position" text, photo_path text, is_active boolean,
  birthday_today boolean, birthday_this_week boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not public.is_shop() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select e.id, e.name, e.position, e.photo_path, e.is_active,
      coalesce(b.shown and to_char(e.birthday, 'MM-DD') = to_char(v_today, 'MM-DD'), false),
      coalesce(b.shown and exists (select 1 from generate_series(v_today, v_today + 6, interval '1 day') d
                       where to_char(d, 'MM-DD') = to_char(e.birthday, 'MM-DD')), false)
    from public.employees e
    -- The birthday is the starting PIN: hide it while the person still has to change their PIN.
    cross join lateral (select not exists (select 1 from public.shop_accounts a
                                           where a.employee_id = e.id and a.pin_change_required) as shown) b
    order by e.name;
end;
$$;
revoke execute on function public.staff_directory() from public, anon;
grant execute on function public.staff_directory() to authenticated;

-- A staff member may change only their own photo.
create function public.set_my_photo(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.my_employee_id();
begin
  if v_me is null or p_path is null or split_part(p_path, '/', 1) <> v_me::text then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.employees set photo_path = p_path, updated_at = now() where id = v_me;
end;
$$;
revoke execute on function public.set_my_photo(text) from public, anon;
grant execute on function public.set_my_photo(text) to authenticated;

-- ── Time off: absences and day-off requests in one table ──
alter table public.employee_absences
  add column kind text not null default 'absent' check (kind in ('absent', 'day_off')),
  add column status text not null default 'approved' check (status in ('waiting', 'approved', 'declined')),
  add column deducted boolean not null default true,
  add column decline_reason text,
  add column request_id uuid,
  add column requested_at timestamptz;

drop policy "employee_absences: staff select" on public.employee_absences;
drop policy "employee_absences: staff insert" on public.employee_absences;
create policy "employee_absences: own select" on public.employee_absences for select to authenticated
  using (employee_id = (select public.my_employee_id()));
create policy "employee_absences: own request" on public.employee_absences for insert to authenticated
  with check (employee_id = (select public.my_employee_id()) and kind = 'day_off' and status = 'waiting' and deducted);

-- ── Documents ──
create table public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  doc_type text not null check (doc_type in ('passport', 'visa', 'work_permit', 'pink_card', 'contract', 'other')),
  title text not null,
  expires_on date,
  note text,
  files jsonb not null default '[]'::jsonb,
  replaced_by uuid references public.employee_documents (id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index employee_documents_employee on public.employee_documents (employee_id);
create index employee_documents_replaced_by on public.employee_documents (replaced_by);
alter table public.employee_documents enable row level security;
create policy "employee_documents: admin all" on public.employee_documents for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "employee_documents: own current" on public.employee_documents for select to authenticated
  using (employee_id = (select public.my_employee_id()) and replaced_by is null);

-- ── Advances ──
create table public.employee_advances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  paid_on date not null default ((now() at time zone 'Asia/Bangkok')::date),
  note text,
  created_at timestamptz not null default now()
);
create index employee_advances_employee_paid_on on public.employee_advances (employee_id, paid_on);
alter table public.employee_advances enable row level security;
create policy "employee_advances: admin all" on public.employee_advances for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Payslips: one per employee per month; drafts are computed on the page, never stored ──
create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  month date not null check (extract(day from month) = 1),
  number text unique,
  status text not null default 'generated' check (status in ('generated', 'paid')),
  pay_method text not null check (pay_method in ('cash', 'bank')),
  bank_name text,
  bank_account text,
  working_days int check (working_days between 0 and 31),
  reward boolean not null default false,
  manual_lines jsonb not null default '[]'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  net numeric(10,2) not null,
  generated_at timestamptz not null default now(),
  paid_at timestamptz,
  edited_after_paid_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (employee_id, month)
);
alter table public.payslips enable row level security;
create policy "payslips: admin all" on public.payslips for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "payslips: own paid" on public.payslips for select to authenticated
  using (employee_id = (select public.my_employee_id()) and status = 'paid');

-- PS-YYYY-MM-NNN, numbered in the order they are generated.
create function public.payslips_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.number := 'PS-' || to_char(new.month, 'YYYY-MM') || '-' || lpad(
      ((select count(*) from public.payslips p where p.month = new.month) + 1)::text, 3, '0');
  else
    new.number := old.number;
    new.updated_at := now();
    if old.status = 'paid' and new.status = 'paid' then
      new.edited_after_paid_at := now();
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.payslips_number() from public, anon, authenticated;
create trigger payslips_number before insert or update on public.payslips
  for each row execute function public.payslips_number();

-- Paid: the payslip keeps the trip totals, so the month's trips for that person can go. Deleted directly,
-- not through delete_trip(), so the orders keep delivery_fee_paid and delivery_provider. Only trips recorded
-- before the payslip was last saved (its totals): a later trip stays for the next payslip.
create function public.mark_payslip_paid(p_payslip_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_slip public.payslips;
  v_saved timestamptz;
  v_deleted int;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Read before the update: payslips_number() sets updated_at to now() on it.
  select updated_at into v_saved from public.payslips where id = p_payslip_id;
  update public.payslips set status = 'paid', paid_at = now()
  where id = p_payslip_id and status = 'generated'
  returning * into v_slip;
  if v_slip.id is null then
    raise exception 'payslip not found or already paid' using errcode = 'P0001';
  end if;
  delete from public.delivery_trips t
  where t.employee_id = v_slip.employee_id
    and t.created_at >= (v_slip.month::timestamp at time zone 'Asia/Bangkok')
    and t.created_at < ((v_slip.month + interval '1 month')::timestamp at time zone 'Asia/Bangkok')
    and t.created_at <= v_saved;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke execute on function public.mark_payslip_paid(uuid) from public, anon;
grant execute on function public.mark_payslip_paid(uuid) to authenticated;

-- ── What needs the admin's attention, per active employee (Staff tags and the sidebar dot) ──
create function public.employee_attention() returns table (
  employee_id uuid, expired int, expiring int, waiting int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select e.id,
      (select count(*)::int from public.employee_documents d
        where d.employee_id = e.id and d.replaced_by is null and d.expires_on < v_today),
      (select count(*)::int from public.employee_documents d
        where d.employee_id = e.id and d.replaced_by is null and d.expires_on between v_today and v_today + 30),
      (select count(distinct coalesce(a.request_id, a.id))::int from public.employee_absences a
        where a.employee_id = e.id and a.status = 'waiting')
    from public.employees e
    where e.is_active;
end;
$$;
revoke execute on function public.employee_attention() from public, anon;
grant execute on function public.employee_attention() to authenticated;

-- ── Trips ──
-- Months replace "reset all trips".
drop function public.reset_all_trips();
-- Damian: trips up to the end of November 2026 go at launch; December is the first month paid on Payslips.
delete from public.delivery_trips where created_at < '2026-12-01 00:00:00+07';

-- Trip fees now feed payslips. POS accounts keep recording trips (create_staff_trip, definer) and reading
-- them, but only admins move, delete or edit a trip.
drop policy "delivery_trips: pos all" on public.delivery_trips;
create policy "delivery_trips: pos select" on public.delivery_trips for select to authenticated using ((select public.can_use('pos')));
create policy "delivery_trips: admin all" on public.delivery_trips for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.delete_trip(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'admins only' using errcode = '42501'; end if;
  update public.orders
  set delivery_trip_id = null, delivery_fee_paid = false, delivery_provider = null
  where delivery_trip_id = p_trip_id;
  delete from public.delivery_trips where id = p_trip_id;
end;
$$;

create or replace function public.transfer_trip(p_trip_id uuid, p_employee_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'admins only' using errcode = '42501'; end if;
  update public.delivery_trips set employee_id = p_employee_id where id = p_trip_id;
end;
$$;

-- ── Storage: private buckets ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('employee-documents', 'employee-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('employee-photos', 'employee-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "employee-documents: admin all" on storage.objects for all to authenticated
  using (bucket_id = 'employee-documents' and (select public.is_admin()))
  with check (bucket_id = 'employee-documents' and (select public.is_admin()));
create policy "employee-documents: own read" on storage.objects for select to authenticated
  using (bucket_id = 'employee-documents' and (storage.foldername(name))[1] = (select public.my_employee_id())::text);

create policy "employee-photos: shop read" on storage.objects for select to authenticated
  using (bucket_id = 'employee-photos' and (select public.is_shop()));
create policy "employee-photos: admin write" on storage.objects for all to authenticated
  using (bucket_id = 'employee-photos' and (select public.is_admin()))
  with check (bucket_id = 'employee-photos' and (select public.is_admin()));
create policy "employee-photos: own write" on storage.objects for insert to authenticated
  with check (bucket_id = 'employee-photos' and (storage.foldername(name))[1] = (select public.my_employee_id())::text);
