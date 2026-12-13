-- Refund photos and kitchen cancel tickets (docs/overhaul/2026-12-13-cash-count-design.md, Additions).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'till@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;
insert into public.orders (id, order_number, order_type, table_number, payment_method, payment_status, created_by_name, created_at) values
  ('ca000000-0000-0000-0000-000000000001', 'ORD-CT-1', 'dine_in', '4', 'cash', 'paid', 'Su Su', '2026-12-19 12:05+07'),
  ('ca000000-0000-0000-0000-000000000002', 'ORD-CT-2', 'takeaway', null, 'qr', 'paid', 'Ko Thu', now()),
  ('ca000000-0000-0000-0000-000000000003', 'ORD-CT-3', 'takeaway', null, null, 'unpaid', 'Ko Thu', now()),
  ('ca000000-0000-0000-0000-000000000004', 'ORD-CT-4', 'takeaway', null, null, 'unpaid', 'Ko Thu', now()),
  ('ca000000-0000-0000-0000-000000000005', 'ORD-CT-5', 'delivery', null, null, 'unpaid', 'Ko Thu', now());
update public.orders set customer_name = null, delivery_address = '12 Soi 5' where id = 'ca000000-0000-0000-0000-000000000005';
insert into storage.objects (bucket_id, name) values
  ('refund-photos', 'ca000000-0000-0000-0000-000000000001/a.jpg'),
  ('refund-photos', 'ca000000-0000-0000-0000-000000000002/b.jpg');
insert into storage.objects (bucket_id, name, created_at) values
  ('refund-photos', 'ca000000-0000-0000-0000-000000000003/old.jpg', now() - interval '61 days'),
  ('refund-photos', 'ca000000-0000-0000-0000-000000000004/new.jpg', now() - interval '59 days');
-- Order numbers are given by the database; the tests refer to them by id.
insert into public.print_jobs (order_no, items, status)
select order_number, '[]'::jsonb, case id when 'ca000000-0000-0000-0000-000000000001' then 'done' else 'pending' end
from public.orders where id in ('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000002')
union all select order_number, '[]'::jsonb, 'done' from public.orders where id = 'ca000000-0000-0000-0000-000000000005';
create function pg_temp.no(n int) returns text language sql as $$
  select order_number from public.orders where id = ('ca000000-0000-0000-0000-00000000000' || n)::uuid;
$$;

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.cancel_order('ca000000-0000-0000-0000-000000000001', 'customer left')$$, '%photo%', 'staff need a photo to refund a paid order');
select throws_like($$select public.cancel_order('ca000000-0000-0000-0000-000000000001', 'customer left', 'ca000000-0000-0000-0000-000000000002/b.jpg')$$,
  '%photo%', 'a photo from another order is refused');
select throws_like($$select public.cancel_order('ca000000-0000-0000-0000-000000000001', 'customer left', 'ca000000-0000-0000-0000-000000000001/none.jpg')$$,
  '%photo%', 'a photo that was never uploaded is refused');
select lives_ok($$select public.cancel_order('ca000000-0000-0000-0000-000000000001', 'customer left', 'ca000000-0000-0000-0000-000000000001/a.jpg')$$,
  'a staff refund with a reason and a photo goes through');
select is_empty($$select * from public.cancel_tickets$$, 'POS cannot read cancel tickets');
reset role;
select is((select refund_photo_path from public.orders where id = 'ca000000-0000-0000-0000-000000000001'),
  'ca000000-0000-0000-0000-000000000001/a.jpg', 'the refund keeps its photo');
select results_eq($$select order_no = pg_temp.no(1), table_no, submitted_by, ordered_at = '2026-12-19 12:05+07', cancelled_by from public.cancel_tickets$$,
  $$values (true, 'T-4', 'Su Su', true, 'till@shop.test')$$, 'a printed order gets one cancel ticket for the kitchen');

set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.cancel_order('ca000000-0000-0000-0000-000000000002', 'wrong order')$$, 'an admin refunds with a reason only');
reset role;
select is((select status from public.print_jobs where order_no = pg_temp.no(2)), 'failed', 'a ticket still waiting to print is stopped');
select is((select count(*)::int from public.cancel_tickets where order_no = pg_temp.no(2)), 0, 'and no cancel ticket prints for it');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.cancel_order('ca000000-0000-0000-0000-000000000003', null);
reset role;
select is((select count(*)::int from public.cancel_tickets where order_no = pg_temp.no(3)), 0, 'an order with no kitchen ticket prints nothing');
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.cancel_order('ca000000-0000-0000-0000-000000000005', null);
reset role;
select is((select customer_name from public.cancel_tickets where order_no = pg_temp.no(5)), '12 Soi 5', 'a delivery without a name shows its address');
select results_eq($$select name from public.due_refund_photos()$$, $$values ('ca000000-0000-0000-0000-000000000003/old.jpg')$$,
  'refund photos are due for deletion after 60 days');

select * from finish();
rollback;
