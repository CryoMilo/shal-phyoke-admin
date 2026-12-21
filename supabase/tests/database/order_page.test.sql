-- The order page: private links, anon reads, a quote that matches the real order, notes/phone/coupon reaching the POS,
-- stamps from page orders, and the 2-minute timeout job.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fa000000-0000-0000-0000-000000000001', 'ရှမ်းခေါက်ဆွဲ', 'Shan noodles', 59, 'Noodles', false, '{day}'),
  ('fa000000-0000-0000-0000-000000000002', 'ကြက်ဥကြော်', 'Fried egg', 10, 'Extra', false, '{}'),
  ('fa000000-0000-0000-0000-000000000003', 'အုန်းနို့ခေါက်ဆွဲ', 'Ohn no khao swe', 120, 'Noodles', true, '{}');
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('fa000000-0000-0000-0000-000000000001', 'fa000000-0000-0000-0000-000000000002', 10);
insert into public.order_page_links (token, psid, expires_at) values
  ('tok00000000000000000000000000001', 'psid-page-1', now() + interval '12 hours'),
  ('tok00000000000000000000000000002', 'psid-page-1', now() - interval '1 minute');

-- quote_lines uses write_order_lines itself, so the numbers cannot drift.
select is((public.quote_lines('{"lines":[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","quantity":2,
  "extras":[{"menu_item_id":"fa000000-0000-0000-0000-000000000002","quantity":1}]}],"delivery_fee":20}') ->> 'total')::numeric,
  158::numeric, 'quote matches write_order_lines (2 × (59 + 10) + 20)');
select is((public.quote_lines('{"lines":[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","quantity":1}],"delivery_fee":0,"discount_amount":69}') ->> 'total')::numeric,
  0::numeric, 'a coupon never takes the total below the fee');
select is(jsonb_array_length(public.quote_lines('{"lines":[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","quantity":2,
  "extras":[{"menu_item_id":"fa000000-0000-0000-0000-000000000002","quantity":1}]}]}') -> 'lines' -> 0 -> 'extras'), 1, 'quote lists the extras under the dish');
select is((select count(*)::int from public.orders where client_request_id::text like 'quote%' or order_number = 'quote'), 0, 'quote leaves no order behind');
update public.menu_items set is_active = false where id = 'fa000000-0000-0000-0000-000000000002';
select throws_ok($$ select public.quote_lines('{"lines":[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","quantity":1,
  "extras":[{"menu_item_id":"fa000000-0000-0000-0000-000000000002","quantity":1}]}]}') $$, 'P0001', null, 'quote refuses an inactive extra');
update public.menu_items set is_active = true where id = 'fa000000-0000-0000-0000-000000000002';

-- Reads with the anon key.
set local role anon;
select is(public.order_page_menu('x'), null, 'bad token reads nothing');
select is(public.order_page_menu('tok00000000000000000000000000002'), null, 'expired token reads nothing');
select ok(public.order_page_menu('tok00000000000000000000000000001') -> 'items' @> '[{"id":"fa000000-0000-0000-0000-000000000001","tags":["day"]}]', 'anon reads the menu with tags');
select ok(jsonb_array_length(public.order_page_menu('tok00000000000000000000000000001') -> 'places') > 0, 'in-house places come with the menu');
select throws_ok($$ select * from public.order_page_links $$, '42501', null, 'anon cannot read links');
select throws_ok($$ select * from public.bot_orders $$, '42501', null, 'anon cannot read drafts');
select throws_ok($$ select public.quote_lines('{}') $$, '42501', null, 'anon cannot run quotes');
reset role;
set local role authenticated;
select throws_ok($$ select public.stamp_status('psid-page-1') $$, '42501', null, 'signed-in users cannot read stamps of any chat');
reset role;

select public.set_stock('dish', 'fa000000-0000-0000-0000-000000000003', 4);
select is((select (i ->> 'left')::int from jsonb_array_elements(public.order_page_menu('tok00000000000000000000000000001') -> 'items') i
           where i ->> 'id' = 'fa000000-0000-0000-0000-000000000003'), 4, 'menu shows what is left');

select is(public.order_page_sources(array['fa000000-0000-0000-0000-000000000003'::uuid]) -> 'fa000000-0000-0000-0000-000000000003' -> 0 ->> 'kind', 'dish',
  'a counted dish with no shared item counts against itself');

