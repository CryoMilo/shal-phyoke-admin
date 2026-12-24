-- Phase 4: Employees — privacy of employee rows, staff directory, time off requests, documents,
-- payslips and Mark paid deleting the month's trips.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);
delete from public.delivery_trips; delete from public.staff_mistake_shares; delete from public.employees; -- the local seed's demo data; rolled back with the test

insert into auth.users (id, email) values
  ('ba000000-0000-0000-0000-000000000001', 'staffa@local.test'),
  ('ba000000-0000-0000-0000-000000000002', 'admina@local.test'),
  ('ba000000-0000-0000-0000-000000000003', 'devicea@local.test');
insert into public.employees (id, name, phone, salary, birthday, bank_name, bank_account) values
  ('ea000000-0000-0000-0000-000000000001', 'Ma Hnin', '081', 14000, (now() at time zone 'Asia/Bangkok')::date - interval '25 years', 'SCB', '1110937'),
  ('ea000000-0000-0000-0000-000000000002', 'Ko Zaw', '082', 13000, '1998-01-01', null, null);
insert into public.shop_accounts (id, username, kind, employee_id, pin_change_required) values
  ('ba000000-0000-0000-0000-000000000001', 'hnin', 'staff', 'ea000000-0000-0000-0000-000000000001', true);
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('ba000000-0000-0000-0000-000000000003', 'tablet', 'device', array['pos']);

