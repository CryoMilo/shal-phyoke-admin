-- Staff check-in: Wi-Fi first, location as a backup, one phone per account, requests to admins; nobody but
-- admins can learn why a check-in was refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

insert into auth.users (id, email) values
  ('bc000000-0000-0000-0000-000000000001', 'c1@local.test'),
  ('bc000000-0000-0000-0000-000000000002', 'c2@local.test'),
  ('bc000000-0000-0000-0000-000000000003', 'c3@local.test'),
  ('bc000000-0000-0000-0000-000000000004', 'c4@local.test'),
  ('bc000000-0000-0000-0000-000000000008', 'device@local.test'),
  ('bc000000-0000-0000-0000-000000000009', 'boss@local.test');
insert into public.employees (id, name, phone, salary, is_active) values
  ('ec000000-0000-0000-0000-000000000001', 'One', '1', 1, true),
  ('ec000000-0000-0000-0000-000000000002', 'Two', '2', 1, true),
  ('ec000000-0000-0000-0000-000000000003', 'Three', '3', 1, true),
  ('ec000000-0000-0000-0000-000000000004', 'Left', '4', 1, false);
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('bc000000-0000-0000-0000-000000000001', 'cione', 'staff', 'ec000000-0000-0000-0000-000000000001'),
  ('bc000000-0000-0000-0000-000000000002', 'citwo', 'staff', 'ec000000-0000-0000-0000-000000000002'),
  ('bc000000-0000-0000-0000-000000000003', 'cithree', 'staff', 'ec000000-0000-0000-0000-000000000003'),
  ('bc000000-0000-0000-0000-000000000004', 'cileft', 'staff', 'ec000000-0000-0000-0000-000000000004');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('bc000000-0000-0000-0000-000000000008', 'citab', 'device', array['pos']);

create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bc000000-0000-0000-0000-00000000000' || n,
    'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
create function pg_temp.net(h jsonb) returns void language sql as $$ select set_config('request.headers', h::text, true) $$;
create function pg_temp.phone(n int) returns uuid language sql as $$ select ('fc000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.emp(n int) returns uuid language sql as $$ select ('ec000000-0000-0000-0000-00000000000' || n)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;

-- The shop: 203.0.113.5, at 13.75, 100.5.
update public.check_in_settings set lat = 13.75, lng = 100.5, code = 'goodcode', shop_ip = null, shop_seen_at = null;
select pg_temp.net('{}');
select public.shop_ping();
select is((select shop_seen_at from public.check_in_settings), null, 'a report without an address is ignored');
select pg_temp.net('{"cf-connecting-ip": "203.0.113.5"}');
select public.shop_ping();
select is((select host(shop_ip) from public.check_in_settings), '203.0.113.5', 'the laptop report saves the shop address');

-- ── On the shop Wi-Fi ──
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.staff_check_in('out', pg_temp.phone(1))$$, 'P0001', 'Check in first', 'no check-out before a check-in');
select is(public.staff_check_in('in', pg_temp.phone(1)), 'scan', 'shop Wi-Fi: scan the QR');
select is(public.my_check_in_today(), '{"in": null, "out": null}'::jsonb, 'nothing saved before the scan');
select is(public.staff_check_in('in', pg_temp.phone(1), 'badcode'), 'wrong_code', 'another QR is refused');
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode'), 'done', 'the shop QR checks in');
reset role;
select results_eq($$select status, via, wifi_ok, distance_m from public.staff_check_ins where employee_id = pg_temp.emp(1)$$,
  $$values ('ok', 'wifi', true, null::int)$$, 'saved by Wi-Fi');
select is((select phone_id from public.staff_phones where employee_id = pg_temp.emp(1)), pg_temp.phone(1), 'their first phone is saved');
update public.staff_check_ins set at = at - interval '1 minute' where employee_id = pg_temp.emp(1);
create temp table first_at as select at from public.staff_check_ins where employee_id = pg_temp.emp(1);
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode'), 'done', 'a retry is still done');
reset role;
select results_eq($$select at from public.staff_check_ins where employee_id = pg_temp.emp(1)$$, $$select at from first_at$$, 'one row, the first time kept');
set local role authenticated;
select is((select array_agg(k order by k) from jsonb_object_keys(public.my_check_in_today() -> 'in') k), array['at', 'status'], 'staff see only the time and the status');
select is(public.staff_check_in('out', pg_temp.phone(1), 'goodcode'), 'done', 'check out works the same way');
select is(public.my_check_in_today() -> 'out' ->> 'status', 'ok', 'and shows on their day');

