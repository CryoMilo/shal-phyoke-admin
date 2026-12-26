-- Coupons take a fixed amount or a percent off the food, never the delivery fee (Damian, 2026-12-26).
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fc000000-0000-0000-0000-000000000001', 'ဆီထမင်း', 'Plate', 155, 'Rice', false, '{day}');
insert into public.customers (id, name, messenger_psid) values ('cc000000-0000-0000-0000-000000000001', 'Ma Test', 'pc-a');
insert into public.order_page_links (token, psid, expires_at) values ('tokpct00000000000000000000000001', 'pc-a', now() + interval '12 hours');
update public.app_settings set value = value || '{"stamp_per":100,"coupon_stamps":10,"coupon_value":69}' where key = 'order_page';

create function pg_temp.draft(p_id uuid, p_gift uuid, p_stamp boolean, p_qty int, p_discount numeric default 0) returns void language sql as $$
  insert into public.bot_orders (id, psid, source, status, items, fulfilment, address, fee, pay, messenger_name, given_coupon, coupon, discount) values
    (p_id, 'pc-a', 'page', 'collecting',
     jsonb_build_array(jsonb_build_object('menu_item_id', 'fc000000-0000-0000-0000-000000000001', 'name', 'x', 'quantity', p_qty, 'price', 155, 'note', null, 'stock_check', false)),
     'delivery', 'Rich Park', 40, 'cod', 'Ma Test', p_gift, p_stamp, p_discount);
$$;

select is(public.coupon_off(10, true, 155), 16::numeric, '10% of 155 rounds to 16');
select is(public.coupon_off(100, true, 155), 155::numeric, '100% is all the food');
select is(public.coupon_off(100, false, 60), 60::numeric, 'a fixed coupon never takes more than the food');

select is(public.coupon_off(null, null, 155), 0::numeric, 'no coupon takes nothing off');

select pg_temp.as_app('{"role":"admin","username":"damian"}');
set local role authenticated;
select throws_ok($$ select public.give_coupon('cc000000-0000-0000-0000-000000000001', 101, null, null, true) $$, '22023', null, 'no more than 100%');
create temp table g as select public.give_coupon('cc000000-0000-0000-0000-000000000001', 10, 'Happy birthday', null, true) as id;
create temp table f as select public.give_coupon(p_customer => 'cc000000-0000-0000-0000-000000000001', p_amount => 100, p_note => null, p_expires => null) as id;
reset role;
select is((select percent from public.customer_coupons where id = (select id from g)), true, 'an admin gives a percent coupon');
select is((select percent from public.customer_coupons where id = (select id from f)), false, 'a call without the type still gives a fixed coupon');
select is((select x -> 'percent' from jsonb_array_elements(public.order_page_state('tokpct00000000000000000000000001') -> 'given') x where x ->> 'id' = (select id::text from g)),
  'true'::jsonb, 'the Order App is told the type');

-- 2 plates = 310 food, 10% = 31 off, the ฿40 delivery untouched.
select pg_temp.draft('dc000000-0000-0000-0000-000000000001', (select id from g), false, 2);
select is((select jsonb_build_array(q -> 'discount', q -> 'total', q -> 'discount_percent') from public.draft_quote('dc000000-0000-0000-0000-000000000001') q),
  '[31, 319.00, 10]'::jsonb, 'the quote takes 10% off the food only');
select public.bot_place_order('dc000000-0000-0000-0000-000000000001');
select ok((select o.discount_amount = 31 and o.delivery_fee = 40 and o.total_amount = 319 and o.notes like '%Coupon 10\%%' from public.bot_orders d join public.orders o on o.id = d.order_id
           where d.id = 'dc000000-0000-0000-0000-000000000001'), 'and so does the order, with the percent in its note');
select is((select coupon_value from public.bot_orders where id = 'dc000000-0000-0000-0000-000000000001'), 31::numeric, 'the dashboard counts the baht taken off');
select is((select jsonb_build_array(q -> 'discount', q -> 'total') from public.draft_quote('dc000000-0000-0000-0000-000000000001') q),
  '[31, 319.00]'::jsonb, 'the placed screen still shows the discount after the coupon is used');
select is((select public.get_order_status(l.token) ->> 'discount_percent' from public.order_links l join public.bot_orders d on d.order_id = l.order_id
           where d.id = 'dc000000-0000-0000-0000-000000000001'), '10', 'the status page can name the percent');

-- With an admin discount on top the sum is not 10% any more, so no percent is named.
insert into public.customer_coupons (id, customer_id, amount, percent, given_by) values ('ec000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000001', 10, true, 'damian');
select pg_temp.draft('dc000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-000000000001', false, 2, 20);
select is((select jsonb_build_array(q -> 'discount', q -> 'discount_percent') from public.draft_quote('dc000000-0000-0000-0000-000000000002') q),
  '[51, null]'::jsonb, 'coupon plus admin discount');
delete from public.bot_orders where id = 'dc000000-0000-0000-0000-000000000002';

-- A fixed coupon on a small order: all the food, never the delivery.
select pg_temp.draft('dc000000-0000-0000-0000-000000000003', (select id from f), false, 1);
update public.customer_coupons set amount = 200 where id = (select id from f);
select is((select jsonb_build_array(q -> 'discount', q -> 'total') from public.draft_quote('dc000000-0000-0000-0000-000000000003') q),
  '[155.00, 40.00]'::jsonb, 'a fixed coupon leaves the delivery fee');
delete from public.bot_orders where id = 'dc000000-0000-0000-0000-000000000003';

-- The stamp card's coupon as a percent.
update public.app_settings set value = value || '{"coupon_value":20,"coupon_percent":true,"coupon_stamps":3}' where key = 'order_page';
select is(public.stamp_status('pc-a') -> 'percent', 'true'::jsonb, 'the stamp card is told the type');
select pg_temp.draft('dc000000-0000-0000-0000-000000000004', null, true, 2);
select is((public.draft_quote('dc000000-0000-0000-0000-000000000004') ->> 'discount')::numeric, 62::numeric, '20% stamp coupon on the quote');
select public.bot_place_order('dc000000-0000-0000-0000-000000000004');
select is((select o.discount_amount from public.bot_orders d join public.orders o on o.id = d.order_id where d.id = 'dc000000-0000-0000-0000-000000000004'), 62::numeric, 'and on the order');
update public.app_settings set value = value || '{"coupon_value":50}' where key = 'order_page';
select is((public.draft_quote('dc000000-0000-0000-0000-000000000004') ->> 'discount')::numeric, 62::numeric, 'a later change of the setting leaves a placed order alone');

select * from finish();
rollback;
