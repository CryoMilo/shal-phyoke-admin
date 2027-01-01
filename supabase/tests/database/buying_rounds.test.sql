-- Buying system: when a count opens, who can volunteer, and the speaker.
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

insert into auth.users (id, email) values ('bd000000-0000-0000-0000-000000000001', 'b1@local.test'), ('bd000000-0000-0000-0000-000000000009', 'bboss@local.test');
insert into public.employees (id, name, phone, salary, is_active)
select ('be000000-0000-0000-0000-00000000000' || n)::uuid, 'Zz ' || n, n::text, 1, true from generate_series(1, 4) n;
insert into public.shop_accounts (id, username, kind, employee_id) values ('bd000000-0000-0000-0000-000000000001', 'byone', 'staff', 'be000000-0000-0000-0000-000000000001');
create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
create function pg_temp.e(n int) returns uuid language sql as $$ select ('be000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.bkk(p text) returns timestamptz language sql as $$ select p::timestamp at time zone 'Asia/Bangkok' $$;
create function pg_temp.r(p text) returns uuid language sql security definer as $$
  select r.id from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = p order by r.created_at desc, r.order_on desc limit 1 $$;
create function pg_temp.rounds(p text) returns int language sql as $$ select count(*)::int from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = p $$;
create function pg_temp.sounds() returns int language sql as $$ select count(*)::int from realtime.messages where topic = 'shop-sound-alerts' and payload ->> 'sound' = 'stock_check' $$;
grant execute on all functions in schema pg_temp to authenticated;

delete from public.buy_rounds;
delete from public.buy_items;
update public.buy_vendors set days = '{}';
delete from public.employee_absences;
delete from realtime.messages where topic = 'shop-sound-alerts';
insert into public.app_settings (key, value) values ('sidebar_permissions', '{"openingDays":[1,2,3,4,5,6]}')
on conflict (key) do update set value = public.app_settings.value || '{"openingDays":[1,2,3,4,5,6]}';

-- 2027-01-04 is a Monday.
select is(public.buy_count_day('2027-01-04', 1), '2027-01-02'::date, 'Monday minus one day is a closed Sunday: Saturday');
select is(public.buy_count_day('2027-01-06', 1), '2027-01-05'::date, 'Wednesday minus one day is Tuesday');
select is(public.buy_count_day('2027-01-06', 0), '2027-01-06'::date, 'the same day');

insert into public.buy_vendors (name, days, count_by, order_at, days_before) values ('Zz Shop', '{3}', '22:00', '09:00', 1), ('Zz Early', '{5}', '08:00', '12:00', 0), ('Zz Nobody', '{3}', '22:00', '09:00', 1), ('Zz Half', '{3}', '22:00', '09:00', 1);
insert into public.buy_items (name_my, name_en, name_th, unit, kind, employee_id, vendor_id)
select 'zzh' || n, 'zzh' || n, 'zzh' || n, 'kg', 'num', case when n = 1 then pg_temp.e(2) end, (select id from public.buy_vendors where name = 'Zz Half') from generate_series(1, 2) n;
insert into public.buy_items (name_my, name_en, name_th, unit, kind, target, employee_id, vendor_id, position)
select 'zz' || n, 'zz' || n, 'zz' || n, 'kg', 'num', 5, pg_temp.e(case when n <= 5 then 1 else n - 4 end), (select id from public.buy_vendors where name = 'Zz Shop'), n from generate_series(1, 8) n;
insert into public.buy_items (name_my, name_en, name_th, unit, kind, employee_id, vendor_id) values ('zze', 'zze', 'zze', 'kg', 'num', pg_temp.e(2), (select id from public.buy_vendors where name = 'Zz Early'));
insert into public.buy_items (name_my, name_en, name_th, unit, kind, vendor_id) values ('zzn', 'zzn', 'zzn', 'kg', 'num', (select id from public.buy_vendors where name = 'Zz Nobody'));

select public.buy_tick(pg_temp.bkk('2027-01-05 06:59'));
select is(pg_temp.rounds('Zz Shop'), 0, 'nothing before 07:00 on the count day');
select public.buy_tick(pg_temp.bkk('2027-01-05 07:00'));
select is(pg_temp.rounds('Zz Shop'), 1, 'opens at 07:00');
select is((select count(*)::int from public.buy_lines where round_id = pg_temp.r('Zz Shop')), 8, 'with every item of that vendor');
select is((select count_by from public.buy_rounds where id = pg_temp.r('Zz Shop')), pg_temp.bkk('2027-01-05 22:00'), 'to be finished by 22:00');
select public.buy_tick(pg_temp.bkk('2027-01-05 07:01'));
select is(pg_temp.rounds('Zz Shop'), 1, 'only once');
select is(pg_temp.rounds('Zz Nobody'), 0, 'nobody has its items: no count');
select is(pg_temp.rounds('Zz Half'), 0, 'still being shared out: no count yet');
select is(pg_temp.sounds(), 0, 'no sound in the morning');

-- An absence moves nothing by itself.
insert into public.employee_absences (employee_id, absence_date, points, status) values (pg_temp.e(1), '2027-01-05', 1, 'approved');
select public.buy_tick(pg_temp.bkk('2027-01-05 10:00'));
select is((select count(*)::int from public.buy_lines where round_id = pg_temp.r('Zz Shop') and person = pg_temp.e(1) and helper is null), 5, 'someone off keeps their items until a volunteer takes them');

select public.buy_tick(pg_temp.bkk('2027-01-05 20:00'));
select is(pg_temp.sounds(), 1, 'the speaker two hours before');
select public.buy_tick(pg_temp.bkk('2027-01-05 20:01'));
select is(pg_temp.sounds(), 1, 'once');
select public.buy_tick(pg_temp.bkk('2027-01-05 21:30'));
select is(pg_temp.sounds(), 2, 'and half an hour before');
select public.buy_tick(pg_temp.bkk('2027-01-05 21:59'));
select is(pg_temp.sounds(), 2, 'never a third time');

-- Everyone off: nothing breaks and nothing is lost.
insert into public.employee_absences (employee_id, absence_date, points, status) select pg_temp.e(n), '2027-01-05', 1, 'approved' from generate_series(2, 4) n;
select lives_ok($$select public.buy_tick(pg_temp.bkk('2027-01-05 21:59'))$$, 'everyone off is fine');
select is((select count(*)::int from public.buy_lines where round_id = pg_temp.r('Zz Shop') and person is not null), 8, 'every item keeps a person');

-- Never ordered: the next week's count takes its place.
select public.buy_tick(pg_temp.bkk('2027-01-12 07:00'));
select results_eq($$select state from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = 'Zz Shop' order by order_on$$, $$values ('skipped'), ('counting')$$, 'an order nobody made does not block the next one');

select public.buy_tick(pg_temp.bkk('2027-01-08 05:59'));
select is(pg_temp.rounds('Zz Early'), 0, 'an early finish: not before two hours');
select public.buy_tick(pg_temp.bkk('2027-01-08 06:00'));
select is(pg_temp.rounds('Zz Early'), 1, 'opens two hours before 08:00');

-- Closed days that are not saved fall back to Monday to Saturday.
update public.app_settings set value = value - 'openingDays' where key = 'sidebar_permissions';
select is(public.buy_count_day('2027-01-04', 1), '2027-01-02'::date, 'opening days fall back to Monday to Saturday');

-- By hand.
delete from public.buy_rounds;
delete from public.employee_absences;
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.buy_start((select gen_random_uuid()))$$, '42501', null, 'staff cannot start a count');
select pg_temp.who(9, 'admin');
select lives_ok($$select public.buy_start((select id from public.buy_vendors where name = 'Zz Shop'))$$, 'an admin starts one');
select throws_ok($$select public.buy_start((select id from public.buy_vendors where name = 'Zz Shop'))$$, 'P0001', 'Already counting', 'not twice');
select throws_ok($$select public.buy_start((select id from public.buy_vendors where name = 'Zz Nobody'))$$, 'P0001', 'Give its items to someone first', 'not without people');
reset role;
select is(pg_temp.sounds(), 4, 'the early count and one started by hand ring too');

