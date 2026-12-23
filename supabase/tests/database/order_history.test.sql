-- My orders in the Order App (Damian, 2026-12-23): a chat's last orders, app and Pillow, to order again.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create temp table o as select id, order_number, total_amount from public.orders where pos_order_status <> 'cancelled' order by created_at desc limit 4;
insert into public.order_page_links (token, psid, expires_at) values ('tokhist0000000000000000000000001', 'psid-hist', now() + interval '1 hour');

-- An app order with a dish the shop marked sold out, a Pillow chat order, one cancelled, one still waiting, and another chat's order.
insert into public.bot_orders (psid, source, status, order_id, fulfilment, created_at, items, sold_out) values
  ('psid-hist', 'page', 'delivered', (select id from o order by id limit 1 offset 0), 'delivery', now() - interval '3 days',
   '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000001", "quantity": 2, "note": "less spicy", "extras": [], "choices": [], "name": "A", "price": 50},
     {"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000002", "quantity": 1, "note": null, "name": "B", "price": 30}]', '[1]'),
  ('psid-hist', 'chat', 'placed', (select id from o order by id limit 1 offset 1), 'pickup', now() - interval '1 day',
   '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000003", "quantity": 1, "note": null, "extras": [{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000004", "quantity": 1, "name": "egg", "price": 9}], "name": "C", "price": 40}]', '[]'),
  ('psid-hist', 'page', 'cancelled', (select id from o order by id limit 1 offset 2), 'pickup', now(), '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000005", "quantity": 1}]', '[]'),
  ('psid-hist', 'page', 'approval_wait', null, 'pickup', now(), '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000006", "quantity": 1}]', '[]'),
  ('psid-other', 'page', 'placed', (select id from o order by id limit 1 offset 3), 'pickup', now(), '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000007", "quantity": 1}]', '[]');

create temp table h (v jsonb);
grant all on h, o to anon;
set local role anon;
insert into h select public.order_page_history('tokhist0000000000000000000000001');
select is(jsonb_array_length((select v from h)), 2, 'placed and delivered orders only, never another chat''s');
select is((select v #>> '{0,order_number}' from h), (select order_number from o order by id limit 1 offset 1), 'newest first');
select is((select v #>> '{0,fulfilment}' from h), 'pickup', 'with how it went out');
select is((select (v #>> '{0,total}')::numeric from h), (select total_amount from o order by id limit 1 offset 1), 'and its total');
select is((select v #> '{0,lines,0,extras}' from h), '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000004", "quantity": 1}]', 'a chat order''s add-ons come back in the cart''s shape');
select is(jsonb_array_length((select v #> '{1,lines}' from h)), 1, 'a dish the shop marked sold out at the time is not part of the order');
select is((select v #> '{1,lines,0}' from h), '{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000001", "quantity": 2, "note": "less spicy", "extras": [], "choices": [], "name": "A", "english": null}', 'lines carry dish, count, note, add-ons, choices and the name it had');
select is(public.order_page_history('unknown00000000000000000000000001'), null, 'an unknown link gets nothing');
reset role;
select is(has_function_privilege('anon', 'public.order_page_history(text)', 'execute'), true, 'the page can call it');

select * from finish();
rollback;
