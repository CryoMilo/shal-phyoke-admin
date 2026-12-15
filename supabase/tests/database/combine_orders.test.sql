-- Combining a customer's second takeaway/delivery order into the first, and undoing it
-- (docs/overhaul/mockups/2026-12-15-combine-orders.html).
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'till@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;
create function pg_temp.o(n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.no(n int) returns text language sql as $$ select order_number from public.orders where id = pg_temp.o(n) $$;

-- 1 target (on the way, paid QR), 2 source (pending, paid QR), 3 paid cash, 4 takeaway, 5 has a discount, 6 on a trip.
insert into public.orders (id, order_number, order_type, customer_name, payment_method, payment_status, pos_order_status,
                           subtotal, discount_amount, delivery_fee, total_amount, notes) values
  (pg_temp.o(1), 'x', 'delivery', 'Minzayya', 'qr', 'paid', 'out_for_delivery', 217, 0, 79, 296, null),
  (pg_temp.o(2), 'x', 'delivery', 'Minzayya', 'qr', 'paid', 'pending', 118, 0, 40, 158, 'Extra chilli'),
  (pg_temp.o(3), 'x', 'delivery', 'Minzayya', 'cash', 'paid', 'pending', 50, 0, 0, 50, null),
  (pg_temp.o(4), 'x', 'takeaway', 'Rina', 'qr', 'paid', 'pending', 50, 0, 0, 50, null),
  (pg_temp.o(5), 'x', 'delivery', 'Minzayya', 'qr', 'paid', 'pending', 100, 10, 0, 90, null),
  (pg_temp.o(6), 'x', 'delivery', 'Minzayya', 'qr', 'paid', 'pending', 60, 0, 0, 60, null),
  (pg_temp.o(7), 'x', 'delivery', 'Nandar', 'qr', 'paid', 'pending', 60, 0, 0, 60, null);
insert into public.order_lines (order_id, menu_item_id, kind, position, quantity, unit_price, line_total, name_burmese)
select pg_temp.o(n), (select id from public.menu_items order by id limit 1), 'item', p, 1, t, t, 'dish'
from (values (1, 1, 117), (1, 2, 100), (2, 1, 59), (2, 2, 59), (3, 1, 50), (4, 1, 50), (5, 1, 100), (6, 1, 60), (7, 1, 60)) v(n, p, t);
insert into public.print_jobs (order_no, items, status) select pg_temp.no(2), '[]'::jsonb, 'done';
insert into public.delivery_trips (id, employee_id, order_count)
select 'c1000000-0000-0000-0000-000000000001', id, 2 from public.employees order by id limit 1;
update public.orders set delivery_trip_id = 'c1000000-0000-0000-0000-000000000001', delivery_provider = 'in_house' where id = pg_temp.o(6);
insert into public.order_links (order_id) values (pg_temp.o(2));

set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select pg_temp.as_app('{"role":"staff"}');
select throws_like($$select public.combine_orders(pg_temp.o(2), pg_temp.o(1))$$, '%only admins%', 'staff cannot combine');
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.combine_orders(pg_temp.o(2), pg_temp.o(1))$$, '%only admins%', 'a POS device cannot combine');
select pg_temp.as_app('{"role":"admin"}');
select throws_like($$select public.combine_orders(pg_temp.o(2), pg_temp.o(2))$$, '%two different orders%', 'an order cannot join itself');
select throws_like($$select public.combine_orders(pg_temp.o(2), pg_temp.o(3))$$, '%paid differently%', 'orders paid differently cannot combine');
select throws_like($$select public.combine_orders(pg_temp.o(7), pg_temp.o(2))$$, '%different customers%', 'another customer''s order cannot join (its link would show this address)');
select throws_like($$select public.combine_orders(pg_temp.o(4), pg_temp.o(2))$$, '%takeaway order and a delivery order%', 'takeaway and delivery stay apart');
select throws_like($$select public.combine_orders(pg_temp.o(6), pg_temp.o(1))$$, '%on a trip%', 'an order on another trip stays put');
select lives_ok($$select public.combine_orders(pg_temp.o(2), pg_temp.o(1))$$, 'staff combine two orders paid the same way');
reset role;

select results_eq($$select subtotal, discount_amount, delivery_fee, total_amount, pos_order_status::text from public.orders where id = pg_temp.o(1)$$,
  $$values (335.00, 0.00, 119.00, 454.00, 'out_for_delivery')$$, 'the target holds both orders'' money, fees included');
