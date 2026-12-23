-- Pickup: its own order type (Damian, 2026-12-23). Ordered ahead and collected; behaves like a takeaway
-- (status link, Ready, combining with another pickup), prints "Pickup", and app/chat pickups are saved as one.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'till@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

select ok('pickup' = any(enum_range(null::public.order_type)::text[]), 'pickup is an order type');
select is(public.table_label('pickup', null), 'Pickup', 'the slip says Pickup');
select is(public.table_label('takeaway', null), 'Takeaway', 'takeaway still says Takeaway');

insert into public.orders (id, order_number, order_type, customer_name, payment_method, payment_status, pos_order_status,
                           subtotal, discount_amount, delivery_fee, total_amount) values
  ('e0000000-0000-0000-0000-000000000001', 'x', 'pickup', 'Ma Thida', 'qr', 'paid', 'pending', 59, 0, 0, 59),
  ('e0000000-0000-0000-0000-000000000002', 'x', 'pickup', 'Ma Thida', 'qr', 'paid', 'pending', 59, 0, 0, 59);
insert into public.order_lines (order_id, menu_item_id, kind, position, quantity, unit_price, line_total, name_burmese)
select o, (select id from public.menu_items order by id limit 1), 'item', 1, 1, 59, 59, 'dish'
from unnest(array['e0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002']::uuid[]) o;

set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select isnt(public.order_link('e0000000-0000-0000-0000-000000000001'), null, 'a pickup gets a status link');
select lives_ok($$ select public.combine_orders('e0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001') $$, 'two pickups combine');
select is((select pos_order_status::text from public.mark_ready('e0000000-0000-0000-0000-000000000001')), 'ready', 'a pickup can be marked Ready');
reset role;

-- App and chat pickups are saved as Pickup; deliveries stay Delivery.
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fc000000-0000-0000-0000-000000000001', 'ရှမ်းခေါက်ဆွဲ', 'Shan noodles', 59, 'Noodles', false, '{day}');
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name, address) values
  ('dc000000-0000-0000-0000-000000000001', 'psid-pick-1', 'page', 'collecting',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Ma Thida', null),
  ('dc000000-0000-0000-0000-000000000002', 'psid-pick-2', 'chat', 'collecting',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Aye Aye', null),
  ('dc000000-0000-0000-0000-000000000003', 'psid-pick-3', 'page', 'collecting',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'delivery', 40, 'cod', 'Ko Zaw', 'Tower B');
select public.bot_place_order(id) from public.bot_orders where id::text like 'dc000000%' order by id;
select is((select o.order_type::text from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'dc000000-0000-0000-0000-000000000001'), 'pickup', 'an Order App pickup is a Pickup');
select is((select o.order_type::text from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'dc000000-0000-0000-0000-000000000002'), 'pickup', 'a chat pickup is a Pickup');
select is((select o.order_type::text from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'dc000000-0000-0000-0000-000000000003'), 'delivery', 'a delivery stays Delivery');

select * from finish();
rollback;
