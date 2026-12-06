-- Who can reach what: anon, a role-less user, device (pos / menu), staff, admin.
-- Run with `supabase test db` against the local stack (it wraps this file in a transaction).
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Fixtures, written as postgres (RLS bypassed).
insert into public.employees (id, name, phone, daily_rate) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Test Rider', '000', 1);
insert into public.customers (id, name) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Test Customer');
insert into public.orders (id, order_number) values ('aaaaaaaa-0000-0000-0000-000000000003', 'T-0001');
insert into public.print_jobs (order_no, items) values ('T-0001', '[]');
insert into public.order_requests (request_number, session_token, customer_name, customer_phone, delivery_address)
  values ('R-1', 'tok', 'x', 'x', 'x');
insert into public.monthly_overheads (month, category, description, amount) values ('2026-12-01', 'rent', 'test', 1);

create function pg_temp.claims(app jsonb, usr jsonb default '{}') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', 'bbbbbbbb-0000-0000-0000-000000000001', 'role', 'authenticated',
    'app_metadata', app, 'user_metadata', usr)::text, true);
$$;
grant execute on function pg_temp.claims(jsonb, jsonb) to anon, authenticated;

-- ── anon ────────────────────────────────────────────────────────────────
set local role anon;
select pg_temp.claims('{}');
select is((select count(*) from public.customers)::int, 0, 'anon: no customers');
select is((select count(*) from public.print_jobs)::int, 0, 'anon: no print_jobs');
select is((select count(*) from public.orders)::int, 0, 'anon: no orders');
select is((select count(*) from public.order_requests)::int, 0, 'anon: no order_requests');
select is((select count(*) from public.menu_items)::int, 0, 'anon: no menu_items');
select is((select count(*) from public.employees)::int, 0, 'anon: no employees');
select throws_ok($$insert into public.customers (name) values ('x')$$, '42501', null, 'anon: cannot insert customers');
select throws_ok($$insert into public.orders (order_number) values ('x')$$, '42501', null, 'anon: cannot insert orders');
select throws_ok($$select public.search_customers('a')$$, '42501', null, 'anon: cannot call search_customers');
select throws_ok($$select public.calculate_monthly_employee_bonuses('2026-12-01')$$, '42501', null, 'anon: cannot call bonus calc');
update public.print_jobs set status = 'done';
reset role;
select is((select count(*) from public.print_jobs where status = 'done' and order_no = 'T-0001')::int, 0, 'anon: cannot update print_jobs');

-- ── authenticated, role only in user_metadata (user-editable: must count for nothing) ──
set local role authenticated;
select pg_temp.claims('{}', '{"role":"admin"}');
select is((select count(*) from public.customers)::int, 0, 'user_metadata admin: no customers');
select is((select count(*) from public.orders)::int, 0, 'user_metadata admin: no orders');
select throws_ok($$insert into public.employees (name, phone, daily_rate) values ('x','x',1)$$, '42501', null, 'user_metadata admin: cannot insert employees');

-- ── device, POS only ───────────────────────────────────────────────────
select pg_temp.claims('{"role":"device","allowed_modules":["pos"]}');
select isnt((select count(*) from public.orders)::int, 0, 'device pos: reads orders');
select lives_ok($$insert into public.orders (order_number) values ('T-0002')$$, 'device pos: creates orders');
select lives_ok($$insert into public.print_jobs (order_no, items) values ('T-0002', '[]')$$, 'device pos: queues print jobs');
select is((select count(*) from public.print_jobs)::int, 0, 'device pos: print_jobs are insert-only');
select isnt((select count(*) from public.menu_items)::int, 0, 'device pos: reads menu');
select isnt((select count(*) from public.employees)::int, 0, 'device pos: reads employees (trip assignment)');
select isnt((select count(*) from public.customers)::int, 0, 'device pos: reads customers');
select throws_ok($$insert into public.menu_items (name_burmese, name_english, price, category) values ('x','x',1,'Rice')$$, '42501', null, 'device pos: cannot add menu items');
select is((select count(*) from public.monthly_overheads)::int, 0, 'device pos: no overheads');
select throws_ok($$insert into public.daily_expenses (category, amount) values ('x', 1)$$, '42501', null, 'device pos: no expenses');

-- ── device, Menu only ──────────────────────────────────────────────────
select pg_temp.claims('{"role":"device","allowed_modules":["menu"]}');
select lives_ok($$insert into public.menu_items (name_burmese, name_english, price, category) values ('t','t',1,'Rice')$$, 'device menu: adds menu items');
select is((select count(*) from public.orders)::int, 0, 'device menu: no orders');
select is((select count(*) from public.customers)::int, 0, 'device menu: no customers');

-- ── staff ──────────────────────────────────────────────────────────────
select pg_temp.claims('{"role":"staff"}');
select lives_ok($$insert into public.daily_expenses (category, amount) values ('x', 1)$$, 'staff: adds expenses');
select isnt((select count(*) from public.order_requests)::int, 0, 'staff: reads QR requests');
select throws_ok($$insert into public.monthly_overheads (month, category, description, amount) values ('2026-12-01','rent','x',1)$$, '42501', null, 'staff: cannot add overheads');
select throws_ok($$insert into public.employees (name, phone, daily_rate) values ('x','x',1)$$, '42501', null, 'staff: cannot add employees');
select lives_ok($$select public.search_customers('Test')$$, 'staff: search_customers works');
select is((select count(*) from public.print_jobs)::int, 0, 'staff: print_jobs are insert-only');

-- ── admin ──────────────────────────────────────────────────────────────
select pg_temp.claims('{"role":"admin"}');
select lives_ok($$insert into public.employees (name, phone, daily_rate) values ('y','y',1)$$, 'admin: adds employees');
select lives_ok($$update public.app_settings set updated_at = now()$$, 'admin: edits settings');
select isnt((select count(*) from public.monthly_overheads)::int, 0, 'admin: reads overheads');
select lives_ok($$select public.get_customer_dashboard_overview()$$, 'admin: customer dashboard works');
reset role;

select * from finish();
rollback;