-- ── Staff can't look behind it ──
select is((select count(*)::int from public.staff_check_ins), 0, 'staff read no check-in rows');
select is((select count(*)::int from public.staff_phones), 0, 'staff read no phones');
select throws_ok('select code from public.check_in_settings', '42501', null, 'staff cannot read the settings');
select throws_ok('select public.shop_ping()', '42501', null, 'staff cannot report as the shop');
select throws_ok($$select public.request_ip()$$, '42501', null, 'the address helper is private');
select throws_ok($$insert into public.staff_check_ins (employee_id, work_date, kind, at, status) values (pg_temp.emp(1), current_date, 'in', now(), 'ok')$$,
  '42501', null, 'staff cannot write a check-in');

-- ── The address can't be faked with x-forwarded-for ──
select pg_temp.who(2);
select pg_temp.net('{"x-forwarded-for": "203.0.113.5"}');
select is(public.staff_check_in('in', pg_temp.phone(2)), 'locate', 'x-forwarded-for alone is not the shop');
select pg_temp.net('{"x-forwarded-for": "203.0.113.5", "cf-connecting-ip": "198.51.100.7"}');
select is(public.staff_check_in('in', pg_temp.phone(2)), 'locate', 'nor next to a real address');
select pg_temp.net('{"cf-connecting-ip": "rubbish"}');
select is(public.staff_check_in('in', pg_temp.phone(2)), 'locate', 'a broken address is not the shop');

-- ── Location, the backup ──
select pg_temp.net('{"cf-connecting-ip": "198.51.100.7"}');
select is(public.staff_check_in('in', pg_temp.phone(2), null, 13.7509, 100.5, 10), 'scan', '100 m away may scan');
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode', 13.7509, 100.5, 10), 'done', 'and checks in');
reset role;
select results_eq($$select status, via, wifi_ok, distance_m between 95 and 105 from public.staff_check_ins where employee_id = pg_temp.emp(2)$$,
  $$values ('ok', 'location', false, true)$$, 'marked as location only, with the distance');
delete from public.staff_check_ins where employee_id = pg_temp.emp(2);
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(2), null, 13.7527, 100.5, 5000), 'ask', '300 m away: a vague phone cannot stretch the circle');
reset role;
delete from public.staff_check_ins where employee_id = pg_temp.emp(2);
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode', 13.786, 100.5, 10), 'ask', '4 km away: ask an admin');
reset role;
select results_eq($$select status, via, wifi_ok, distance_m between 3900 and 4100, other_phone, phone_owner from public.staff_check_ins where employee_id = pg_temp.emp(2)$$,
  $$values ('waiting', null::text, false, true, false, null::uuid)$$, 'the request keeps the reasons');
set local role authenticated;
select pg_temp.net('{"cf-connecting-ip": "203.0.113.5"}');
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode'), 'ask', 'still waiting, even at the shop later');
select is(public.my_check_in_today() -> 'in' ->> 'status', 'waiting', 'they see that it waits');
reset role;
select is((select count(*)::int from public.staff_check_ins where employee_id = pg_temp.emp(2)), 1, 'one request');
set local role authenticated;

select pg_temp.who(3);
select pg_temp.net('{"cf-connecting-ip": "198.51.100.7"}');
select is(public.staff_check_in('in', pg_temp.phone(3), p_no_location => true), 'ask', 'location refused: ask an admin');
reset role;
select is((select distance_m from public.staff_check_ins where employee_id = pg_temp.emp(3)), null, 'no distance then');
delete from public.staff_check_ins where employee_id = pg_temp.emp(3);

