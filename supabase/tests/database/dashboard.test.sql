-- The Dashboard's day read (docs/overhaul/2026-12-19-dashboard-design.md).
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

delete from public.app_settings where key = 'telegram';
insert into public.app_settings (key, value) values ('sidebar_permissions', '{"openingDays":[1,2,3,4,5,6]}')
  on conflict (key) do update set value = public.app_settings.value || excluded.value;

-- Saturday 13 Mar 2027: ฿100 cash at 10:15, ฿250 QR at 12:30, and a ฿50 refund of Friday's order.
insert into public.orders (id, order_number, order_type, payment_method, payment_status, pos_order_status, subtotal, total_amount, created_by_name, created_at, paid_at, closed_at) values
  ('7f000000-0000-0000-0000-0000000000d1', 'ORD-DB-1', 'takeaway', 'cash', 'paid', 'completed', 100, 100, 'Su Su', '2027-03-13 10:15+07', '2027-03-13 10:15+07', '2027-03-13 10:20+07'),
  ('7f000000-0000-0000-0000-0000000000d2', 'ORD-DB-2', 'takeaway', 'qr', 'paid', 'completed', 250, 250, 'Su Su', '2027-03-13 12:30+07', '2027-03-13 12:30+07', '2027-03-13 12:35+07'),
  ('7f000000-0000-0000-0000-0000000000d3', 'ORD-DB-3', 'takeaway', 'cash', 'refunded', 'completed', 50, 50, 'Su Su', '2027-03-12 12:00+07', '2027-03-12 12:00+07', '2027-03-13 14:00+07'),
  ('7f000000-0000-0000-0000-0000000000d4', 'ORD-DB-4', 'takeaway', 'cash', 'paid', 'completed', 80, 80, 'Su Su', '2027-03-06 10:00+07', '2027-03-06 10:00+07', '2027-03-06 10:05+07'),
  ('7f000000-0000-0000-0000-0000000000d5', 'ORD-DB-5', 'takeaway', 'cash', 'paid', 'completed', 500, 500, 'Su Su', '2027-02-10 12:00+07', '2027-02-10 12:00+07', '2027-02-10 12:05+07'),
  ('7f000000-0000-0000-0000-0000000000d6', 'ORD-DB-6', 'takeaway', 'cash', 'paid', 'completed', 700, 700, 'Su Su', '2027-02-25 12:00+07', '2027-02-25 12:00+07', '2027-02-25 12:05+07'),
  ('7f000000-0000-0000-0000-0000000000d8', 'ORD-DB-8', 'takeaway', 'qr', 'refunded', 'completed', 128, 128, 'Su Su', '2027-03-13 15:00+07', '2027-03-13 15:00+07', '2027-03-13 15:20+07'),
  ('7f000000-0000-0000-0000-0000000000d9', 'ORD-DB-9', 'takeaway', 'cash', 'refunded', 'cancelled', 60, 60, 'Su Su', '2027-03-11 12:00+07', '2027-03-11 12:00+07', null);
update public.orders set paid_at = created_at where id::text like '7f000000-0000-0000-0000-0000000000d%';
update public.orders set closed_at = '2027-03-13 14:00+07' where id = '7f000000-0000-0000-0000-0000000000d3';
update public.orders set closed_at = '2027-03-13 15:20+07' where id = '7f000000-0000-0000-0000-0000000000d8';
-- Refunded before orders kept a closing time.
update public.orders set closed_at = null where id = '7f000000-0000-0000-0000-0000000000d9';
insert into public.orders (id, order_number, order_type, customer_name, delivery_address, payment_status, created_by_name, created_at) values
  ('7f000000-0000-0000-0000-0000000000d7', 'ORD-DB-7', 'delivery', 'Ko Zaw', 'Soi 7', 'unpaid', 'Su Su', '2027-03-13 18:50+07');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_active, archived_at) values
  ('f0000000-0000-0000-0000-0000000000d1', 'ပြီးသွား', 'Gone', 50, 'Rice', false, null),
  ('f0000000-0000-0000-0000-0000000000d2', 'သိမ်းပြီး', 'Archived', 50, 'Rice', false, now());

insert into public.daily_expenses (category, amount, date, description) values ('x', 40, '2027-03-13', 'ice');

select pg_temp.as_app('{"role":"staff"}');
select throws_ok($$select public.dashboard_day('2027-03-13', '2027-03-13 19:40+07')$$, '42501', null, 'staff cannot read the Dashboard');

