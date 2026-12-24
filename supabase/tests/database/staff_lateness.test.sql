-- Lateness: steps, owed time, automatic check-out, excusing, and who may see or do what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(88);

insert into auth.users (id, email) values
  ('be000000-0000-0000-0000-000000000001', 'l1@local.test'), ('be000000-0000-0000-0000-000000000002', 'l2@local.test'),
  ('be000000-0000-0000-0000-000000000009', 'lboss@local.test');
insert into public.employees (id, name, phone, salary, is_active, shift_start, shift_end) values
  ('ee000000-0000-0000-0000-000000000001', 'One', '1', 1, true, '09:00', '18:00'),
  ('ee000000-0000-0000-0000-000000000002', 'Two', '2', 1, true, '09:00', '18:00'),
  ('ee000000-0000-0000-0000-000000000003', 'Three', '3', 1, true, '09:00', '18:00'),
  ('ee000000-0000-0000-0000-000000000004', 'No shift', '4', 1, true, null, null),
  ('ee000000-0000-0000-0000-000000000005', 'Night', '5', 1, true, '18:00', '02:00');
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('be000000-0000-0000-0000-000000000001', 'lione', 'staff', 'ee000000-0000-0000-0000-000000000001'),
  ('be000000-0000-0000-0000-000000000002', 'litwo', 'staff', 'ee000000-0000-0000-0000-000000000002');
update public.app_settings set value = jsonb_set(value, '{openingDays}', '[1,2,3,4,5,6]') where key = 'sidebar_permissions';