-- ── The shop's spot was never set ──
update public.check_in_settings set lat = null, lng = null;
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(3), 'goodcode', 13.75, 100.5, 10), 'ask', 'no shop spot: location passes nobody');
reset role;
select is((select distance_m from public.staff_check_ins where employee_id = pg_temp.emp(3)), null, 'and no distance is made up');
delete from public.staff_check_ins where employee_id = pg_temp.emp(3);
update public.check_in_settings set lat = 13.75, lng = 100.5;

-- ── The laptop went quiet ──
update public.check_in_settings set shop_seen_at = now() - interval '11 minutes';
set local role authenticated;
select pg_temp.net('{"cf-connecting-ip": "203.0.113.5"}');
select is(public.staff_check_in('in', pg_temp.phone(3)), 'locate', 'an old report does not count');
reset role;
update public.check_in_settings set shop_seen_at = now();

-- ── One phone per account ──
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode'), 'ask', 'a colleague''s phone: ask an admin');
reset role;
select results_eq($$select status, wifi_ok, phone_owner, other_phone from public.staff_check_ins where employee_id = pg_temp.emp(3)$$,
  $$values ('waiting', true, pg_temp.emp(1), true)$$, 'the request names whose phone it was');
select is((select count(*)::int from public.staff_phones where phone_id = pg_temp.phone(1) and employee_id = pg_temp.emp(1)), 1, 'the phone keeps its owner');
delete from public.staff_check_ins;
set local role authenticated;
select pg_temp.who(1);
select is(public.staff_check_in('in', pg_temp.phone(9), 'goodcode'), 'ask', 'a second phone of their own: ask an admin');
reset role;
select results_eq($$select phone_owner, other_phone from public.staff_check_ins where employee_id = pg_temp.emp(1)$$,
  $$values (null::uuid, true)$$, 'marked as another phone');
delete from public.staff_check_ins;

-- ── IPv6: one home or shop is a /64 ──
update public.check_in_settings set shop_ip = '2001:db8:1:2::5';
set local role authenticated;
select pg_temp.net('{"cf-connecting-ip": "2001:db8:1:2:aaaa::9"}');
select is(public.staff_check_in('in', pg_temp.phone(1)), 'scan', 'IPv6 in the same network');
select pg_temp.net('{"cf-connecting-ip": "2001:db8:1:3::5"}');
select is(public.staff_check_in('in', pg_temp.phone(1)), 'locate', 'IPv6 in another network');
reset role;
update public.check_in_settings set shop_ip = '203.0.113.5';

-- ── Not staff ──
set local role authenticated;
select pg_temp.net('{"cf-connecting-ip": "203.0.113.5"}');
select pg_temp.who(4);
select throws_ok($$select public.staff_check_in('in', pg_temp.phone(4))$$, '42501', null, 'someone who left cannot check in');
select pg_temp.who(8, 'device');
select throws_ok($$select public.staff_check_in('in', pg_temp.phone(8))$$, '42501', null, 'a shop device cannot check in');
select throws_ok($$select public.check_in_setup()$$, '42501', null, 'nor read the setup');

-- ── What only admins may do ──
select pg_temp.who(1);
select throws_ok($$select public.decide_check_in(gen_random_uuid(), true)$$, '42501', null, 'staff cannot approve');
select throws_ok($$select public.add_check_in(pg_temp.emp(1), 'in', current_date - 1, '09:00', null)$$, '42501', null, 'staff cannot add a time');
select throws_ok($$select public.set_shop_spot(1, 1)$$, '42501', null, 'staff cannot move the shop');
select throws_ok($$select public.new_check_in_code()$$, '42501', null, 'staff cannot change the QR');
select throws_ok($$select * from public.check_ins_missing_out()$$, '42501', null, 'staff cannot list missing check-outs');