-- Volunteering. Person 2 has zz6, 1 has zz1 to zz5.
insert into auth.users (id, email) values ('bd000000-0000-0000-0000-000000000002', 'b2@local.test'), ('bd000000-0000-0000-0000-000000000003', 'b3@local.test');
insert into public.shop_accounts (id, username, kind, employee_id) values ('bd000000-0000-0000-0000-000000000002', 'bytwo', 'staff', pg_temp.e(2)), ('bd000000-0000-0000-0000-000000000003', 'bythree', 'staff', pg_temp.e(3));
create function pg_temp.one(p int, k text) returns text language sql security definer as $$
  select x ->> k from jsonb_array_elements(public.buy_mine() -> 'help') r, jsonb_array_elements(r -> 'people') x where r ->> 'vendor' = 'Zz Shop' and x ->> 'id' = pg_temp.e(p)::text $$;
create function pg_temp.cnt(n int, v text) returns jsonb language sql security definer as $$ select jsonb_build_array(jsonb_build_object('item', (select id from public.buy_items where name_en = 'zz' || n), 'parts', jsonb_build_array(v))) $$;
grant execute on all functions in schema pg_temp to authenticated;
insert into public.employee_absences (employee_id, absence_date, points, status) values (pg_temp.e(1), (now() at time zone 'Asia/Bangkok')::date, 1, 'approved');
set local role authenticated;
select pg_temp.who(1);
select public.buy_save_count(pg_temp.r('Zz Shop'), pg_temp.cnt(1, '5'));
select pg_temp.who(2);
select is(pg_temp.one(1, 'free') || pg_temp.one(1, 'off'), '4true', 'four are left, and they are off today');
select is(pg_temp.one(2, 'free'), null, 'my own items are not in the list');
select throws_ok($$select public.buy_save_count(pg_temp.r('Zz Shop'), pg_temp.cnt(2, '1'))$$, '42501', null, 'not mine to count before I volunteer');
select throws_ok($$select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(2))$$, 'P0001', 'Bad request', 'not for myself');
select lives_ok($$select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(1))$$, 'I volunteer');
select is((select count(*)::int from jsonb_array_elements(public.buy_mine() #> '{rounds,0,lines}') l where (l ->> 'helping')::boolean and l ->> 'from_name' = 'Zz 1'), 4, 'their four are on my list');
select is(pg_temp.one(1, 'free') || pg_temp.one(1, 'mine'), '0true', 'and marked as mine');
select lives_ok($$select public.buy_save_count(pg_temp.r('Zz Shop'), pg_temp.cnt(2, '1'))$$, 'I count one');
select pg_temp.who(3);
select throws_ok($$select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(1))$$, 'P0001', 'Someone already did these', 'not taken away from a volunteer');
select lives_ok($$select public.buy_give_back(pg_temp.r('Zz Shop'), pg_temp.e(1))$$, 'giving back what is not mine');
select is(pg_temp.one(1, 'helpers'), '["Zz 2"]', 'changes nothing');
select pg_temp.who(2);
select public.buy_give_back(pg_temp.r('Zz Shop'), pg_temp.e(1));
select is(pg_temp.one(1, 'free'), '3', 'given back, except the one I counted');
select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(1));
reset role;
insert into public.employee_absences (employee_id, absence_date, points, status) values (pg_temp.e(2), (now() at time zone 'Asia/Bangkok')::date, 1, 'approved');
set local role authenticated;
select pg_temp.who(3);
select is(pg_temp.one(1, 'free'), '3', 'a volunteer who goes off leaves them free again');
select lives_ok($$select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(1))$$, 'so someone else can take them');
reset role;
select is((select count(*)::int from public.buy_items where employee_id = pg_temp.e(1)), 5, 'the assignment itself does not change');
update public.employees set is_active = false where id = pg_temp.e(4);
set local role authenticated;
select is(pg_temp.one(4, 'gone'), 'true', 'someone who left needs a volunteer too');
select pg_temp.who(9, 'admin');
select throws_ok($$select public.buy_volunteer(pg_temp.r('Zz Shop'), pg_temp.e(4))$$, 'P0001', 'Bad request', 'an admin counts it instead of volunteering');
select lives_ok($$select public.buy_save_count(pg_temp.r('Zz Shop'), pg_temp.cnt(8, '5'))$$, 'which works');
reset role;
update public.buy_lines set person = null, helper = null, counted_at = null where round_id = pg_temp.r('Zz Shop') and item_id = (select id from public.buy_items where name_en = 'zz7');
set local role authenticated;
select pg_temp.who(7);
select throws_ok($$select public.buy_save_count(pg_temp.r('Zz Shop'), pg_temp.cnt(7, '5'))$$, '42501', null, 'an item nobody has is not open to a login without an employee');
reset role;
-- Cancelling a count that is still open.
delete from public.buy_rounds;
insert into public.buy_rounds (vendor_id, order_on, count_by) select id, public.buy_next_order(id, now()), now() + interval '3 hours' from public.buy_vendors where name = 'Zz Shop';
create function pg_temp.shut() returns text language sql security definer as $$ select v ->> 'count_closed' from jsonb_array_elements(public.buy_board() -> 'vendors') v where v ->> 'name' = 'Zz Shop' $$;
grant execute on function pg_temp.shut() to authenticated;
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.buy_close(pg_temp.r('Zz Shop'))$$, '42501', null, 'staff cannot cancel a count');
select pg_temp.who(9, 'admin');
select is(pg_temp.shut(), 'false', 'open: not closed');
select lives_ok($$select public.buy_close(pg_temp.r('Zz Shop'))$$, 'an admin can');
select is(pg_temp.shut(), 'true', 'the board says so');
select lives_ok($$select public.buy_start((select id from public.buy_vendors where name = 'Zz Shop'))$$, 'and can start it again');
reset role;
-- On its count day, when the minute job would open it.
delete from public.buy_rounds;
select public.buy_tick(pg_temp.bkk('2027-01-05 07:00'));
update public.buy_rounds set state = 'skipped';
select public.buy_tick(pg_temp.bkk('2027-01-05 20:00'));
select is((select string_agg(r.state, ',') from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = 'Zz Shop'), 'skipped', 'a cancelled count does not open again by itself');
select * from finish();
rollback;
