-- My orders in the Order App (Damian, 2026-12-23): a chat's last orders, app and Pillow, to order again.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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

-- Which orders are ongoing (Damian, 2026-12-24): they carry their status link's token, the rest carry none.
create temp table g (k text primary key, id uuid default gen_random_uuid());
insert into g (k) values ('cooking'), ('way'), ('handed'), ('done'), ('phone'), ('joined'), ('twin');
insert into public.orders (id, order_type, pos_order_status, subtotal, total_amount, created_at, out_for_delivery_at, delivered_at, closed_at, combined_into)
select g.id, 'delivery', s.status::public.order_status, s.total, s.total, now() - interval '10 minutes', s.out_at, s.handed, s.closed, (select t.id from g t where t.k = s.into_k)
from (values ('cooking', 'pending', 100, null::timestamptz, null::timestamptz, null::timestamptz, null),
             ('way', 'out_for_delivery', 90, now(), null, null, null),
             ('handed', 'out_for_delivery', 80, now(), now(), null, null),
             ('done', 'completed', 70, null, null, now(), null),
             ('phone', 'pending', 250, null, null, null, null),
             ('joined', 'cancelled', 0, null, null, null, 'phone'),
             ('twin', 'cancelled', 0, null, null, null, 'cooking')) s(k, status, total, out_at, handed, closed, into_k)
join g on g.k = s.k order by s.into_k nulls first;
insert into public.order_links (order_id) select id from g on conflict (order_id) do nothing;
insert into public.order_page_links (token, psid, expires_at) values ('toklive0000000000000000000000001', 'psid-live', now() + interval '1 hour');
insert into public.bot_orders (psid, source, status, order_id, fulfilment, created_at, items, sold_out)
select 'psid-live', 'page', 'placed', id, 'delivery', now() - interval '10 minutes', '[{"menu_item_id": "aaaaaaaa-0000-0000-0000-000000000001", "quantity": 1}]', '[]' from g where k <> 'phone';
create temp table l as
  select g.k, e.v from g left join lateral (
    select v from jsonb_array_elements(public.order_page_history('toklive0000000000000000000000001')) v
    where v ->> 'order_number' = (select order_number from public.orders where id = g.id)) e on true;
select is((select v ->> 'track_token' from l where k = 'cooking'), (select token from public.order_links where order_id = (select id from g where k = 'cooking')), 'an order being cooked carries its status link token');
select isnt((select v ->> 'track_token' from l where k = 'way'), null, 'so does one on the way');
select is((select (v is not null, v ->> 'track_token') from l where k = 'handed'), (true, null::text), 'handed over: listed, no longer ongoing');
select is((select (v is not null, v ->> 'track_token') from l where k = 'done'), (true, null::text), 'completed: listed, not ongoing');
select is((select (v ->> 'track_token' is not null, (v ->> 'total')::numeric) from l where k = 'joined'), (true, 250::numeric), 'joined to a phone order: still ongoing, with the total to pay');
select is((select v from l where k = 'twin'), null, 'joined to the same customer''s other order: listed once, as that one');

select * from finish();
rollback;
