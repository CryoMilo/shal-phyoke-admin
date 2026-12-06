-- Phase 3 stage 1: customer triggers only on relevant changes; the dead broadcast is gone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.orders (id, order_number, customer_name, customer_phone, order_type)
values ('eeeeeeee-0000-0000-0000-000000000001', 'x', 'Trigger Test', '0811111111', 'delivery');
select isnt((select customer_id from public.orders where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  null, 'insert still links the customer');

-- A sentinel the recalculation would overwrite (it recomputes total_orders from the orders).
update public.customers set total_orders = 99
  where id = (select customer_id from public.orders where id = 'eeeeeeee-0000-0000-0000-000000000001');
-- An old-page save rewrites every column, unchanged ones included.
update public.orders set payment_status = 'paid', payment_method = 'qr', notes = notes,
  customer_name = customer_name, pos_order_status = pos_order_status
  where id = 'eeeeeeee-0000-0000-0000-000000000001';
select is((select c.total_orders from public.customers c join public.orders o on o.customer_id = c.id
           where o.id = 'eeeeeeee-0000-0000-0000-000000000001'),
  99, 'a save that changes no customer field does not re-aggregate the customer');

update public.orders set pos_order_status = 'completed' where id = 'eeeeeeee-0000-0000-0000-000000000001';
select is((select c.total_orders from public.customers c join public.orders o on o.customer_id = c.id
           where o.id = 'eeeeeeee-0000-0000-0000-000000000001'),
  1, 'completing recalculates the customer');

select hasnt_trigger('public', 'orders', 'orders_broadcast_trigger', 'dead broadcast trigger dropped');
select hasnt_function('public', 'orders_broadcast_changes', 'dead broadcast function dropped');

select * from finish();
rollback;
