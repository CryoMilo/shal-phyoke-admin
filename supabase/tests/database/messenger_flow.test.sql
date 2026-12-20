-- Messenger flow test: drafts, placing the POS order from a draft, and the Delivered call back to the bot.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

select has_column('public', 'customers', 'messenger_psid', 'customers keep their Messenger id');
select ok((select relrowsecurity from pg_class where oid = 'public.bot_orders'::regclass), 'bot_orders has row level security');

-- Two dishes from the seed menu: one plain, one with a fee.
create temp table d as select id, price from public.menu_items where is_active and archived_at is null and not is_combo order by price limit 2;
grant select on d to anon, authenticated;

insert into public.bot_orders (id, psid, status, fulfilment, address, fee, messenger_name, items)
select '7b000000-0000-0000-0000-000000000001', 'PSID-1', 'slip_wait', 'delivery', 'The Rich', 29, 'Ko Test',
  jsonb_build_array(jsonb_build_object('menu_item_id', (select id from d order by price limit 1), 'quantity', 2),
                    jsonb_build_object('menu_item_id', (select id from d order by price desc limit 1), 'quantity', 1, 'note', 'less spicy'));

insert into public.bot_orders (psid, status) values ('PSID-1', 'collecting'); -- a paid draft (slip_wait) no longer blocks one (2026-12-21)
select throws_ok($$ insert into public.bot_orders (psid, status) values ('PSID-1', 'collecting') $$, '23505', null,
  'one open draft per customer');

set local role authenticated;
select throws_ok($$ select public.bot_place_order('7b000000-0000-0000-0000-000000000001') $$, '42501', null, 'the app cannot place bot orders');
select throws_ok($$ select * from public.bot_orders $$, '42501', null, 'the app cannot read drafts');
reset role;

create temp table placed as select public.bot_place_order('7b000000-0000-0000-0000-000000000001') as r;
create temp table o as select * from public.orders where id = (select (r ->> 'order_id')::uuid from placed);

select is((select order_type::text from o), 'delivery', 'a delivery order');
select is((select payment_status::text || '/' || payment_method::text from o), 'paid/qr', 'paid by QR');
select is((select created_by_name from o), 'Messenger bot', 'made by the Messenger bot');
select is((select total_amount from o),
  (select min(price) * 2 + max(price) + 29 from d), 'total is the menu prices plus the fee');
select is((select count(*)::int from public.order_lines where order_id = (select id from o)), 2, 'two lines');
select ok((select (r ->> 'token') is not null and (r ->> 'token') = (select token from public.order_links where order_id = (select id from o)) from placed),
  'the status-link token comes back');
select is((select c.messenger_psid || '/' || c.name from public.customers c join o on o.customer_id = c.id), 'PSID-1/Ko Test',
  'the customer is created with the Messenger id and name');
select is((select status || '/' || (order_id = (select id from o))::text from public.bot_orders where id = '7b000000-0000-0000-0000-000000000001'),
  'placed/true', 'the draft is placed and linked');
select is((select (public.bot_place_order('7b000000-0000-0000-0000-000000000001') ->> 'order_id')::uuid), (select id from o),
  'placing again returns the same order');

-- Delivered: one call to the bot.
update public.orders set delivered_at = now() where id = (select id from o);
select is((select count(*)::int from net.http_request_queue where url = 'http://functions.test/functions/v1/messenger/event'
  and convert_from(body, 'utf8')::jsonb ->> 'kind' = 'delivered'), 1, 'delivered calls the bot once');
update public.orders set notes = 'x' where id = (select id from o);
select is((select count(*)::int from net.http_request_queue where url = 'http://functions.test/functions/v1/messenger/event'), 1,
  'other updates do not call it again');

select * from finish();
rollback;