create function pg_temp.who(n int, role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'be000000-0000-0000-0000-00000000000' || n,
    'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
create function pg_temp.emp(n int) returns uuid language sql as $$ select ('ee000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.day(n int, d date, i text, o text default null, v text default 'wifi') returns void language sql as $$
  insert into public.staff_check_ins (employee_id, work_date, kind, at, status, via)
  select pg_temp.emp(n), d, k, (d + t::time) at time zone 'Asia/Bangkok', 'ok', case k when 'in' then 'wifi' else v end
  from (values ('in', i), ('out', o)) x (k, t) where t is not null;
$$;
create function pg_temp.late(n int, d date) returns text language sql as $$
  select concat_ws(' ', level, nth, minutes) from public.late_steps(pg_temp.emp(n)) where work_date = d $$;
create function pg_temp.owes(n int) returns int language sql as $$ select owes from public.lateness_balance(pg_temp.emp(n)) $$;
create function pg_temp.reset() returns void language sql as $$
  delete from public.staff_check_ins; delete from public.staff_late_marks; delete from public.staff_warnings; $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ── Off until switched on ──
select pg_temp.day(1, '2026-10-01', '10:00', '18:00');
select is_empty($$select * from public.late_steps(null)$$, 'nothing counts while it is off');
update public.check_in_settings set lateness_from = '2026-10-02';
select is_empty($$select * from public.late_steps(null)$$, 'nor days before it was switched on');
select pg_temp.reset();
update public.check_in_settings set lateness_from = '2025-01-01';

-- ── What is late (October 2026: the 4th, 11th, 18th and 25th are Sundays) ──
select pg_temp.day(1, '2026-10-01', '08:50', '18:00');
select pg_temp.day(1, '2026-10-02', '09:03:59', '18:00');
select pg_temp.day(1, '2026-10-03', '09:04', '18:00');
select pg_temp.day(1, '2026-10-05', '09:10:59', '18:00');
select pg_temp.day(1, '2026-10-06', '09:11', '18:00');
select pg_temp.day(1, '2026-10-07', '09:45', '18:00');
select pg_temp.day(1, '2026-10-08', '09:46', '18:00');
select pg_temp.day(1, '2026-10-04', '09:30', '18:00');
select pg_temp.day(4, '2026-10-05', '11:00', '12:00');
select pg_temp.day(5, '2026-10-05', '19:00', '20:00');
select is((select count(*)::int from public.late_steps(pg_temp.emp(1)) where work_date <= '2026-10-02'), 0, 'early, or up to 3 minutes, is not late');
select is(pg_temp.late(1, '2026-10-03'), 'small 1 4', '4 minutes');
select is(pg_temp.late(1, '2026-10-05'), 'small 2 10', '10 minutes');
select is(pg_temp.late(1, '2026-10-06'), 'mid 1 11', '11 minutes');
select is(pg_temp.late(1, '2026-10-07'), 'mid 2 45', '45 minutes');
select is(pg_temp.late(1, '2026-10-08'), 'long 1 46', '46 minutes, its own count');
select is(pg_temp.late(1, '2026-10-04'), null, 'a closed day never counts');
select is(pg_temp.late(4, '2026-10-05'), null, 'no shift times, never late');
select is(pg_temp.late(5, '2026-10-05'), null, 'a shift past midnight is left alone');
select is(pg_temp.owes(1), 11 + 45 + 46, 'the first small lates owe nothing, the others their minutes');
update public.employees set shift_start = '08:00' where id = pg_temp.emp(1);
select is(pg_temp.late(1, '2026-10-03'), 'small 1 4', 'a new shift time leaves old days alone');
update public.employees set shift_start = '09:00' where id = pg_temp.emp(1);

insert into public.employee_absences (employee_id, absence_date, points, kind, status) values
  (pg_temp.emp(1), '2026-10-08', 0.5, 'day_off', 'waiting');
select is(pg_temp.late(1, '2026-10-08'), 'long 1 46', 'a day-off request changes nothing yet');
update public.employee_absences set status = 'approved' where employee_id = pg_temp.emp(1) and absence_date = '2026-10-08';
select is(pg_temp.late(1, '2026-10-08'), null, 'an approved half day clears it');
update public.staff_check_ins set status = 'waiting' where employee_id = pg_temp.emp(1) and work_date = '2026-10-07' and kind = 'in';
select is(pg_temp.owes(1), 11, 'a check-in still waiting is not counted');
delete from public.employee_absences where employee_id = pg_temp.emp(1);
select pg_temp.reset();

-- ── Up to 10 minutes, by month ──
select pg_temp.day(1, d::date, '09:05', '18:00') from unnest(array['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-11-02']::date[]) d;
create function pg_temp.step(n int, d date) returns text language sql as $$
  select concat_ws(' ', nth, case when needs_talk then 'talk' end, case when warned then case when last then 'last' else 'warning' end end, duty, until::text)
  from public.late_steps(pg_temp.emp(n)) where work_date = d $$;
select is(pg_temp.step(1, '2026-10-02'), '2', '2nd: only the count');
select is(pg_temp.step(1, '2026-10-05'), '3', '3rd: only the count');
select is(pg_temp.step(1, '2026-10-06'), '4 cleanup 2026-10-08', '4th: closing cleanup for 3 days');
select is(pg_temp.step(1, '2026-10-07'), '5 talk', '5th: a talk first');
select is(pg_temp.step(1, '2026-10-08'), '6', '6th: no talk');
select is(pg_temp.step(1, '2026-11-02'), '1', 'a new month starts again');
select is(pg_temp.owes(1), 30, 'the 5th owes that month''s 25 minutes, the 6th its own 5');
insert into public.staff_late_marks (employee_id, work_date, talked_nth) values (pg_temp.emp(1), '2026-10-07', 5);
select is(pg_temp.step(1, '2026-10-07'), '5', 'after the talk: no written warning');
insert into public.staff_late_marks (employee_id, work_date, excused_at) values (pg_temp.emp(1), '2026-10-01', now());
select is(pg_temp.owes(1), 25, 'one excused: the 5th is now the old 6th, and owes the 25 that count');
select pg_temp.reset();
select pg_temp.day(1, d::date, '09:05', '18:00') from unnest(array['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-10']::date[]) d;
select is(pg_temp.step(1, '2026-10-10'), '4 cleanup 2026-10-13', 'the 3 days skip the closed Sunday');
select pg_temp.reset();
select pg_temp.day(1, '2026-10-01', '09:03', '18:20');
select is(pg_temp.owes(1), 0, '3 minutes owes nothing');
select is((select extra from public.lateness_days(pg_temp.emp(1))), 20, 'and the day can still earn extra time');
select pg_temp.reset();

-- ── Over 45 minutes, by 12 months ──
select pg_temp.day(1, d::date, '10:00', '18:00') from unnest(array['2025-10-01', '2026-01-05', '2026-03-02', '2026-04-01', '2026-05-01', '2026-06-01', '2026-06-02', '2026-10-01']::date[]) d;
select is(pg_temp.step(1, '2025-10-01'), '1', '1st: no warning');
select is(pg_temp.step(1, '2026-01-05'), '2 warning alley', '2nd: warning and back alley');
select is(pg_temp.step(1, '2026-03-02'), '3 warning fans', '3rd: warning and wall fans');
select is(pg_temp.step(1, '2026-04-01'), '4 talk', '4th: talk first');
select is(pg_temp.step(1, '2026-05-01'), '5 talk', '5th: talk first');
select is(pg_temp.step(1, '2026-06-01'), '6', '6th: the admins decide');
select is(pg_temp.step(1, '2026-10-01'), '7', 'the one from 12 months before no longer counts');
select is(pg_temp.owes(1), 5 * 60, 'the 6th on owe nothing');
select pg_temp.reset();

-- ── Owed and extra time ──
select pg_temp.day(1, '2026-10-01', '09:00', '18:40');
select pg_temp.day(1, '2026-10-02', '09:52', '19:00');
select is(pg_temp.owes(1), 12, '40 min worked earlier that month pays off 52, but not on the late day');
select pg_temp.day(1, '2026-10-03', '08:00', '18:14');
select is(pg_temp.owes(1), 12, 'under 15 minutes, or coming early, is no extra time');
select pg_temp.day(1, '2026-10-05', '09:00', '19:00');
select is(pg_temp.owes(1), 0, 'never below zero');
select pg_temp.day(1, '2026-11-02', '09:20', '18:00');
select is(pg_temp.owes(1), 20, 'spare extra time ends with its month');
select pg_temp.day(1, '2026-12-01', '09:00', '18:15');
select is(pg_temp.owes(1), 5, 'owed time carries on');
select is((select since from public.lateness_balance(pg_temp.emp(1))), '2026-11-02'::date, 'and says since when');
select pg_temp.day(1, '2026-12-02', '09:00', '17:30:30');
select is(pg_temp.owes(1), 34, 'leaving early owes the full minutes missing');
select pg_temp.reset();

-- ── Forgotten check-out ──
select pg_temp.day(1, '2026-10-01', '09:00');
select pg_temp.day(1, '2026-10-02', '17:45');
select pg_temp.day(1, pg_temp.today(), '00:00');
select pg_temp.day(4, '2026-10-01', '09:00');
select pg_temp.day(2, '2026-10-01', '09:00');
insert into public.staff_check_ins (employee_id, work_date, kind, at, status) values (pg_temp.emp(2), '2026-10-01', 'out', '2026-10-01 18:00+07', 'waiting');
select public.auto_check_out();
select results_eq($$select employee_id, work_date, at from public.staff_check_ins where via = 'auto' order by work_date$$,
  $$values (pg_temp.emp(1), '2026-10-01'::date, '2026-10-01 17:30+07'::timestamptz), (pg_temp.emp(1), '2026-10-02'::date, '2026-10-02 17:45+07'::timestamptz)$$,
  'out 30 minutes early; not today, not without a shift, not while one waits');
select is((select missed from public.lateness_balance(pg_temp.emp(1))), true, 'the balance says one was missed');
delete from public.staff_check_ins where work_date = '2026-10-02';
select is(pg_temp.owes(1), 30, 'every missed check-out owes 30 minutes');
select pg_temp.who(9, 'admin');
set local role authenticated;
select results_eq($$select employee_id from public.check_ins_missing_out()$$, $$select null::uuid where false$$, 'nothing left to ask the admins');
select lives_ok($$select public.add_check_in(pg_temp.emp(1), 'out', '2026-10-01', '18:30', 'Stayed')$$, 'an admin puts in the real time');
reset role;
select is(pg_temp.owes(1), 0, 'which removes the 30 minutes');
select is((select jobname from cron.job where jobname = 'auto-check-out'), 'auto-check-out', 'it runs every night');
select pg_temp.reset();

-- ── Excuse, talk, duties, warnings: today and before ──
update public.app_settings set value = jsonb_set(value, '{openingDays}', '[0,1,2,3,4,5,6]') where key = 'sidebar_permissions';
select pg_temp.day(1, pg_temp.today() - n, '09:52', '18:00') from generate_series(1, 6) n;
select pg_temp.day(2, pg_temp.today() - 1, '09:52', '18:00');
create temp table n (k text primary key, d date);
insert into n select 'l' || (7 - x), pg_temp.today() - x from generate_series(1, 6) x;
grant select on n to authenticated;
create function pg_temp.d(k text) returns date language sql as $$ select d from n where n.k = $1 $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.who(1, 'staff');
select is((public.my_lateness() ->> 'owes')::int, 5 * 52, 'staff see what they owe');
select is(public.my_lateness() ->> 'long', '6', 'and their count');
select is(jsonb_array_length(public.my_lateness() -> 'warnings'), 2, 'two warnings to read, the talks come first');
select is(public.my_lateness() -> 'warnings' -> 0 ->> 'text' like '%This is the 2nd time over 45 minutes in 12 months. Please make up the 52 minutes and clean the back alley, alone.%', true, 'the approved wording');
select is(jsonb_array_length(public.my_lateness() -> 'duties'), 2, 'back alley and wall fans');
select throws_ok($$select public.read_warning(pg_temp.d('l2'), 3)$$, 'P0001', 'This warning changed. Read it again', 'only the warning they saw');
select throws_ok($$select public.read_warning(pg_temp.d('l1'), 1)$$, 'P0001', null, 'no warning at the 1st');
select throws_ok($$select public.read_warning(pg_temp.d('l4'), 4)$$, 'P0001', null, 'nor before the talk');
select lives_ok($$select public.read_warning(pg_temp.d('l2'), 2)$$, 'read');
select lives_ok($$select public.read_warning(pg_temp.d('l2'), 2)$$, 'twice is fine');
select is(jsonb_array_length(public.my_lateness() -> 'warnings'), 1, 'one left');
select throws_ok($$select public.excuse_late(pg_temp.emp(1), pg_temp.d('l1'), true, null)$$, '42501', null, 'staff can''t excuse');
select throws_ok($$select public.late_talk(pg_temp.emp(1), pg_temp.d('l4'))$$, '42501', null, 'nor tick a talk');
select throws_ok($$select public.late_duty_done(pg_temp.emp(1), pg_temp.d('l2'))$$, '42501', null, 'nor a duty');
select throws_ok($$select public.lateness_overview()$$, '42501', null, 'nor see everyone');
select throws_ok($$select public.set_lateness(false)$$, '42501', null, 'nor switch it off');
select throws_ok($$select * from public.late_steps(null)$$, '42501', null, 'nor call the inner workings');
select throws_ok($$select * from public.staff_warnings$$, '42501', null, 'nor read the tables');
select throws_ok($$select public.auto_check_out()$$, '42501', null, 'nor check people out');

select pg_temp.who(9, 'admin');
select throws_ok($$select public.late_talk(pg_temp.emp(1), pg_temp.d('l3'))$$, 'P0001', 'Nothing to do for that day', 'the 3rd has no talk');
select throws_ok($$select public.late_duty_done(pg_temp.emp(1), pg_temp.d('l4'))$$, 'P0001', 'Nothing to do for that day', 'no duty before the talk');
select lives_ok($$select public.late_talk(pg_temp.emp(1), pg_temp.d('l4'))$$, 'talked');
select lives_ok($$select public.late_talk(pg_temp.emp(1), pg_temp.d('l5'))$$, 'the 5th too');
select lives_ok($$select public.late_duty_done(pg_temp.emp(1), pg_temp.d('l2'))$$, 'a duty done');
reset role;
select is(pg_temp.step(1, pg_temp.d('l4')), '4 warning fridge', 'the 4th: warning, fridge and grease filter');
select is(pg_temp.step(1, pg_temp.d('l5')), '5 last', 'the 5th: last warning');
set local role authenticated;
select throws_ok($$select public.excuse_late(pg_temp.emp(1), pg_temp.today() - 30, true, null)$$, 'P0001', 'They weren''t late that day', 'only a late can be excused');
select lives_ok($$select public.excuse_late(pg_temp.emp(1), pg_temp.d('l1'), true, ' Flooded road ')$$, 'excused');
reset role;
select is(pg_temp.step(1, pg_temp.d('l2')), '1', 'later ones move down');
select is(pg_temp.step(1, pg_temp.d('l5')), '4 warning fridge', 'the old 5th, already talked, gets the 4th''s cleaning');
select is((select withdrawn from jsonb_to_recordset((select p -> 'warnings' from jsonb_array_elements((select public.lateness_overview())-> 'people') p
  where p ->> 'employee_id' = pg_temp.emp(1)::text)) as w (withdrawn boolean)), true, 'the read warning is kept, marked withdrawn');
select is((select concat_ws('|', excused_by, reason) from public.late_steps(pg_temp.emp(1)) where excused), 'lboss|Flooded road', 'who and why');
set local role authenticated;
select lives_ok($$select public.excuse_late(pg_temp.emp(1), pg_temp.d('l1'), false, null)$$, 'undone');
reset role;
select is(pg_temp.step(1, pg_temp.d('l5')), '5 last', 'and everything is back');
set local role authenticated;
select lives_ok($$select public.set_lateness(false)$$, 'switched off');
select pg_temp.who(2, 'staff');
select is(public.my_lateness(), null, 'then staff see nothing');
select pg_temp.who(9, 'admin');
select lives_ok($$select public.set_lateness(true)$$, 'and on again');
select is((public.lateness_overview() ->> 'from')::date, pg_temp.today(), 'counting from today');
select * from finish();
rollback;
