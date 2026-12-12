-- Phase 3 stage 3: orders are written only through the order functions; the legacy JSON,
-- columns, table and enum values are gone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values ('b5000000-0000-0000-0000-000000000001', 'tab5@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b5000000-0000-0000-0000-000000000001', 'tab5', 'device', '{pos}');
insert into public.orders (id, order_number) values ('a5000000-0000-0000-0000-000000000001', 'x');

-- Access: a POS device reads orders but can't write them directly.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b5000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
select throws_ok($$insert into public.orders (order_number) values ('y')$$, '42501', null, 'pos device: no direct insert');
-- An update the policy doesn't allow touches no rows; check the row is unchanged below.
update public.orders set total_amount = 0, notes = 'tampered' where id = 'a5000000-0000-0000-0000-000000000001';
select isnt((select count(*) from public.orders)::int, 0, 'pos device: still reads orders');
reset role;
select is((select notes from public.orders where id = 'a5000000-0000-0000-0000-000000000001'), null,
  'pos device: direct update changes nothing');
select ok(not exists (select 1 from pg_policies where tablename = 'orders' and cmd in ('INSERT', 'UPDATE')),
  'no insert or update policy on orders');

-- Dropped.
select hasnt_column('public', 'orders', c, 'orders.' || c || ' dropped')
from unnest(array['order_items', 'item_notes', 'item_extra_prices', 'selected_extras', 'session_token']) c;
select hasnt_column('public', 'menu_items', c, 'menu_items.' || c || ' dropped')
from unnest(array['combo_members', 'combo_slots', 'combo_type', 'combo_note_summary']) c;
select hasnt_table('public', 'monthly_sales', 'monthly_sales dropped');
select hasnt_trigger('public', 'orders', 'orders_sync_legacy_lines', 'legacy sync trigger dropped');
select hasnt_trigger('public', 'orders', 'orders_normalize_status', 'status normaliser dropped');
select hasnt_function('public', 'order_lines_from_legacy', 'legacy conversion dropped');
select hasnt_function('public', 'orders_normalize_status', 'normaliser function dropped');
select hasnt_type('public', 'serve_type', 'serve_type dropped');

-- Types.
select col_type_is('public', 'orders', 'pos_order_status', 'order_status', 'pos_order_status is order_status');
select enum_has_labels('public', 'order_status', array['pending', 'ready', 'out_for_delivery', 'completed', 'cancelled'],
  'order_status has exactly the five statuses (ready: 20261208100000)');
select enum_has_labels('public', 'menu_category', array['Salad', 'Rice', 'Noodles', 'Drink', 'Extra', 'Snack'],
  'menu_category has no Discontinued, Other or Combo');

-- CHECKs on new rows.
select throws_ok($$insert into public.orders (order_number, subtotal, discount_amount, delivery_fee, total_amount)
  values ('z', 100, 0, 0, 90)$$, '23514', null, 'total must be subtotal - discount + delivery fee');
select set_config('request.jwt.claims', '', true); -- no signed-in user: the admin-only discount check stays out of the way
select throws_ok($$insert into public.orders (order_number, subtotal, discount_amount, delivery_fee, total_amount)
  values ('z', 100, 120, 0, -20)$$, '23514', null, 'discount can''t exceed the subtotal');

-- Publication: order changes go out on the shop:orders broadcast only.
select ok(not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'orders'),
  'orders not in supabase_realtime');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'print_jobs'),
  'print_jobs still published');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'delivery_pager_jobs'),
  'delivery_pager_jobs still published');

select * from finish();
rollback;