select pg_temp.as_app('{"role":"admin"}');
create temp table d as select public.dashboard_day('2027-03-13', '2027-03-13 19:40+07') as j;
select is((select (j ->> 'sales')::numeric from d), 300::numeric, 'sales are paid orders less the day''s refunds; a same-day refund nets to 0');
select is((public.dashboard_day('2027-03-12', '2027-03-13 19:40+07') ->> 'sales')::numeric, 50::numeric, 'Friday keeps the order refunded on Saturday');
select is((select (j -> 'days' -> 12 ->> 'sales')::numeric from d), 50::numeric, 'and so does its column');
select is((select (j ->> 'cash')::numeric from d), 50::numeric, 'cash, less the cash refund of Friday''s order');
select is((select (j ->> 'qr')::numeric from d), 250::numeric, 'QR');
select is((select (j ->> 'cash')::numeric + (j ->> 'qr')::numeric from d), 300::numeric, 'cash and QR add up to sales');
select is((public.dashboard_day('2027-03-12', '2027-03-13 19:40+07') ->> 'cash')::numeric, 50::numeric, 'Friday''s cash keeps the order refunded on Saturday');
select is((public.dashboard_day('2027-03-11', '2027-03-13 19:40+07') ->> 'sales')::numeric, 0::numeric, 'a refund with no closing time comes off the day it was paid');
select is((public.dashboard_day('2027-03-11', '2027-03-13 19:40+07') ->> 'cash')::numeric, 0::numeric, 'and off that day''s cash');
select is((select (j ->> 'orders')::int from d), 2, 'two paid orders');
select is((select jsonb_array_length(j -> 'hours') from d), 12, 'hours 9 to 20');
select is((select (j -> 'hours' -> 1 ->> 'today')::numeric from d), 100::numeric, '10:00 has the cash order');
select is((select (j -> 'hours' -> 3 ->> 'today')::numeric from d), 250::numeric, '12:00 has the QR order');
select is((select (public.dashboard_day('2027-03-13', '2027-03-13 11:00+07') ->> 'by_now_last_week')::numeric), 80::numeric, 'last Saturday by 11:00');
select is((select (public.dashboard_day('2027-03-13', '2027-03-13 09:30+07') ->> 'by_now_last_week')::numeric), 0::numeric, 'last Saturday by 9:30');
select is((select jsonb_array_length(j -> 'days') from d), 14, 'two weeks of days');
select is((select j -> 'days' -> 0 ->> 'sales' from d), null, 'Sunday 28 Feb is closed');
select is((public.dashboard_day('2026-12-19', '2026-12-19 12:00+07') -> 'month' ->> 'open_in_month')::int, 27, 'December 2026 has 27 open days');
select is((public.dashboard_day('2026-12-19', '2026-12-19 12:00+07') -> 'month' ->> 'open_so_far')::int, 17, '17 of them by the 19th');
select is((select j -> 'late' -> 0 ->> 'minutes' from d), '50', 'a delivery 50 minutes old is late');
select is((public.dashboard_day('2027-03-12', '2027-03-13 19:40+07') -> 'late'), '[]'::jsonb, 'no late list for a past day');
select ok((select j -> 'sold_out' ? 'ပြီးသွား' from d), 'a dish switched off is sold out');
select ok((select not (j -> 'sold_out' ? 'သိမ်းပြီး') from d), 'an archived dish is not');
select is((select (j -> 'month' ->> 'prev_sales')::numeric from d), 500::numeric, 'February up to the 13th');

select is((select (j ->> 'expenses')::numeric from d), 40::numeric, 'the day''s own daily expenses');

-- Discounts and coupons. Tue 11 May 2027; the coupons are on Order App requests placed through bot_orders.
reset role;
insert into public.app_settings (key, value) values ('order_page', '{"coupon_value":69}')
  on conflict (key) do update set value = public.app_settings.value || excluded.value;
insert into public.customers (id, name) values ('7c000000-0000-0000-0000-000000000001', 'Discount test');
insert into public.customer_coupons (id, customer_id, amount, given_by) values
  ('7e000000-0000-0000-0000-000000000001', '7c000000-0000-0000-0000-000000000001', 100, 'boss');
create function pg_temp.disc(n int, p_paid text, p_sub numeric, p_disc numeric, p_status text default 'paid') returns uuid language sql as $$
  insert into public.orders (id, order_number, order_type, payment_method, payment_status, pos_order_status, subtotal, discount_amount, total_amount, created_by_name, created_at)
  values (('7d000000-0000-0000-0000-00000000000' || n)::uuid, 'ORD-DC-' || n, 'takeaway', 'cash', p_status::public.payment_status, 'completed', p_sub, p_disc, p_sub - p_disc, 'Su Su', p_paid::timestamptz);
  update public.orders set paid_at = p_paid::timestamptz where id = ('7d000000-0000-0000-0000-00000000000' || n)::uuid returning id;
