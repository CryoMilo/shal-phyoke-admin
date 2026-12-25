-- Stamps follow the customer, not the chat (only app orders earn them), and admins can give a coupon to one
-- customer, used only in the Order App (Damian, 2026-12-24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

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
update public.orders set pos_order_status = 'cancelled', subtotal = 0, total_amount = 0, discount_amount = 0, combined_into = (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000006')
where id = (select order_id from public.bot_orders where id = 'dd000000-0000-0000-0000-000000000005');
select is(public.coupon_amount('ce000000-0000-0000-0000-000000000003', 'cd000000-0000-0000-0000-000000000001'), null, 'a coupon on a combined order is not free again');

-- A customer paid the discounted total, then the coupon's end date passed before Paid: the discount stays.
insert into public.customer_coupons (id, customer_id, amount, given_by, expires_on) values
  ('ce000000-0000-0000-0000-000000000004', 'cd000000-0000-0000-0000-000000000001', 40, 'damian', current_date - 1);
select pg_temp.draft('dd000000-0000-0000-0000-000000000007', 'p-b', 'page');
update public.bot_orders set given_coupon = 'ce000000-0000-0000-0000-000000000004', status = 'slip_wait', pay = 'promptpay' where id = 'dd000000-0000-0000-0000-000000000007';
select is((public.draft_quote('dd000000-0000-0000-0000-000000000007') ->> 'discount')::numeric, 40::numeric, 'a coupon past its end date while paying still shows on the quote');
update public.bot_orders set status = 'placed' where id = 'dd000000-0000-0000-0000-000000000007'; -- as Pillow's placeDraft does
select public.bot_place_order('dd000000-0000-0000-0000-000000000007');
select is((select o.discount_amount from public.bot_orders d join public.orders o on o.id = d.order_id where d.id = 'dd000000-0000-0000-0000-000000000007'),
  40::numeric, 'and stays on the order at Paid');

-- Merging a chat's auto-made customer into an old one moves its coupons; the chat's stamps follow it.
insert into public.customers (id, name, messenger_psid) values ('cd000000-0000-0000-0000-000000000009', 'Ma Hla #2', 'p-x');
insert into public.customer_coupons (id, customer_id, amount, given_by) values
  ('ce000000-0000-0000-0000-000000000009', 'cd000000-0000-0000-0000-000000000009', 25, 'damian');
insert into public.customers (id, name) values ('cd000000-0000-0000-0000-000000000008', 'Ma Hla Old');
select pg_temp.as_app('{"role":"admin","username":"damian"}');
set local role authenticated;
select public.link_messenger('cd000000-0000-0000-0000-000000000008', 'p-x');
reset role;
select is((select customer_id from public.customer_coupons where id = 'ce000000-0000-0000-0000-000000000009'),
  (select id from public.customers where messenger_psid = 'p-x'), 'a merge keeps the coupons');
-- Change: the chat p-b is taken off Ma Hla and put on Ko Other; its app orders stay on Ma Hla but still count for the chat.
update public.customers set messenger_psid = null where id = 'cd000000-0000-0000-0000-000000000001';
update public.customers set messenger_psid = 'p-b' where id = 'cd000000-0000-0000-0000-000000000002';
select ok((public.stamp_status('p-b') ->> 'stamps')::int >= 5, 'a chat moved to another customer keeps the stamps it earned');
select is((public.stamp_status_of('cd000000-0000-0000-0000-000000000001') ->> 'stamps')::int
          + (public.stamp_status_of('cd000000-0000-0000-0000-000000000002') ->> 'stamps')::int,
          (select sum(floor(o.subtotal / 100))::int from public.bot_orders d join public.orders o on o.id = d.order_id
           where d.source = 'page' and o.pos_order_status <> 'cancelled'
             and o.customer_id in ('cd000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000002')),
  'and no order counts for both customers');

-- What is left over after a stamp is not carried to the next order: ฿150 twice is 2 stamps, not 3 (Damian, 2026-12-24).
insert into public.customers (id, name, messenger_psid) values ('cd000000-0000-0000-0000-000000000007', 'Ko Left', 'p-left');
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fd000000-0000-0000-0000-000000000002', 'အသေး', 'Small plate', 150, 'Rice', false, '{day}');
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('dd000000-0000-0000-0000-000000000071', 'p-left', 'page', 'collecting', '[{"menu_item_id":"fd000000-0000-0000-0000-000000000002","name":"x","quantity":1,"price":150,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Ko Left');
select public.bot_place_order('dd000000-0000-0000-0000-000000000071');
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('dd000000-0000-0000-0000-000000000072', 'p-left', 'page', 'collecting', '[{"menu_item_id":"fd000000-0000-0000-0000-000000000002","name":"x","quantity":1,"price":150,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Ko Left');
select public.bot_place_order('dd000000-0000-0000-0000-000000000072');
select is((public.stamp_status('p-left') ->> 'stamps')::int, 2, 'the amount left over does not carry to the next order');

-- The page shows the name a request was sent with (its card after a stock check).
insert into public.order_page_links (token, psid, expires_at) values ('tokleft0000000000000000000000001', 'p-left', now() + interval '12 hours');
select is(public.order_page_state('tokleft0000000000000000000000001') -> 'draft' ->> 'messenger_name', 'Ko Left', 'the draft carries its name');

select * from finish();
rollback;
