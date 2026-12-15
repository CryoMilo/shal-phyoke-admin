-- Ride cost: saved with the Bolt link, required with it, cleared with it, never on the customer's status link.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f9100000-0000-0000-0000-00000000000a', 'A-mm', 'A', 50, 'Rice');
insert into auth.users (id, email) values ('b9100000-0000-0000-0000-000000000001', 'tab91@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b9100000-0000-0000-0000-000000000001', 'tab91', 'device', '{pos}');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b9100000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
create temp table ids as select (public.create_order(jsonb_build_object('client_request_id', 'c9100000-0000-0000-0000-000000000001', 'order_type', 'delivery',
  'customer', jsonb_build_object('name', 'Ko Aung', 'delivery_address', 'Soi 24'),
  'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f9100000-0000-0000-0000-00000000000a', 'quantity', 1))))).id as o;

select is((public.set_ride_link((select o from ids), 'https://bolt.eu/r/1', 79)).ride_cost, 79.00::numeric, 'cost saved with the link');
create temp table tok as select public.order_link((select o from ids)) as t;
grant select on tok to anon;
set local role anon;
select is(public.get_order_status((select t from tok)) ->> 'ride_link', 'https://bolt.eu/r/1', 'the customer still sees the link');
select ok(position('ride_cost' in public.get_order_status((select t from tok))::text) = 0, 'the status link never shows the cost');
set local role authenticated;
select throws_like($$select public.set_ride_link((select o from ids), 'https://bolt.eu/r/1', null)$$, '%ride cost%', 'a link needs a cost');
select throws_like($$select public.set_ride_link((select o from ids), 'https://bolt.eu/r/1', 0)$$, '%ride cost%', 'cost 0 refused');
select throws_like($$select public.set_ride_link((select o from ids), 'https://bolt.eu/r/1', -5)$$, '%ride cost%', 'negative cost refused');
select is((public.set_ride_link((select o from ids), null, null)).ride_link, null, 'link cleared');
select is((select ride_cost from public.orders where id = (select o from ids)), null, 'cost cleared with the link');

select * from finish();
rollback;