select pg_temp.who(1);
select public.staff_check_in('in', pg_temp.phone(9), 'goodcode');
reset role;
update public.staff_check_ins set at = now() - interval '20 minutes';
create temp table asked as select id, at from public.staff_check_ins;
grant select on asked to authenticated;
set local role authenticated;
select pg_temp.who(9, 'admin');
select public.decide_check_in((select id from asked), false);
select is((select status || ' ' || decided_name from public.staff_check_ins), 'declined boss', 'declined, by whom');
select pg_temp.who(1);
select is(public.my_check_in_today() -> 'in', 'null'::jsonb, 'they can try again');
select public.staff_check_in('in', pg_temp.phone(9), 'goodcode');
select pg_temp.who(9, 'admin');
reset role;
update public.staff_check_ins set at = now() - interval '20 minutes' where status = 'waiting';
set local role authenticated;
select public.decide_check_in((select id from public.staff_check_ins where status = 'waiting'), true);
select results_eq($$select via, at from public.staff_check_ins where status = 'ok'$$, $$select 'admin', now() - interval '20 minutes'$$, 'approved with the time they asked');
select throws_ok($$select public.decide_check_in((select id from public.staff_check_ins where status = 'ok'), false)$$, 'P0001', 'Already decided', 'decided once');

-- Times by hand.
create function pg_temp.yday() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date - 1 $$;
grant execute on function pg_temp.yday() to authenticated;
select throws_ok($$select public.add_check_in(pg_temp.emp(2), 'out', pg_temp.yday(), '18:00', null)$$, 'P0001', 'Add the check-in first', 'no check-out without a check-in');
select public.add_check_in(pg_temp.emp(2), 'in', pg_temp.yday(), '09:00', null);
select is((select count(*)::int from public.check_ins_missing_out() where employee_id = pg_temp.emp(2) and work_date = pg_temp.yday()), 1, 'yesterday has no check-out');
select throws_ok($$select public.add_check_in(pg_temp.emp(2), 'out', pg_temp.yday(), '08:00', null)$$, 'P0001', 'Check-out must be after check-in', 'out after in');
select public.add_check_in(pg_temp.emp(2), 'out', pg_temp.yday(), '18:00', ' Phone was flat ');
select public.add_check_in(pg_temp.emp(2), 'out', pg_temp.yday(), '22:05', 'Phone was flat');
select results_eq($$select to_char(at at time zone 'Asia/Bangkok', 'HH24:MI'), via, note, decided_name from public.staff_check_ins where employee_id = pg_temp.emp(2) and kind = 'out'$$,
  $$values ('22:05', 'admin', 'Phone was flat', 'boss')$$, 'adding again replaces the time');
select is((select count(*)::int from public.check_ins_missing_out() where employee_id = pg_temp.emp(2)), 0, 'no longer missing');
reset role;
insert into public.staff_check_ins (employee_id, work_date, kind, at, status, wifi_ok, distance_m) values (pg_temp.emp(3), pg_temp.yday(), 'in', now() - interval '1 day', 'waiting', false, 4000);
set local role authenticated;
select public.add_check_in(pg_temp.emp(3), 'in', pg_temp.yday(), '09:00', null);
select results_eq($$select status, via, wifi_ok, distance_m from public.staff_check_ins where employee_id = pg_temp.emp(3) and work_date = pg_temp.yday()$$,
  $$values ('ok', 'admin', null::boolean, null::int)$$, 'a time by hand settles a request and drops its reasons');
select throws_ok($$select public.add_check_in(pg_temp.emp(2), 'in', pg_temp.yday() + 2, '09:00', null)$$, 'P0001', 'That time hasn''t come yet', 'not in the future');

-- Setup.
select is((select (s ->> 'working')::boolean and (s ->> 'here_ok')::boolean and (s ->> 'spot_set')::boolean and s ->> 'code' = 'goodcode' from public.check_in_setup() s), true, 'setup: laptop working, this phone at the shop');
select public.new_check_in_code();
select isnt(public.check_in_setup() ->> 'code', 'goodcode', 'a new QR');
select public.set_shop_spot(14, 101);
delete from public.staff_phones where employee_id = pg_temp.emp(1);
select pg_temp.who(2);
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode'), 'wrong_code', 'the old print stops working');
select pg_temp.who(9, 'admin');
select is((select count(*)::int from public.staff_phones where employee_id = pg_temp.emp(1)), 0, 'an admin removed the phone');

select * from finish();
rollback;
