-- Count by note (docs/overhaul/2026-12-13-cash-count-design.md): totals from notes, bad counts refused,
-- the bag amount copied onto each count, admin bag checks, and a reason to refund a paid order.
begin;
create extension if not exists pgtap with schema extensions;
delete from public.cash_records; -- counts made on this stack by hand; rolled back at the end
select plan(16);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;
insert into public.orders (id, order_number, payment_method, payment_status) values
  ('c9000000-0000-0000-0000-000000000001', 'ORD-CC-1', 'cash', 'paid'),
  ('c9000000-0000-0000-0000-000000000002', 'ORD-CC-2', 'cash', 'paid'),
  ('c9000000-0000-0000-0000-000000000003', 'ORD-CC-3', null, 'unpaid');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select lives_ok($$select public.record_cash_count('opening', null, '{"500":2,"100":8,"50":6,"20":5}')$$, 'the opening counts the bag by note');
reset role;
select results_eq($$select change_bag::int, income::int, bag_target::int from public.cash_records where kind = 'opening'$$,
  $$values (2200, 0, 2200)$$, 'the opening stores the bag total, an empty drawer and the bag amount');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.record_cash_count('close', '{"100":"3"}', '{"100":22}')$$, '%whole number%', 'a count sent as text is refused');
select throws_like($$select public.record_cash_count('close', '{"100":-1}', '{"100":22}')$$, '%whole number%', 'a negative count is refused');
select throws_like($$select public.record_cash_count('close', '{"100":1.5}', '{"100":22}')$$, '%whole number%', 'a fractional count is refused');
select throws_like($$select public.record_cash_count('close', '{"100":1000}', '{"100":22}')$$, '%whole number%', 'a count over 999 is refused');
select throws_like($$select public.record_cash_count('close', '{"10":4}', '{"100":22}')$$, '%whole number%', 'an unknown note is refused');
select throws_like($$select public.record_cash_count('close', null, '{"100":22}')$$, '%both%', 'a close needs the drawer too');
select lives_ok($$select public.record_cash_count('close', '{"1000":2,"500":1,"100":3,"50":5,"20":2}', '{"100":22}')$$, 'POS closes by note');
reset role;
select is((select income::int from public.cash_records where kind = 'close'), 3090, 'the drawer total is worked out from the notes');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_ok($$select public.record_bag_check('{"100":22}')$$, '42501', null, 'POS cannot record an admin bag check');
select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.record_bag_check('{"100":21}')$$, 'an admin counts the bag');
select is(public.cash_next_step() ->> 'next', 'close', 'a bag check does not change the next count');
insert into public.app_settings (key, value) values ('cash_settings', '{"bagAmount":3000}')
  on conflict (key) do update set value = excluded.value;
reset role;
update public.cash_records set created_at = created_at - interval '1 hour' where kind = 'close';
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.record_cash_count('close', '{"1000":1}', '{"1000":3}');
reset role;
select is((select bag_target::int from public.cash_records where kind = 'close' order by created_at desc limit 1), 3000,
  'a new bag amount is copied onto the next count');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.cancel_order('c9000000-0000-0000-0000-000000000001', '  ')$$, '%reason%', 'staff refunding a paid order must give a reason');
insert into storage.objects (bucket_id, name) values ('refund-photos', 'c9000000-0000-0000-0000-000000000002/p.jpg');
select lives_ok($$select public.cancel_order('c9000000-0000-0000-0000-000000000002', 'customer left', 'c9000000-0000-0000-0000-000000000002/p.jpg');
                  select public.cancel_order('c9000000-0000-0000-0000-000000000003', null)$$,
  'a refund with a reason works, and an unpaid cancel needs none');

select * from finish();
rollback;
