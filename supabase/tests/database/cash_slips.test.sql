-- Cash slips: a close queues one slip; openings don't; admins can reprint; POS can't read them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.record_cash_count('opening', null, '{"100":22}');
select public.record_cash_count('close', '{"1000":4}', '{"100":21}');
select is((select count(*)::int from public.cash_slips), 0, 'POS cannot read slips');
reset role;
select is((select count(*)::int from public.cash_slips), 1, 'the opening prints nothing; the close queues one slip');
select results_eq($$select label, drawer_cash::int, change_bag::int, status from public.cash_slips$$,
  $$values ('Morning close', 4000, 2100, 'pending')$$, 'the slip carries the morning close');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.record_cash_count('close', '{"1000":4}', '{"100":21}')$$, '%already saved%', 'a close saved again within minutes (lost reply, second tap) is refused');
reset role;
update public.cash_records set created_at = created_at - interval '1 hour' where kind = 'close'; -- the next close comes hours later
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.record_cash_count('close', '{"1000":3}', '{"100":22}');
select throws_ok($$select public.reprint_cash_slip((select id from public.cash_records where kind = 'close' limit 1))$$, '42501', null, 'POS cannot reprint');
select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.reprint_cash_slip((select cash_record_id from public.cash_slips where label = 'Evening close'))$$, 'an admin reprints');
reset role;
select is((select count(*)::int from public.cash_slips where label = 'Evening close'), 2, 'the evening close and its reprint');

select * from finish();
rollback;
