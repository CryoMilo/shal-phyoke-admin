-- Phase 3 stage 2: sales_lines and sales_by_item read completed orders' lines (design 5.6).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f6000000-0000-0000-0000-00000000000a', 'A-mm', 'A', 50, 'Rice'),
  ('f6000000-0000-0000-0000-00000000000b', 'B-mm', 'B', 40, 'Noodles'),
  ('f6000000-0000-0000-0000-00000000000e', 'E-mm', 'E', 15, 'Extra');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f6000000-0000-0000-0000-00000000000c', 'C-mm', 'C', 80, 'Rice', true);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('f6000000-0000-0000-0000-00000000000b', 'f6000000-0000-0000-0000-00000000000e', 10);
with s as (insert into public.combo_steps (combo_id, label, position) values ('f6000000-0000-0000-0000-00000000000c', 'step 1', 1) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position) select id, 'f6000000-0000-0000-0000-00000000000a', true, 1 from s;
insert into auth.users (id, email) values ('b6000000-0000-0000-0000-000000000001', 'tab6@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b6000000-0000-0000-0000-000000000001', 'tab6', 'device', '{pos}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b6000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
-- 1: B ×2 with extra E, A ×1, discount 15 (completed). 2: combo C (completed). 3: A (cancelled).
create temp table ids as select
  (public.create_order('{"client_request_id":"c6000000-0000-0000-0000-000000000001","order_type":"dine_in","table_number":1,
    "discount_amount":15,"payment_method":"cash","lines":[
    {"menu_item_id":"f6000000-0000-0000-0000-00000000000b","quantity":2,"extras":[{"menu_item_id":"f6000000-0000-0000-0000-00000000000e","quantity":1}]},
    {"menu_item_id":"f6000000-0000-0000-0000-00000000000a","quantity":1}]}'::jsonb)).id as o1,
  (public.create_order('{"client_request_id":"c6000000-0000-0000-0000-000000000002","order_type":"takeaway",
    "payment_method":"qr","lines":[{"menu_item_id":"f6000000-0000-0000-0000-00000000000c","quantity":1}]}'::jsonb)).id as o2,
  (public.create_order('{"client_request_id":"c6000000-0000-0000-0000-000000000003","order_type":"dine_in","table_number":2,
    "lines":[{"menu_item_id":"f6000000-0000-0000-0000-00000000000a","quantity":1}]}'::jsonb)).id as o3;
select public.complete_order((select o1 from ids)), public.complete_order((select o2 from ids)),
       public.cancel_order((select o3 from ids));
reset role;
-- Both completed orders on one Bangkok day: 17:30 UTC on the 7th is 00:30 on the 8th.
update public.orders set created_at = '2026-12-07 17:30+00' where id in ((select o1 from ids), (select o2 from ids));

select is((select count(*)::int from public.sales_lines where order_id = (select o3 from ids)), 0, 'cancelled order is not sold');
select is((select quantity_sold from public.sales_lines where order_id = (select o1 from ids) and kind = 'extra'), 2,
  'extra quantity sold = parent qty × its qty');
select results_eq($$select gross from public.sales_lines where kind = 'combo_member'$$, $$values (0.00)$$, 'combo member sold at 0');
select is((select sum(net) from public.sales_lines where order_id in ((select o1 from ids), (select o2 from ids))),
  (select sum(total_amount - delivery_fee) from public.orders where id in ((select o1 from ids), (select o2 from ids))),
  'net adds up to the orders'' totals without fees');
select is((select distinct day from public.sales_lines where order_id = (select o1 from ids)), '2026-12-08'::date,
  'day is the Bangkok date');

set local role authenticated;
select results_eq(
  $$select name_english, kind, quantity_sold, gross from public.sales_by_item('2026-12-08', '2026-12-08') order by name_english, kind$$,
  $$values ('A'::text, 'combo_member'::text, 1::bigint, 0.00), ('A', 'item', 1, 50.00), ('B', 'item', 2, 80.00),
           ('C', 'item', 1, 80.00), ('E', 'extra', 2, 20.00)$$,
  'sales_by_item: one row per item and kind');
select is((select count(*)::int from public.sales_by_item('2026-12-07', '2026-12-07')), 0, 'other days are empty');
reset role;

select * from finish();
rollback;
