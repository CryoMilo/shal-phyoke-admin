-- Stamps follow the customer, not the chat (only app orders earn them), and admins can give a coupon to one
-- customer, used only in the Order App (Damian, 2026-12-24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fd000000-0000-0000-0000-000000000001', 'ဆီထမင်း', 'Big plate', 500, 'Rice', false, '{day}');
insert into public.customers (id, name, messenger_psid) values
  ('cd000000-0000-0000-0000-000000000001', 'Ma Hla', 'p-a'),
  ('cd000000-0000-0000-0000-000000000002', 'Ko Other', 'p-other');
insert into public.order_page_links (token, psid, expires_at) values ('tokgift0000000000000000000000001', 'p-b', now() + interval '12 hours');

create function pg_temp.draft(p_id uuid, p_psid text, p_source text) returns void language sql as $$
  insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
    (p_id, p_psid, p_source, 'collecting',
     '[{"menu_item_id":"fd000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":500,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Ma Hla');
$$;

-- An app order from the old chat, then the customer moves to a new chat and orders again.
select pg_temp.draft('dd000000-0000-0000-0000-000000000001', 'p-a', 'page');
select public.bot_place_order('dd000000-0000-0000-0000-000000000001');
update public.customers set messenger_psid = 'p-b' where id = 'cd000000-0000-0000-0000-000000000001';
select pg_temp.draft('dd000000-0000-0000-0000-000000000002', 'p-b', 'page');
select public.bot_place_order('dd000000-0000-0000-0000-000000000002');
select is((public.stamp_status('p-b') ->> 'stamps')::int, 10, 'stamps count the customer''s app orders from both chats');

-- A chat (non-app) order on the same customer earns nothing.
select pg_temp.draft('dd000000-0000-0000-0000-000000000003', 'p-b', 'chat');
select public.bot_place_order('dd000000-0000-0000-0000-000000000003');
select is((public.stamp_status('p-b') ->> 'stamps')::int, 10, 'only app orders earn stamps');

select ok((public.stamp_status('p-none') ->> 'stamps')::int = 0 and (public.stamp_status('p-none') ->> 'coupons')::int = 0,
  'a chat with no customer has no stamps');

select pg_temp.as_app('{"role":"staff","username":"mya"}');
set local role authenticated;
select throws_ok($$ select public.give_coupon('cd000000-0000-0000-0000-000000000001', 100, null, null) $$, '42501', null, 'staff cannot give coupons');
reset role;
select pg_temp.as_app('{"role":"admin","username":"damian"}');
set local role authenticated;
select throws_ok($$ select public.give_coupon('cd000000-0000-0000-0000-000000000001', 12.5, null, null) $$, '22023', null, 'whole baht only');
create temp table g as select public.give_coupon('cd000000-0000-0000-0000-000000000001', 100, '  Thank you for 1 year ', null) as id;
reset role;
select ok((select given_by = 'damian' and note = 'Thank you for 1 year' from public.customer_coupons where id = (select id from g)),
  'an admin gives a coupon, note trimmed');

select is(public.order_page_state('tokgift0000000000000000000000001') -> 'given' -> 0 ->> 'amount', '100', 'the Order App sees the coupon');
select ok(not (public.order_page_state('tokgift0000000000000000000000001') -> 'given' -> 0 ? 'given_by'), 'the customer does not see who gave it');

-- Used on an app order: ฿100 off, the coupon remembers the order.
select pg_temp.draft('dd000000-0000-0000-0000-000000000004', 'p-b', 'page');
update public.bot_orders set given_coupon = (select id from g) where id = 'dd000000-0000-0000-0000-000000000004';
select public.bot_place_order('dd000000-0000-0000-0000-000000000004');
select ok((select o.discount_amount = 100 and o.notes like '%Coupon ฿100%' and c.used_order = o.id
           from public.bot_orders d join public.orders o on o.id = d.order_id, public.customer_coupons c
           where d.id = 'dd000000-0000-0000-0000-000000000004' and c.id = (select id from g)), 'a given coupon takes ฿100 off once');

-- An expired coupon, and somebody else's coupon, are dropped at placing: full price.
insert into public.customer_coupons (id, customer_id, amount, given_by, expires_on) values
  ('ce000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001', 50, 'damian', current_date - 1),
  ('ce000000-0000-0000-0000-000000000002', 'cd000000-0000-0000-0000-000000000002', 50, 'damian', null);
select pg_temp.draft('dd000000-0000-0000-0000-000000000005', 'p-b', 'page');
update public.bot_orders set given_coupon = 'ce000000-0000-0000-0000-000000000001' where id = 'dd000000-0000-0000-0000-000000000005';
select public.bot_place_order('dd000000-0000-0000-0000-000000000005');
select pg_temp.draft('dd000000-0000-0000-0000-000000000006', 'p-b', 'page');
update public.bot_orders set given_coupon = 'ce000000-0000-0000-0000-000000000002' where id = 'dd000000-0000-0000-0000-000000000006';
select public.bot_place_order('dd000000-0000-0000-0000-000000000006');
select ok((select bool_and(coalesce(o.discount_amount, 0) = 0 and d.given_coupon is null)
           from public.bot_orders d join public.orders o on o.id = d.order_id
           where d.id in ('dd000000-0000-0000-0000-000000000005', 'dd000000-0000-0000-0000-000000000006')),
  'an expired or someone else''s coupon is dropped');

-- The order that used the ฿100 coupon is cancelled: the coupon is back.
update public.orders set pos_order_status = 'cancelled' where id = (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000004');
select pg_temp.as_app('{"role":"admin","username":"damian"}');
set local role authenticated;
select is(public.customer_coupons_of('cd000000-0000-0000-0000-000000000001') -> 'given' -> 0 ->> 'amount', '100', 'a cancelled order gives the coupon back');
reset role;

-- An order combined into another is "cancelled" but still carries the discount: the coupon stays used.
insert into public.customer_coupons (id, customer_id, amount, given_by, used_order) values
  ('ce000000-0000-0000-0000-000000000003', 'cd000000-0000-0000-0000-000000000001', 30, 'damian',
   (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000005'));
update public.orders set pos_order_status = 'cancelled', combined_into = (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000006')
where id = (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000005');
select is(public.coupon_amount('ce000000-0000-0000-0000-000000000003', 'cd000000-0000-0000-0000-000000000001'), null, 'a coupon on a combined order is not free again');

select * from finish();
rollback;
