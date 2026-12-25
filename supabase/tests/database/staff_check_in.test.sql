-- Staff check-in: location only, one phone per account, requests to admins; nobody but
-- admins can learn why a check-in was refused.
begin;
create extension if not exists pgtap with schema extensions;
select plan(66);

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
create function pg_temp.phone(n int) returns uuid language sql as $$ select ('fc000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.emp(n int) returns uuid language sql as $$ select ('ec000000-0000-0000-0000-00000000000' || n)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;

-- The shop: 13.75, 100.5; 0.0004 degrees of latitude is about 44 m.
update public.check_in_settings set lat = 13.75, lng = 100.5, code = 'goodcode';
select is((select radius_m from public.check_in_settings), 50, 'within 50 m');

-- ── At the shop ──
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.staff_check_in('out', pg_temp.phone(1))$$, 'P0001', 'Check in first', 'no check-out before a check-in');
select is(public.staff_check_in('in', pg_temp.phone(1)), 'locate', 'the place is asked first');
select is(public.staff_check_in('in', pg_temp.phone(1), null, 13.7504, 100.5, 10), 'scan', '44 m away may scan');
select is(public.my_check_in_today(), '{"in": null, "out": null}'::jsonb, 'nothing saved before the scan');
select is(public.staff_check_in('in', pg_temp.phone(1), 'badcode', 13.7504, 100.5, 10), 'wrong_code', 'another QR is refused');
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode', 13.7504, 100.5, 10), 'done', 'the shop QR checks in');
reset role;
select results_eq($$select status, via, at_shop, distance_m between 40 and 50 from public.staff_check_ins where employee_id = pg_temp.emp(1)$$,
  $$values ('ok', 'location', true, true)$$, 'saved with the distance');
select is((select phone_id from public.staff_phones where employee_id = pg_temp.emp(1)), pg_temp.phone(1), 'their first phone is saved');
update public.staff_check_ins set at = at - interval '1 minute' where employee_id = pg_temp.emp(1);
create temp table first_at as select at from public.staff_check_ins where employee_id = pg_temp.emp(1);
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode'), 'done', 'a retry is still done');
reset role;
select results_eq($$select at from public.staff_check_ins where employee_id = pg_temp.emp(1)$$, $$select at from first_at$$, 'one row, the first time kept');
set local role authenticated;
select is((select array_agg(k order by k) from jsonb_object_keys(public.my_check_in_today() -> 'in') k), array['at', 'status'], 'staff see only the time and the status');
select is(public.staff_check_in('out', pg_temp.phone(1), 'goodcode', 13.75, 100.5, 10), 'done', 'check out works the same way');
select is(public.my_check_in_today() -> 'out' ->> 'status', 'ok', 'and shows on their day');

-- ── Staff can't look behind it ──
select is((select count(*)::int from public.staff_check_ins), 0, 'staff read no check-in rows');
select is((select count(*)::int from public.staff_phones), 0, 'staff read no phones');
select throws_ok('select code from public.check_in_settings', '42501', null, 'staff cannot read the settings');
select throws_ok($$insert into public.staff_check_ins (employee_id, work_date, kind, at, status) values (pg_temp.emp(1), current_date, 'in', now(), 'ok')$$,
  '42501', null, 'staff cannot write a check-in');

-- ── Too far, or no place ──
select pg_temp.who(2);
select is(public.staff_check_in('in', pg_temp.phone(2), null, 13.7506, 100.5, 100), 'ask', '67 m away: a vague phone cannot stretch the circle');
reset role;
delete from public.staff_check_ins where employee_id = pg_temp.emp(2);
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode', 13.786, 100.5, 10), 'ask', '4 km away: ask an admin');
reset role;
select results_eq($$select status, via, at_shop, distance_m between 3900 and 4100, other_phone, phone_owner from public.staff_check_ins where employee_id = pg_temp.emp(2)$$,
  $$values ('waiting', null::text, false, true, false, null::uuid)$$, 'the request keeps the reasons');
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode', 13.75, 100.5, 10), 'ask', 'still waiting, even at the shop later');
select is(public.my_check_in_today() -> 'in' ->> 'status', 'waiting', 'they see that it waits');
reset role;
select is((select count(*)::int from public.staff_check_ins where employee_id = pg_temp.emp(2)), 1, 'one request');
set local role authenticated;

select pg_temp.who(3);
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

-- ── One phone per account ──
set local role authenticated;
select is(public.staff_check_in('in', pg_temp.phone(1), 'goodcode'), 'ask', 'a colleague''s phone: ask an admin');
reset role;
select results_eq($$select status, at_shop, phone_owner, other_phone from public.staff_check_ins where employee_id = pg_temp.emp(3)$$,
  $$values ('waiting', null::boolean, pg_temp.emp(1), true)$$, 'the request names whose phone it was');
select is((select count(*)::int from public.staff_phones where phone_id = pg_temp.phone(1) and employee_id = pg_temp.emp(1)), 1, 'the phone keeps its owner');
delete from public.staff_check_ins;
set local role authenticated;
select pg_temp.who(1);
select is(public.staff_check_in('in', pg_temp.phone(9), 'goodcode'), 'ask', 'a second phone of their own: ask an admin');
reset role;
select results_eq($$select phone_owner, other_phone from public.staff_check_ins where employee_id = pg_temp.emp(1)$$,
  $$values (null::uuid, true)$$, 'marked as another phone');
