-- A returning customer sees the name on their linked customer, and an Order App order with a changed name renames it
-- on approval (Damian, 2026-12-23). A Messenger chat order carries the Facebook name and never renames.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fb000000-0000-0000-0000-000000000001', 'ရှမ်းခေါက်ဆွဲ', 'Shan noodles', 59, 'Noodles', false, '{day}');
insert into public.order_page_links (token, psid, expires_at) values
  ('tokname0000000000000000000000001', 'psid-name-1', now() + interval '12 hours'),
  ('tokname0000000000000000000000002', 'psid-name-2', now() + interval '12 hours'),
  ('tokname0000000000000000000000003', 'psid-name-3', now() + interval '12 hours');
insert into public.customers (id, name, messenger_psid, messenger_name) values
  ('cb000000-0000-0000-0000-000000000001', 'Ko Zaw', 'psid-name-1', 'Zaw Zaw FB'),
  ('cb000000-0000-0000-0000-000000000002', 'Messenger customer', 'psid-name-2', null),
  ('cb000000-0000-0000-0000-000000000009', 'Taken Name', null, null);

select is(public.order_page_state('tokname0000000000000000000000001') ->> 'name', 'Ko Zaw', 'state carries the linked customer''s name');
select is(public.order_page_state('tokname0000000000000000000000002') ->> 'name', null, 'the placeholder name is not shown');
select is(public.order_page_state('tokname0000000000000000000000003') ->> 'name', null, 'no linked customer, no name');

-- An Order App order with a new name renames the linked customer on approval.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('db000000-0000-0000-0000-000000000001', 'psid-name-1', 'page', 'collecting',
   '[{"menu_item_id":"fb000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', '  Ko Zaw   Min ');
select public.bot_place_order('db000000-0000-0000-0000-000000000001');
select is((select name from public.customers where id = 'cb000000-0000-0000-0000-000000000001'), 'Ko Zaw Min', 'a page order renames the customer');

-- A Messenger chat order (Facebook name) leaves the name alone.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('db000000-0000-0000-0000-000000000002', 'psid-name-1', 'chat', 'collecting',
   '[{"menu_item_id":"fb000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Zaw Zaw FB');
select public.bot_place_order('db000000-0000-0000-0000-000000000002');
select is((select name from public.customers where id = 'cb000000-0000-0000-0000-000000000001'), 'Ko Zaw Min', 'a chat order does not rename');

-- A name someone else already has keeps the old name, and the order still goes through.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('db000000-0000-0000-0000-000000000003', 'psid-name-1', 'page', 'collecting',
   '[{"menu_item_id":"fb000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Taken Name');
select lives_ok($$ select public.bot_place_order('db000000-0000-0000-0000-000000000003') $$, 'a taken name does not block the order');
select is((select name from public.customers where id = 'cb000000-0000-0000-0000-000000000001'), 'Ko Zaw Min', 'a taken name keeps the old one');

select * from finish();
rollback;