$$;
create function pg_temp.ask(n int, p_stamp boolean, p_gift uuid) returns void language sql as $$
  insert into public.bot_orders (psid, source, status, items, fulfilment, coupon, given_coupon) values ('p-dc-' || n, 'page', 'pay_wait', '[]', 'pickup', p_stamp, p_gift);
  update public.bot_orders set status = 'placed', order_id = ('7d000000-0000-0000-0000-00000000000' || n)::uuid where psid = 'p-dc-' || n;
$$;
select pg_temp.disc(1, '2027-05-11 10:00+07', 200, 30);              -- a plain discount
select pg_temp.disc(2, '2027-05-11 11:00+07', 300, 79);              -- a stamp coupon (69) and 10 more
select pg_temp.disc(3, '2027-05-11 12:00+07', 80, 80);               -- a 100 coupon on 80 of food
select pg_temp.disc(4, '2027-05-11 13:00+07', 200, 50, 'refunded');  -- refunded: not counted
select pg_temp.disc(5, '2027-05-04 13:00+07', 100, 20);              -- earlier this month
select pg_temp.disc(6, '2027-04-30 13:00+07', 100, 25);              -- last month
select pg_temp.disc(7, '2027-05-11 14:00+07', 100, 0);               -- no discount
select pg_temp.ask(2, true, null);
select pg_temp.ask(3, false, '7e000000-0000-0000-0000-000000000001');
select is((select coupon_value from public.bot_orders where psid = 'p-dc-3'), 80::numeric, 'a coupon is worth no more than the food');
update public.app_settings set value = value || '{"coupon_value":99}' where key = 'order_page';

select pg_temp.as_app('{"role":"staff"}');
select throws_ok($$select public.dashboard_discounts('2027-05-11')$$, '42501', null, 'staff cannot read the discounts');
select pg_temp.as_app('{"role":"admin"}');
create temp table dc as select public.dashboard_discounts('2027-05-11') as j;
select is((select j -> 'day' from dc), '{"discounts": 2, "discount_total": 40, "stamps": 1, "stamp_total": 69, "gifts": 1, "gift_total": 80}'::jsonb,
  'the day: discounts apart from coupons, at the value used; refunds left out');
select is((select j -> 'month' from dc), '{"discounts": 3, "discount_total": 60, "stamps": 1, "stamp_total": 69, "gifts": 1, "gift_total": 80}'::jsonb,
  'the month so far, and not the month before');
select is((public.dashboard_discounts('2027-06-01') -> 'day'), '{"discounts": 0, "discount_total": 0, "stamps": 0, "stamp_total": 0, "gifts": 0, "gift_total": 0}'::jsonb,
  'a day with none shows zeros');

-- Orders 2 then 1 combined into 7: the coupon follows the money through both.
update public.orders set subtotal = 0, discount_amount = 0, total_amount = 0, pos_order_status = 'cancelled', combined_into = '7d000000-0000-0000-0000-000000000001' where id = '7d000000-0000-0000-0000-000000000002';
update public.orders set subtotal = 0, discount_amount = 0, total_amount = 0, pos_order_status = 'cancelled', combined_into = '7d000000-0000-0000-0000-000000000007' where id = '7d000000-0000-0000-0000-000000000001';
update public.orders set subtotal = 600, discount_amount = 109, total_amount = 491 where id = '7d000000-0000-0000-0000-000000000007';
select is((public.dashboard_discounts('2027-05-11') -> 'day'), '{"discounts": 1, "discount_total": 40, "stamps": 1, "stamp_total": 69, "gifts": 1, "gift_total": 80}'::jsonb,
  'combined orders keep their coupon');
update public.orders set discount_amount = 0, total_amount = 600 where id = '7d000000-0000-0000-0000-000000000007';
select is((public.dashboard_discounts('2027-05-11') -> 'day'), '{"discounts": 0, "discount_total": 0, "stamps": 0, "stamp_total": 0, "gifts": 1, "gift_total": 80}'::jsonb,
  'a coupon taken off the order later no longer counts');
select ok(not has_function_privilege('anon', 'public.dashboard_discounts(date)', 'execute'), 'customers cannot read the discounts');

select * from finish();
rollback;
