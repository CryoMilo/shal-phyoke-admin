-- Buying system: vendors, items, who takes part, who is off, and access.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values ('bd000000-0000-0000-0000-000000000001', 'b1@local.test'), ('bd000000-0000-0000-0000-000000000009', 'bboss@local.test');
insert into public.employees (id, name, phone, salary, is_active) values
  ('be000000-0000-0000-0000-000000000001', 'Zz One', '1', 1, true), ('be000000-0000-0000-0000-000000000002', 'Zz Two', '2', 1, true),
  ('be000000-0000-0000-0000-000000000003', 'Zz Gone', '3', 1, false), ('be000000-0000-0000-0000-000000000004', 'Zz Free', '4', 1, true);
insert into public.shop_accounts (id, username, kind, employee_id) values ('bd000000-0000-0000-0000-000000000001', 'byone', 'staff', 'be000000-0000-0000-0000-000000000001');
create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
create function pg_temp.v(p text) returns uuid language sql as $$ select id from public.buy_vendors where name = p and removed_at is null $$;
grant execute on all functions in schema pg_temp to authenticated;

select results_eq($$select name || '>' || category from public.buy_vendors order by position$$,
  $$values ('Makro>Makro'), ('Myanmar Zayy>Local dry goods'), ('Veg>Vegetables'), ('Packaging>Packaging'), ('Rice noodles>Rice noodles'), ('Emergency>Emergency')$$, 'six vendors with their Overheads category');
select is((select days from public.buy_vendors where name = 'Makro'), '{3,6}'::smallint[], 'Makro is ordered on Wednesday and Saturday');
select is((select count(*)::int from public.buy_vendors where days <> '{}' and name <> 'Makro'), 0, 'the other days are for the admin to set');
select throws_ok($$insert into public.buy_vendors (name, emergency) values ('Second', true)$$, '23505', null, 'one emergency vendor');
select throws_ok($$insert into public.buy_items (name_my, name_en, name_th, unit, kind) values ('က', 'A', ' ', 'kg', 'num')$$, '23514', null, 'all three names are needed');
select throws_ok($$insert into public.buy_items (name_my, name_en, name_th, unit, kind) values ('က', 'A', 'A', ' ', 'num')$$, '23514', null, 'the unit is needed');

update public.buy_items set employee_id = null;
insert into public.buy_items (name_my, name_en, name_th, unit, kind, employee_id, vendor_id)
select 'zz' || n, 'zz' || n, 'zz' || n, 'kg', 'num', ('be000000-0000-0000-0000-00000000000' || n)::uuid, pg_temp.v('Veg') from generate_series(1, 3) n;
select results_eq($$select t::text from public.buy_team() t order by 1$$, $$values ('be000000-0000-0000-0000-000000000001'), ('be000000-0000-0000-0000-000000000002')$$, 'the team: active with an item');

insert into public.employee_absences (employee_id, absence_date, points, kind, status) values
  ('be000000-0000-0000-0000-000000000001', '2027-03-01', 1, 'absent', 'approved'), ('be000000-0000-0000-0000-000000000002', '2027-03-01', 1, 'day_off', 'approved'),
  ('be000000-0000-0000-0000-000000000003', '2027-03-01', 0.5, 'absent', 'approved'), ('be000000-0000-0000-0000-000000000004', '2027-03-01', 1, 'day_off', 'waiting');
select results_eq($$select t::text from public.buy_off('2027-03-01') t order by 1$$, $$values ('be000000-0000-0000-0000-000000000001'), ('be000000-0000-0000-0000-000000000002')$$, 'off: approved whole days only');

select is((select count(*)::int from pg_policies where schemaname = 'realtime' and policyname = 'shop buying: staff receive'), 1, 'staff can receive the live signal');
select is((select value #> '{permissions,staff}' ? '/stock' and value #> '{permissions,admin}' ? '/buying' from public.app_settings where key = 'sidebar_permissions' and value ? 'permissions'),
  (select true from public.app_settings where key = 'sidebar_permissions' and value ? 'permissions'), 'the pages are on where pages were saved');

set local role authenticated;
select pg_temp.who(1);
select is((select count(*)::int from public.buy_vendors), 0, 'staff read no vendors');
select is((select count(*)::int from public.buy_items), 0, 'staff read no items');
select is((select count(*)::int from public.buy_rounds), 0, 'staff read no rounds');
select throws_ok($$insert into public.buy_items (name_my, name_en, name_th, unit, kind) values ('က', 'A', 'A', 'kg', 'num')$$, '42501', null, 'staff add no items');
select throws_ok($$insert into public.buy_rounds (vendor_id, order_on) values (gen_random_uuid(), '2027-03-01')$$, '42501', null, 'staff write no rounds');
select throws_ok($$select public.buy_tick()$$, '42501', null, 'nobody runs the minute job by hand');
select pg_temp.who(1, 'device');
select throws_ok($$select public.buy_mine()$$, '42501', null, 'a device account has no access');
select throws_ok($$select public.buy_emergency_add('{}')$$, '42501', null, 'nor to emergency orders');
select pg_temp.who(9, 'admin');
select lives_ok($$insert into public.buy_vendors (name, days, by_message, lang, intro) values ('Zz Shop', '{1}', true, 'th', 'Hello')$$, 'an admin adds a vendor');
select lives_ok($$update public.buy_vendors set name = 'Zz Shop 2' where name = 'Zz Shop'$$, 'and renames it');
select throws_ok($$update public.buy_vendors set emergency = false$$, '42501', null, 'but cannot switch the emergency mark');
select lives_ok($$insert into public.buy_items (name_my, name_en, name_th, unit, buy_unit, kind) values ('zzက', 'zzA', 'zzA', 'kg', 'kg', 'num')$$, 'an admin adds an item');
select lives_ok($$update public.buy_items set unit = 'pack' where name_en = 'zzA'$$, 'and changes its unit');
select throws_ok($$insert into public.buy_rounds (vendor_id, order_on) values (gen_random_uuid(), '2027-03-01')$$, '42501', null, 'rounds only through the functions');
reset role;
set local role anon;
select throws_ok($$select * from public.buy_items$$, '42501', null, 'visitors read nothing');
select throws_ok($$select public.buy_mine()$$, '42501', null, 'visitors call nothing');
select throws_ok($$select public.buy_board()$$, '42501', null, 'not the board either');
select * from finish();
rollback;