create function pg_temp.as_user(id uuid, role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', id, 'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', role, 'allowed_modules', jsonb_build_array('pos')))::text, true);
$$;
grant execute on function pg_temp.as_user(uuid, text) to authenticated;

-- Trips: two in November (Bangkok, month edges), one in December, one for someone else.
insert into public.delivery_trips (employee_id, trip_fee, created_at) values
  ('ea000000-0000-0000-0000-000000000001', 20, '2026-11-01 00:30:00+07'),
  ('ea000000-0000-0000-0000-000000000001', 20, '2026-11-30 23:30:00+07'),
  ('ea000000-0000-0000-0000-000000000001', 20, '2026-12-01 00:10:00+07'),
  ('ea000000-0000-0000-0000-000000000002', 20, '2026-11-10 12:00:00+07');

select hasnt_function('public', 'reset_all_trips', 'reset all trips is gone');
select has_column('public', 'employees', 'bank_account', 'employees have a bank account number');

set local role authenticated;

-- ── A staff member ──
select pg_temp.as_user('ba000000-0000-0000-0000-000000000001', 'staff');
select is((select count(*)::int from public.employees), 1, 'staff read only their own employee row');
select is((select bank_account from public.employees), '1110937', 'their own row includes their bank');
select is((select count(*)::int from public.staff_directory() where name in ('Ma Hnin', 'Ko Zaw')), 2, 'the directory lists everyone');
select is((select birthday_today from public.staff_directory() where name = 'Ma Hnin'), false,
  'a birthday stays hidden while the starting PIN (the birthday) is unchanged');
reset role;
update public.shop_accounts set pin_change_required = false where username = 'hnin';
set local role authenticated;
select pg_temp.as_user('ba000000-0000-0000-0000-000000000001', 'staff');
select is((select birthday_today from public.staff_directory() where name = 'Ma Hnin'), true, 'after the PIN change, the directory shows a birthday is today');
select lives_ok($$insert into public.employee_absences (employee_id, absence_date, kind, status, reason)
  values ('ea000000-0000-0000-0000-000000000001', '2026-12-26', 'day_off', 'waiting', 'Wedding')$$,
  'staff ask for a day off');
select throws_ok($$insert into public.employee_absences (employee_id, absence_date, kind, status)
  values ('ea000000-0000-0000-0000-000000000001', '2026-12-27', 'day_off', 'approved')$$, '42501', null,
  'staff cannot approve their own day off');
select throws_ok($$insert into public.employee_absences (employee_id, absence_date, kind, status)
  values ('ea000000-0000-0000-0000-000000000002', '2026-12-27', 'day_off', 'waiting')$$, '42501', null,
  'staff cannot ask for someone else');
select throws_ok($$select public.set_my_photo('ea000000-0000-0000-0000-000000000002/1.jpg')$$, '42501', null,
  'staff cannot set someone else''s photo');
select lives_ok($$select public.set_my_photo('ea000000-0000-0000-0000-000000000001/1.jpg')$$, 'staff set their own photo');
select throws_ok($$select public.mark_payslip_paid(gen_random_uuid())$$, '42501', null, 'staff cannot mark payslips paid');
select throws_ok($$select * from public.employee_attention()$$, '42501', null, 'staff cannot read the attention list');

-- ── A shop tablet ──
select pg_temp.as_user('ba000000-0000-0000-0000-000000000003', 'device');
select is((select count(*)::int from public.employees), 0, 'a device reads no employee rows');
select ok((select count(*) from public.staff_directory()) >= 2, 'a device reads the directory for trips');

-- ── An admin ──
select pg_temp.as_user('ba000000-0000-0000-0000-000000000002', 'admin');
insert into public.employee_documents (employee_id, doc_type, title, expires_on) values
  ('ea000000-0000-0000-0000-000000000001', 'visa', 'Visa', (now() at time zone 'Asia/Bangkok')::date + 18),
  ('ea000000-0000-0000-0000-000000000001', 'work_permit', 'Work permit', (now() at time zone 'Asia/Bangkok')::date - 3);
select is((select row(expired, expiring, waiting)::text from public.employee_attention()
  where employee_id = 'ea000000-0000-0000-0000-000000000001'), '(1,1,1)', 'attention: expired, expiring, waiting');
insert into public.payslips (id, employee_id, month, pay_method, net) values
  ('fa000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000001', '2026-11-01', 'bank', 14040);
select is((select number from public.payslips), 'PS-2026-11-001', 'payslips are numbered by month');
select is(public.mark_payslip_paid('fa000000-0000-0000-0000-000000000001'), 2, 'Mark paid deletes that month''s trips (Bangkok time)');
select is((select count(*)::int from public.delivery_trips), 2, 'other months and other people keep their trips');

-- A trip recorded after the payslip was last saved isn't in its totals, so Mark paid keeps it.
insert into public.payslips (id, employee_id, month, pay_method, net) values
  ('fa000000-0000-0000-0000-000000000002', 'ea000000-0000-0000-0000-000000000002', '2026-11-01', 'bank', 9000);
reset role;
set local session_replication_role = replica;
update public.payslips set updated_at = '2026-11-20 12:00:00+07' where id = 'fa000000-0000-0000-0000-000000000002';
set local session_replication_role = origin;
insert into public.delivery_trips (employee_id, trip_fee, created_at) values ('ea000000-0000-0000-0000-000000000002', 20, '2026-11-25 12:00:00+07');
set local role authenticated;
select is(public.mark_payslip_paid('fa000000-0000-0000-0000-000000000002'), 1, 'Mark paid deletes only the trips the payslip counted');
select is((select count(*)::int from public.delivery_trips where employee_id = 'ea000000-0000-0000-0000-000000000002'), 1, 'the later trip stays for the next payslip');
update public.payslips set net = 14100 where id = 'fa000000-0000-0000-0000-000000000001';
select isnt((select edited_after_paid_at from public.payslips where id = 'fa000000-0000-0000-0000-000000000001'), null, 'editing a paid payslip is recorded');

-- ── The staff member again ──
select pg_temp.as_user('ba000000-0000-0000-0000-000000000001', 'staff');
select is((select count(*)::int from public.payslips), 1, 'staff see their own paid payslip');
select is((select count(*)::int from public.employee_documents), 2, 'staff see their own current documents');

select * from finish();