-- State: the newest page draft of the link's chat.
insert into public.bot_orders (id, psid, source, status, created_at) values
  ('da000000-0000-0000-0000-000000000001', 'psid-page-1', 'page', 'placed', now() - interval '1 day'),
  ('da000000-0000-0000-0000-000000000002', 'psid-page-1', 'page', 'collecting', now());
update public.bot_orders set items = '[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","name":"ရှမ်းခေါက်ဆွဲ","quantity":2,"price":59,"note":null,"stock_check":false}]'
where id = 'da000000-0000-0000-0000-000000000002';
select is(public.order_page_state('tok00000000000000000000000000001') ->> 'id', 'da000000-0000-0000-0000-000000000002', 'state finds newest page draft');
select is((public.order_page_state('tok00000000000000000000000000001') -> 'quote' ->> 'total')::numeric, 118::numeric, 'state carries the quote');

-- Notes, phone and a coupon reach the POS order.
update public.bot_orders set fulfilment = 'pickup', fee = 0, pay = 'cod', notes = 'ဇွန်း ခက်ရင်း ထည့်ပေးပါ · less spicy', phone = '0812345678'
where id = 'da000000-0000-0000-0000-000000000002';
select public.bot_place_order('da000000-0000-0000-0000-000000000002');
select is((select o.notes from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'da000000-0000-0000-0000-000000000002'),
  'COD · ဇွန်း ခက်ရင်း ထည့်ပေးပါ · less spicy', 'notes reach the order');
select is((select o.customer_phone from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'da000000-0000-0000-0000-000000000002'),
  '0812345678', 'phone reaches the order');

-- Stamps: 1 per ฿100 of food on placed page orders; 10 make a coupon; a used coupon is a discount.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay) values
  ('da000000-0000-0000-0000-000000000003', 'psid-page-1', 'page', 'collecting',
   '[{"menu_item_id":"fa000000-0000-0000-0000-000000000003","name":"x","quantity":9,"price":120,"note":null,"stock_check":true}]', 'pickup', 0, 'promptpay');
select public.bot_place_order('da000000-0000-0000-0000-000000000003');
select is(public.stamp_status('psid-page-1') - 'value' - 'per', '{"stamps": 11, "card": 1, "coupons": 1, "used": 0}'::jsonb, 'stamps: 1 + 10 (฿118 and ฿1080)');
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, coupon) values
  ('da000000-0000-0000-0000-000000000004', 'psid-page-1', 'page', 'collecting',
   '[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'promptpay', true);
select public.bot_place_order('da000000-0000-0000-0000-000000000004');
select is((select o.discount_amount from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'da000000-0000-0000-0000-000000000004'),
  59.00, 'a coupon is the order discount, capped at the food');
select is((public.stamp_status('psid-page-1') ->> 'coupons')::int, 0, 'the coupon is used up');
update public.orders set pos_order_status = 'cancelled' where id = (select order_id from public.bot_orders where id = 'da000000-0000-0000-0000-000000000004');
select is((public.stamp_status('psid-page-1') ->> 'coupons')::int, 1, 'a cancelled order gives the coupon back');

-- A coupon this chat does not have is dropped, not applied.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, coupon) values
  ('da000000-0000-0000-0000-000000000008', 'psid-no-stamps', 'page', 'collecting',
   '[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'promptpay', true);
select public.bot_place_order('da000000-0000-0000-0000-000000000008');
select is((select o.discount_amount from public.orders o join public.bot_orders d on d.order_id = o.id where d.id = 'da000000-0000-0000-0000-000000000008'),
  0.00, 'no coupon without 10 stamps');

-- The 2-minute job: only page drafts waiting on a check for over 2 minutes.
insert into public.bot_orders (id, psid, source, status, wait_started_at) values
  ('da000000-0000-0000-0000-000000000005', 'psid-page-2', 'page', 'stock_wait', now() - interval '3 minutes'),
  ('da000000-0000-0000-0000-000000000006', 'psid-page-3', 'page', 'fee_wait', now() - interval '1 minute'),
  ('da000000-0000-0000-0000-000000000007', 'psid-page-4', 'chat', 'stock_wait', now() - interval '3 minutes');
select is(array(select l::text from public.order_page_late() l), array['da000000-0000-0000-0000-000000000005'], 'timeout job picks only late page drafts');
select ok(exists (select 1 from cron.job where jobname = 'order-page-timeouts'), 'the job runs every minute');

select * from finish();
rollback;