delete from public.staff_check_ins;

-- ── Not staff ──
set local role authenticated;
select pg_temp.who(4);
select throws_ok($$select public.staff_check_in('in', pg_temp.phone(4))$$, '42501', null, 'someone who left cannot check in');
select pg_temp.who(8, 'device');
select throws_ok($$select public.staff_check_in('in', pg_temp.phone(8))$$, '42501', null, 'a shop device cannot check in');
select throws_ok($$select public.check_in_setup()$$, '42501', null, 'nor read the setup');

-- ── What only admins may do ──
select pg_temp.who(1);
select throws_ok($$select public.decide_check_in(gen_random_uuid(), true)$$, '42501', null, 'staff cannot approve');
select throws_ok($$select public.add_check_in(pg_temp.emp(1), 'in', current_date - 1, '09:00', null)$$, '42501', null, 'staff cannot add a time');
select throws_ok($$select public.edit_check_ins(pg_temp.emp(1), current_date - 1, '09:00', null, null)$$, '42501', null, 'staff cannot edit times');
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
insert into public.staff_check_ins (employee_id, work_date, kind, at, status, at_shop, distance_m) values (pg_temp.emp(3), pg_temp.yday(), 'in', now() - interval '1 day', 'waiting', false, 4000);
set local role authenticated;
select public.add_check_in(pg_temp.emp(3), 'in', pg_temp.yday(), '09:00', null);
select results_eq($$select status, via, added, at_shop, distance_m from public.staff_check_ins where employee_id = pg_temp.emp(3) and work_date = pg_temp.yday()$$,
  $$values ('ok', 'admin', true, null::boolean, null::int)$$, 'a time by hand settles a request and drops its reasons');
select throws_ok($$select public.add_check_in(pg_temp.emp(2), 'in', pg_temp.yday() + 2, '09:00', null)$$, 'P0001', 'That time hasn''t come yet', 'not in the future');

-- Editing a day: Two was in 09:00, out 22:05 (first 18:00).
create function pg_temp.times(n int) returns table (kind text, at text, was text) language sql as $$
  select c.kind, to_char(c.at at time zone 'Asia/Bangkok', 'HH24:MI'), to_char(c.was at time zone 'Asia/Bangkok', 'HH24:MI')
  from public.staff_check_ins c where c.employee_id = pg_temp.emp(n) and c.work_date = pg_temp.yday() and c.status = 'ok' order by 1
$$;
grant execute on function pg_temp.times(int) to authenticated;
select throws_ok($$select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '10:00', '09:00', null)$$, 'P0001', 'Check-out must be after check-in', 'an edit keeps the order');
select throws_ok($$select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), null, '18:00', null)$$, 'P0001', 'Clear the check-out too', 'no check-out alone');
select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '09:00', '21:00', 'Left early');
select results_eq($$select * from pg_temp.times(2)$$, $$values ('in', '09:00', null), ('out', '21:00', '18:00')$$, 'only the changed time changes, and the first one is kept');
select is((select note from public.staff_check_ins where employee_id = pg_temp.emp(2) and work_date = pg_temp.yday() and kind = 'in'), null, 'the reason goes on the changed time only');
select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '21:30', '23:00', null);
select results_eq($$select * from pg_temp.times(2)$$, $$values ('in', '21:30', '09:00'), ('out', '23:00', '18:00')$$, 'a day can move past its old check-out');
select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '06:00', '08:00', null);
select results_eq($$select * from pg_temp.times(2)$$, $$values ('in', '06:00', '09:00'), ('out', '08:00', '18:00')$$, 'and before its old check-in');
select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '06:00', null, null);
select results_eq($$select * from pg_temp.times(2)$$, $$values ('in', '06:00', '09:00')$$, 'a wrong check-out can go');
select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), null, null, 'Wrong person');
select is_empty($$select * from pg_temp.times(2)$$, 'and the whole day');
select throws_ok($$select public.edit_check_ins(pg_temp.emp(2), pg_temp.yday(), '09:00', null, null)$$, 'P0001', 'That check-in is gone', 'nothing left to edit');

-- Setup.
select is(public.check_in_setup() - 'code', '{"spot_set": true, "radius_m": 50}'::jsonb, 'setup: the spot and the radius');
select public.new_check_in_code();
select isnt(public.check_in_setup() ->> 'code', 'goodcode', 'a new QR');
select public.set_shop_spot(14, 101);
delete from public.staff_phones where employee_id = pg_temp.emp(1);
select pg_temp.who(2);
select is(public.staff_check_in('in', pg_temp.phone(2), 'goodcode', 14, 101, 10), 'wrong_code', 'the old print stops working');
select pg_temp.who(9, 'admin');
select is((select count(*)::int from public.staff_phones where employee_id = pg_temp.emp(1)), 0, 'an admin removed the phone');

select * from finish();
rollback;
