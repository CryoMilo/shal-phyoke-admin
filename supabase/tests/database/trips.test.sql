-- Phase 3 stage 2: trip functions are atomic (design 5.2).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);
delete from public.delivery_trips; -- the local seed's demo data; rolled back with the test

insert into public.employees (id, name, phone, daily_rate) values
  ('e6000000-0000-0000-0000-000000000001', 'Rider A', '000', 1), ('e6000000-0000-0000-0000-000000000002', 'Rider B', '000', 1);
insert into public.orders (id, order_number, order_type) values
  ('a6000000-0000-0000-0000-000000000001', 'x', 'delivery'),
  ('a6000000-0000-0000-0000-000000000002', 'x', 'delivery'),
  ('a6000000-0000-0000-0000-000000000003', 'x', 'dine_in'),
  ('a6000000-0000-0000-0000-000000000004', 'x', 'delivery');

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000001', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
create temp table t as select public.create_staff_trip('e6000000-0000-0000-0000-000000000001',
  array['a6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000002']::uuid[]) as id;
reset role;
select results_eq($$select employee_id::text, trip_fee, order_count from public.delivery_trips where id = (select id from t)$$,
  $$values ('e6000000-0000-0000-0000-000000000001', 20.00, 2)$$, 'trip created with the default fee');
select results_eq($$select count(*)::int from public.orders where delivery_trip_id = (select id from t) and delivery_fee_paid and delivery_provider = 'in_house'$$,
  $$values (2)$$, 'both orders linked');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.create_staff_trip('e6000000-0000-0000-0000-000000000001',
  array['a6000000-0000-0000-0000-000000000004', 'a6000000-0000-0000-0000-000000000003']::uuid[])$$, 'not a delivery order%', 'a non-delivery order is refused');
reset role;
select is((select count(*)::int from public.delivery_trips), 1, 'a refused trip leaves no trip row');
select is((select delivery_trip_id from public.orders where id = 'a6000000-0000-0000-0000-000000000004'), null, 'and links no order');

-- Trip fees feed payslips: a POS account can record trips but not move, delete or edit them.
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_ok($$select public.transfer_trip((select id from t), 'e6000000-0000-0000-0000-000000000002')$$, '42501', null, 'a POS device cannot move a trip');
select throws_ok($$select public.delete_trip((select id from t))$$, '42501', null, 'a POS device cannot delete a trip');
update public.delivery_trips set trip_fee = 999;
select public.mark_bolt(array['a6000000-0000-0000-0000-000000000004']::uuid[]);
reset role;
select is((select trip_fee from public.delivery_trips where id = (select id from t)), 20.00, 'a POS device cannot edit a trip fee directly');

set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select public.transfer_trip((select id from t), 'e6000000-0000-0000-0000-000000000002');
reset role;
select is((select employee_id::text from public.delivery_trips where id = (select id from t)), 'e6000000-0000-0000-0000-000000000002', 'trip transferred');
select results_eq($$select delivery_provider, delivery_fee_paid, delivery_trip_id from public.orders where id = 'a6000000-0000-0000-0000-000000000004'$$,
  $$values ('bolt'::text, true, null::uuid)$$, 'marked as Bolt');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.unmark_bolt('a6000000-0000-0000-0000-000000000004');
select pg_temp.as_app('{"role":"admin"}');
select public.delete_trip((select id from t));
reset role;
select results_eq($$select delivery_provider, delivery_fee_paid from public.orders where id = 'a6000000-0000-0000-0000-000000000004'$$,
  $$values (null::text, false)$$, 'Bolt unmarked');
select is((select count(*)::int from public.orders where id::text like 'a6000000-%' and (delivery_trip_id is not null or delivery_fee_paid)), 0, 'deleting the trip unlinks its orders');
select is((select count(*)::int from public.delivery_trips), 0, 'trip deleted');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["menu"]}');
select throws_ok($$select public.create_staff_trip('e6000000-0000-0000-0000-000000000001', array['a6000000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'menu-only device cannot make trips');
reset role;

select * from finish();
rollback;
