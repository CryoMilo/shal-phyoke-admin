-- Closed days: who sets them, where counts go, which orders are skipped, and what customers are told.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email) values ('bd000000-0000-0000-0000-000000000009', 'bboss@local.test');
insert into public.employees (id, name, phone, salary, is_active) values ('be000000-0000-0000-0000-000000000001', 'Zz 1', '1', 1, true);
insert into public.shop_accounts (id, username, kind, employee_id) values ('bd000000-0000-0000-0000-000000000009', 'byone', 'staff', 'be000000-0000-0000-0000-000000000001');
create function pg_temp.who(role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-000000000009', 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
create function pg_temp.bkk(p text) returns timestamptz language sql as $$ select p::timestamp at time zone 'Asia/Bangkok' $$;
create function pg_temp.r(p text, d date) returns public.buy_rounds language sql as $$ select r from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = p and r.order_on = d $$;
create function pg_temp.sounds() returns int language sql as $$ select count(*)::int from realtime.messages where topic = 'shop-sound-alerts' and payload ->> 'sound' = 'stock_check' $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
grant execute on all functions in schema pg_temp to authenticated;

delete from public.closed_days;
delete from public.buy_rounds;
delete from public.buy_items;
update public.buy_vendors set days = '{}';
delete from realtime.messages where topic = 'shop-sound-alerts';
insert into public.app_settings (key, value) values ('sidebar_permissions', '{"openingDays":[1,2,3,4,5,6]}')
on conflict (key) do update set value = public.app_settings.value || '{"openingDays":[1,2,3,4,5,6]}';

-- Who may set them.
set local role authenticated;
select pg_temp.who('staff');
select throws_ok($$insert into public.closed_days (from_day, to_day) values ('2027-04-13', '2027-04-15')$$, '42501', null, 'staff cannot close the shop');
select pg_temp.who('admin');
select lives_ok($$insert into public.closed_days (from_day, to_day, why) values ('2027-04-13', '2027-04-15', 'Songkran')$$, 'an admin can');
select throws_ok($$insert into public.closed_days (from_day, to_day) values ('2027-04-15', '2027-04-16')$$, '23P01', null, 'not the same day twice');
select throws_ok($$insert into public.closed_days (from_day, to_day) values ('2027-05-02', '2027-05-01')$$, '23514', null, 'the last day is not before the first');
select is((select count(*)::int from public.closed_days), 1, 'admins see them');
select pg_temp.who('staff');
select is((select count(*)::int from public.closed_days), 0, 'staff do not see them or why');
select throws_ok($$select public.shop_reopens('2027-04-13')$$, '42501', null, 'the helpers are not open to logins');
reset role;

-- 2027-04-13 is a Tuesday, the 11th a Sunday.
select is(public.shop_reopens('2027-04-13'), '2027-04-16'::date, 'opens again after the last closed day');
select is(public.shop_reopens('2027-04-12'), null, 'not closed: nothing to say');
select is(public.shop_reopens('2027-04-11'), null, 'a normal Sunday stays as it is');
select is(public.is_shop_day('2027-04-13'), true, 'pay still counts it as before');
select is(public.buy_count_on('2027-04-16', 1, '2027-04-10'), '2027-04-12'::date, 'counted the last open day before');
select is(public.buy_count_on('2027-04-16', 1, '2027-04-13'), '2027-04-16'::date, 'closed too late for that: the morning it opens');
select is(public.buy_count_on('2027-04-20', 1, '2027-04-10'), '2027-04-19'::date, 'other orders do not move');

insert into public.buy_vendors (name, days, count_by, order_at, days_before) values ('Zz Wed', '{3,6}', '22:00', '09:00', 1), ('Zz Fri', '{5}', '22:00', '09:00', 1);
insert into public.buy_items (name_my, name_en, name_th, unit, kind, employee_id, vendor_id)
select n, n, n, 'kg', 'num', 'be000000-0000-0000-0000-000000000001', (select id from public.buy_vendors where name = n) from unnest(array['Zz Wed', 'Zz Fri']) n;
select is(public.buy_next_order((select id from public.buy_vendors where name = 'Zz Wed'), pg_temp.bkk('2027-04-12 12:00')), '2027-04-17'::date, 'an order on a closed day is skipped');

-- Mint tells admins on the last open morning.
select public.buy_tick(pg_temp.bkk('2027-04-12 08:59'));
select is((select told_at from public.closed_days), null, 'not told yet');
select is((pg_temp.r('Zz Fri', '2027-04-16')).count_by, pg_temp.bkk('2027-04-12 22:00'), 'Friday is counted on Monday evening');
select public.buy_tick(pg_temp.bkk('2027-04-12 09:00'));
select isnt((select told_at from public.closed_days), null, 'told at 09:00 the day before');
select is((pg_temp.r('Zz Wed', '2027-04-14')).id, null, 'no count for the skipped order');

-- Closed today, after the count opened (New Year 2027, a Friday).
delete from public.buy_rounds;
update public.buy_vendors set days = '{}' where name = 'Zz Fri';
select public.buy_tick(pg_temp.bkk('2027-01-01 07:00'));
insert into public.closed_days (from_day, to_day) values ('2027-01-01', '2027-01-01');
select public.buy_tick(pg_temp.bkk('2027-01-01 20:30'));
select is((pg_temp.r('Zz Wed', '2027-01-02')).count_by, pg_temp.bkk('2027-01-02 10:30'), 'the open count moves to the next morning');
select is(pg_temp.sounds(), 0, 'and nothing sounds while closed');
delete from public.closed_days where from_day = '2027-01-01';
select public.buy_tick(pg_temp.bkk('2027-01-01 20:31'));
select is((pg_temp.r('Zz Wed', '2027-01-02')).count_by, pg_temp.bkk('2027-01-01 22:00'), 'open after all: back to tonight');
select is((select (r.sounded, r.moved_from is null)::text from public.buy_rounds r), '(1,t)', 'without the reminder it missed');

-- Closed before it opened, but too late to count the day before.
delete from public.buy_rounds;
insert into public.closed_days (from_day, to_day) values ('2027-01-01', '2027-01-01');
select public.buy_tick(pg_temp.bkk('2027-01-01 12:00'));
select is((select count(*)::int from public.buy_rounds), 0, 'nothing opens on a closed day');
select public.buy_tick(pg_temp.bkk('2027-01-02 07:00'));
select is((pg_temp.r('Zz Wed', '2027-01-02')).count_by, pg_temp.bkk('2027-01-02 10:30'), 'opens the next morning');
select public.buy_tick(pg_temp.bkk('2027-01-02 08:30'));
select is(pg_temp.sounds(), 1, 'with its reminder');

-- Its order day is closed after it was counted; one started by hand stays.
insert into public.closed_days (from_day, to_day) values ('2027-01-06', '2027-01-06');
delete from public.buy_rounds where order_on = '2027-01-02';
insert into public.buy_rounds (vendor_id, state, order_on, count_by, ready_at) select id, 'ready', '2027-01-06', pg_temp.bkk('2027-01-05 22:00'), now() from public.buy_vendors where name = 'Zz Wed';
insert into public.buy_rounds (vendor_id, order_on) select id, '2027-01-06' from public.buy_vendors where name = 'Zz Fri';
select public.buy_tick(pg_temp.bkk('2027-01-05 23:00'));
select is((pg_temp.r('Zz Wed', '2027-01-06')).state, 'skipped', 'an order whose day is closed is skipped');
select is((pg_temp.r('Zz Fri', '2027-01-06')).state, 'counting', 'a count started by hand is not');
delete from public.closed_days where from_day = '2027-01-06';
select public.buy_tick(pg_temp.bkk('2027-01-05 23:01'));
select is((pg_temp.r('Zz Wed', '2027-01-06')).state, 'ready', 'open after all: it is back, counted');
update public.buy_rounds set state = 'skipped' where order_on = '2027-01-06';
select public.buy_tick(pg_temp.bkk('2027-01-05 23:02'));
select is((pg_temp.r('Zz Wed', '2027-01-06')).state, 'skipped', 'one an admin closed stays closed');

-- The board and the Order App, today.
delete from public.buy_rounds;
delete from public.closed_days;
insert into public.closed_days (from_day, to_day, why) values (pg_temp.today(), pg_temp.today() + 2, 'Secret');
update public.buy_vendors set days = '{0,1,2,3,4,5,6}' where name = 'Zz Wed';
set local role authenticated;
select pg_temp.who('admin');
select is((select v ->> 'skipped' from jsonb_array_elements(public.buy_board() -> 'vendors') v where v ->> 'name' = 'Zz Wed'), pg_temp.today()::text, 'the board says which order is skipped');
select ok((select (v ->> 'next_order')::date > pg_temp.today() + 2 from jsonb_array_elements(public.buy_board() -> 'vendors') v where v ->> 'name' = 'Zz Wed'), 'and the next one after it');
reset role;
insert into public.order_page_links (psid, token, expires_at) values ('zz-closed', repeat('z', 32), now() + interval '1 day');
select is(public.order_page_menu(repeat('z', 32)) -> 'closed' ->> 'reopen', public.shop_reopens(pg_temp.today())::text, 'the Order App knows when it opens again');
select ok(public.order_page_menu(repeat('z', 32))::text not like '%Secret%', 'but not why');
delete from public.closed_days;
select is(public.order_page_menu(repeat('z', 32)) ->> 'closed', null, 'open: nothing');
select * from finish();
rollback;