select results_eq($$select subtotal, delivery_fee, total_amount, pos_order_status::text, payment_status::text, combined_into = pg_temp.o(1) from public.orders where id = pg_temp.o(2)$$,
  $$values (0.00, 0.00, 0.00, 'cancelled', 'paid', true)$$, 'the source is closed at zero, so nothing counts twice');
select results_eq($$select position::int from public.order_lines where order_id = pg_temp.o(1) order by position$$,
  $$values (1), (2), (3), (4)$$, 'its dishes follow the target''s');
select is_empty($$select 1 from public.order_lines where order_id = pg_temp.o(2)$$, 'the source keeps no dishes');
select is((select notes from public.orders where id = pg_temp.o(1)), pg_temp.no(2) || ': Extra chilli', 'the source''s note moves with it');
select is((select count(*)::int from public.cancel_tickets), 0, 'no cancel ticket prints');
select is((select count(*)::int from public.print_jobs), 1, 'nothing prints again');
select is(public.get_order_status((select token from public.order_links where order_id = pg_temp.o(2)))->>'order_number', pg_temp.no(1),
  'the source''s status link shows the combined order');

set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select throws_like($$select public.combine_orders(pg_temp.o(2), pg_temp.o(1))$$, '%not open%', 'a combined order cannot combine again');
select throws_like($$select public.combine_orders(pg_temp.o(3), pg_temp.o(2))$$, '%not open%', 'nothing joins a combined order');
select lives_ok($$select public.uncombine_order(pg_temp.o(2))$$, 'undo right after');
reset role;

select results_eq($$select subtotal, delivery_fee, total_amount, notes from public.orders where id = pg_temp.o(1)$$,
  $$values (217.00, 79.00, 296.00, null::text)$$, 'undo gives the target back its own money and note');
select results_eq($$select subtotal, delivery_fee, total_amount, pos_order_status::text, combined_into, closed_at from public.orders where id = pg_temp.o(2)$$,
  $$values (118.00, 40.00, 158.00, 'pending', null::uuid, null::timestamptz)$$, 'and reopens the source as it was');
select results_eq($$select order_id = pg_temp.o(2), position::int from public.order_lines where order_id in (pg_temp.o(1), pg_temp.o(2)) order by order_id = pg_temp.o(2), position$$,
  $$values (false, 1), (false, 2), (true, 1), (true, 2)$$, 'its dishes go back in their places');
select throws_like($$select public.uncombine_order(pg_temp.o(2))$$, '%nothing to undo%', 'undo only once');

-- Undo refuses a target changed since (here its total), and keeps the record for later.
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select public.combine_orders(pg_temp.o(2), pg_temp.o(1));
reset role;
update public.orders set subtotal = subtotal + 5, total_amount = total_amount + 5 where id = pg_temp.o(1);
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select throws_like($$select public.uncombine_order(pg_temp.o(2))$$, '%changed since%', 'undo refuses a combined order changed since');
reset role;
select is((select count(*)::int from public.order_combines where source_id = pg_temp.o(2)), 1, 'a refused undo keeps its record');
update public.orders set subtotal = subtotal - 5, total_amount = total_amount - 5 where id = pg_temp.o(1);
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select public.uncombine_order(pg_temp.o(2));
reset role;

-- Trips: the same trip loses one order; a discount moves with its order.
update public.orders set delivery_trip_id = 'c1000000-0000-0000-0000-000000000001', delivery_provider = 'in_house' where id = pg_temp.o(1);
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.combine_orders(pg_temp.o(6), pg_temp.o(1))$$, 'an order on the same trip combines');
select lives_ok($$select public.combine_orders(pg_temp.o(5), pg_temp.o(1))$$, 'a discounted order combines');
reset role;
select is((select order_count from public.delivery_trips where id = 'c1000000-0000-0000-0000-000000000001'), 1, 'the trip counts one order fewer');
select is((select discount_amount from public.orders where id = pg_temp.o(1)), 10.00, 'the discount moves with its order');

-- Undo is short-lived and needs the target unchanged.
update public.order_combines set created_at = now() - interval '6 minutes' where source_id = pg_temp.o(6);
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select throws_like($$select public.uncombine_order(pg_temp.o(6))$$, '%too late%', 'undo ends after 5 minutes');
reset role;
select is((select has_function_privilege('anon', 'public.combine_orders(uuid, uuid)', 'execute')), false, 'signed-out callers cannot combine');

select * from finish();
rollback;
