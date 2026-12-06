-- Phase 3 stage 1: slim statuses, and old-page writes mapped onto them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.orders (id, order_number, payment_method, payment_status)
values ('dddddddd-0000-0000-0000-000000000001', 'x', 'unpaid', 'unpaid');
select is((select payment_method::text from public.orders where id = 'dddddddd-0000-0000-0000-000000000001'),
  null, 'old page: unpaid method stored as null');

insert into public.orders (id, order_number, payment_method, payment_status)
values ('dddddddd-0000-0000-0000-000000000002', 'x', 'cash', 'paid');
update public.orders set pos_order_status = 'refunded' where id = 'dddddddd-0000-0000-0000-000000000002';
select results_eq(
  $$select pos_order_status::text, payment_status::text, payment_method::text from public.orders
    where id = 'dddddddd-0000-0000-0000-000000000002'$$,
  $$values ('cancelled', 'refunded', 'cash')$$,
  'old page: refund becomes cancelled + refunded, method kept');

update public.orders set pos_order_status = 'cancelled' where id = 'dddddddd-0000-0000-0000-000000000001';
select is((select payment_status::text from public.orders where id = 'dddddddd-0000-0000-0000-000000000001'),
  'unpaid', 'cancelling an unpaid order leaves it unpaid');

select throws_ok($$insert into public.orders (order_number, payment_status, payment_method) values ('x', 'paid', null)$$,
  '23514', null, 'paid needs a method');
select throws_ok($$insert into public.orders (order_number, payment_status, payment_method) values ('x', 'unpaid', 'cash')$$,
  '23514', null, 'unpaid has no method');

select is((select count(*)::int from public.orders where pos_order_status = 'refunded'), 0, 'no refunded status rows');
select is((select count(*)::int from public.orders where payment_method = 'unpaid'), 0, 'no unpaid method rows');

update public.orders set notes = 'touch', updated_at = '2000-01-01' where id = 'dddddddd-0000-0000-0000-000000000002';
select ok((select updated_at > '2001-01-01' from public.orders where id = 'dddddddd-0000-0000-0000-000000000002'),
  'updated_at is maintained');

select col_not_null('public', 'orders', 'delivery_fee', 'delivery_fee is required');

select * from finish();
rollback;
