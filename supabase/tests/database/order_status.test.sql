-- Phase 3: payment status and method agree; updated_at and delivery_fee rules. (Stage 3 removed the
-- old-page status mapping; lockdown.test.sql checks the status type.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.orders (id, order_number, payment_method, payment_status)
values ('dddddddd-0000-0000-0000-000000000002', 'x', 'cash', 'paid');

select throws_ok($$insert into public.orders (order_number, payment_status, payment_method) values ('x', 'paid', null)$$,
  '23514', null, 'paid needs a method');
select throws_ok($$insert into public.orders (order_number, payment_status, payment_method) values ('x', 'unpaid', 'cash')$$,
  '23514', null, 'unpaid has no method');

update public.orders set notes = 'touch', updated_at = '2000-01-01' where id = 'dddddddd-0000-0000-0000-000000000002';
select ok((select updated_at > '2001-01-01' from public.orders where id = 'dddddddd-0000-0000-0000-000000000002'),
  'updated_at is maintained');

select col_not_null('public', 'orders', 'delivery_fee', 'delivery_fee is required');

select * from finish();
rollback;
