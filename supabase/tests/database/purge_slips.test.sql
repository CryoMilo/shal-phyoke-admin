-- App order slips are due 30 days after the request ended: placed ones by the POS order's close, others by their last change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.orders (id, order_number, order_type, subtotal, total_amount, payment_method, payment_status, pos_order_status, closed_at) values
  ('ab000000-0000-0000-0000-000000000001', 'ORD-SLIP-1', 'takeaway', 10, 10, 'qr', 'paid', 'completed', now() - interval '31 days'),
  ('ab000000-0000-0000-0000-000000000002', 'ORD-SLIP-2', 'takeaway', 10, 10, 'qr', 'paid', 'completed', now() - interval '29 days');
insert into public.bot_orders (id, psid, source, status, order_id, updated_at) values
  ('bb000000-0000-0000-0000-000000000001', 'p-slip', 'page', 'placed', 'ab000000-0000-0000-0000-000000000001', now()),
  ('bb000000-0000-0000-0000-000000000002', 'p-slip', 'page', 'placed', 'ab000000-0000-0000-0000-000000000002', now()),
  ('bb000000-0000-0000-0000-000000000003', 'p-slip', 'page', 'cancelled', null, now() - interval '31 days'),
  ('bb000000-0000-0000-0000-000000000004', 'p-slip', 'page', 'slip_wait', null, now() - interval '40 days');
alter table public.bot_orders disable trigger user;
update public.bot_orders set updated_at = now() - interval '31 days' where id = 'bb000000-0000-0000-0000-000000000003';
update public.bot_orders set updated_at = now() - interval '40 days' where id = 'bb000000-0000-0000-0000-000000000004';
alter table public.bot_orders enable trigger user;
insert into storage.objects (bucket_id, name) values
  ('order-slips', 'bb000000-0000-0000-0000-000000000001/1.jpeg'),
  ('order-slips', 'bb000000-0000-0000-0000-000000000002/1.jpeg'),
  ('order-slips', 'bb000000-0000-0000-0000-000000000003/1.jpeg'),
  ('order-slips', 'bb000000-0000-0000-0000-000000000004/1.jpeg');

select results_eq($$select name from public.due_slip_files() order by name$$,
  $$values ('bb000000-0000-0000-0000-000000000001/1.jpeg'), ('bb000000-0000-0000-0000-000000000003/1.jpeg')$$,
  'slips of requests that ended 30+ days ago are due; open or recent ones stay');
select is(has_function_privilege('authenticated', 'public.due_slip_files()', 'execute'), false, 'only the purge job reads the list');

select * from finish();
rollback;
