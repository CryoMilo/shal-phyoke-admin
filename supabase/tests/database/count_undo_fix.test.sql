-- Staff see today's counts and undo the latest within 20 minutes; admins fix any count, on record.
begin;
create extension if not exists pgtap with schema extensions;
delete from public.cash_undos; delete from public.cash_records; -- counts made on this stack by hand; rolled back at the end
select plan(17);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'till@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;
create function pg_temp.pos() returns void language sql as $$ select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}') $$;
create function pg_temp.admin() returns void language sql as $$ select pg_temp.as_app('{"role":"admin"}') $$;
grant execute on function pg_temp.pos(), pg_temp.admin() to authenticated;

set local role authenticated;
select pg_temp.pos();
select public.record_cash_count('opening', null, '{"100":22}');
reset role;
update public.cash_records set created_at = now() - interval '9 hours'; -- one transaction shares one now()
set local role authenticated;
select pg_temp.pos();
select public.record_cash_count('close', '{"1000":3}', '{"100":22}');
select results_eq($$select kind, income::int, change_bag::int, can_undo from public.todays_cash_counts() order by created_at$$,
  $$values ('opening', 0, 2200, false), ('close', 3000, 2200, true)$$, 'staff see today''s counts; only the latest can be undone');
select throws_like($$select public.undo_cash_count((select id from public.todays_cash_counts() where kind = 'opening'))$$,
  '%latest%', 'an earlier count cannot be undone');
select lives_ok($$select public.undo_cash_count((select id from public.todays_cash_counts() where kind = 'close'))$$, 'the latest count is undone');
select is(public.cash_next_step() ->> 'next', 'close', 'the close is counted again');
select is_empty($$select * from public.cash_undos$$, 'POS cannot read undone counts');
reset role;
select is((select count(*)::int from public.cash_slips), 0, 'its slip goes with it');
select results_eq($$select day = (now() at time zone 'Asia/Bangkok')::date, kind, (record ->> 'income')::numeric::int, undone_by_name from public.cash_undos$$,
  $$values (true, 'close', 3000, 'till@shop.test')$$, 'the undone count is kept for admins');

set local role authenticated;
select pg_temp.pos();
select public.record_cash_count('close', '{"1000":3}', '{"100":22}');
reset role;
update public.cash_records set created_at = now() - interval '21 minutes' where kind = 'close';
set local role authenticated;
select pg_temp.pos();
select is((select can_undo from public.todays_cash_counts() where kind = 'close'), false, 'after 20 minutes there is no undo');
select throws_like($$select public.undo_cash_count((select id from public.todays_cash_counts() where kind = 'close'))$$,
  '%20 minutes%', 'and the database refuses it');
select throws_ok($$select public.fix_cash_count((select id from public.todays_cash_counts() where kind = 'close'), '{"1000":2}', '{"100":22}', false)$$,
  '42501', null, 'staff cannot fix a count');

select pg_temp.admin();
select lives_ok($$select public.fix_cash_count((select id from public.cash_records where kind = 'close'), '{"1000":2,"500":1,"100":4}', '{"100":22}', true)$$,
  'an admin fixes a count, any time');
reset role;
select results_eq($$select income::int, first_income::int, first_change_bag::int, fixed_by_name, fixed_at is not null from public.cash_records where kind = 'close'$$,
  $$values (2900, 3000, 2200, 'till@shop.test', true)$$, 'the fix is kept with what staff first counted');
select results_eq($$select drawer_cash::int, label from public.cash_slips where drawer_cash = 2900$$,
  $$values (2900, 'Morning close (fixed)')$$, 'a new slip prints with the fixed amount, marked fixed');

set local role authenticated;
select pg_temp.admin();
select public.fix_cash_count((select id from public.cash_records where kind = 'close'), '{"1000":3}', '{"100":22}', false);
reset role;
select is((select first_income::int from public.cash_records where kind = 'close'), 3000, 'a second fix keeps the staff''s first count');
reset role;
update public.cash_records set created_at = now() where kind = 'close';
set local role authenticated;
select pg_temp.pos();
select throws_like($$select public.undo_cash_count((select id from public.todays_cash_counts() where kind = 'close'))$$,
  '%admin fixed%', 'a count an admin fixed cannot be undone');
reset role;

set local role authenticated;
select pg_temp.admin();
select lives_ok($$select public.fix_cash_count((select id from public.cash_records where kind = 'opening'), null, '{"100":20}', false)$$,
  'an admin fixes an opening (bag only)');
reset role;
select is((select change_bag::int from public.cash_records where kind = 'opening'), 2000, 'the opening bag is fixed');

select * from finish();
rollback;
