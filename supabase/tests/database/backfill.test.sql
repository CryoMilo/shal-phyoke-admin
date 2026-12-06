-- Phase 3 stage 2: orders written the old way (JSON) get lines; history reconciles.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f3000000-0000-0000-0000-000000000001', 'Fish-mm', 'Fish', 40, 'Rice'),
  ('f3000000-0000-0000-0000-000000000002', 'Tea-mm', 'Tea', 20, 'Drink');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f3000000-0000-0000-0000-000000000003', 'Set-mm', 'Set', 80, 'Rice', true);

-- What Orders.jsx writes today: one item with an extra (price 9) and a note.
insert into public.orders (id, order_number, order_items, item_notes, item_extra_prices, subtotal, discount_amount, total_amount)
values ('a3000000-0000-0000-0000-000000000001', 'x',
  '[{"id":"f3000000-0000-0000-0000-000000000001","cart_id":"c1","price":40,"quantity":2,"extra_price":9,"final_price":49,"name_burmese":"Fish-mm","name_english":"Fish","category":"Rice"},
    {"id":"f3000000-0000-0000-0000-000000000002","cart_id":"c2","price":20,"quantity":1,"extra_price":0,"final_price":20,"name_burmese":"Tea-mm","name_english":"Tea","category":"Drink"}]',
  '{"c1":"ကြက်ဥကြော်"}', '{"c1":9}', 118, 10, 108);

select results_eq(
  $$select l.kind, l.menu_item_id::text, l.unit_price, l.quantity, l.line_total, l.note
    from public.order_lines l where l.order_id = 'a3000000-0000-0000-0000-000000000001'
    order by coalesce((select position from public.order_lines p where p.id = l.parent_line_id), l.position), l.parent_line_id nulls first$$,
  $$values ('item'::text, 'f3000000-0000-0000-0000-000000000001', 40.00, 2, 80.00, 'ကြက်ဥကြော်'::text),
           ('extra', '00000000-0000-0000-0000-0000000e0001', 9.00, 1, 18.00, null),
           ('item', 'f3000000-0000-0000-0000-000000000002', 20.00, 1, 20.00, null)$$,
  'old-page order: item, unrecorded extra, item');
select is((select sum(line_total) from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000001'),
  118.00, 'lines add up to the stored subtotal');
select is((select sum(discount_share) from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000001'),
  10.00, 'discount shares add up to the discount');

-- Old combo line: one item, members not expanded.
insert into public.orders (id, order_number, order_items, subtotal, total_amount)
values ('a3000000-0000-0000-0000-000000000002', 'x',
  '[{"id":"f3000000-0000-0000-0000-000000000003","cart_id":"c1","price":80,"quantity":1,"is_combo":true,"name_burmese":"Set-mm"}]', 80, 80);
select results_eq($$select kind from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000002'$$,
  $$values ('item'::text)$$, 'old combo: one item line, no members');

-- Backfill: a deleted menu item in history gets an archived placeholder with its id.
alter table public.orders disable trigger orders_sync_legacy_lines;
insert into public.orders (id, order_number, order_items, subtotal, total_amount)
values ('a3000000-0000-0000-0000-000000000003', 'x',
  '[{"id":"f3000000-0000-0000-0000-0000000000dd","cart_id":"c1","price":35,"quantity":1,"name_burmese":"Gone-mm","name_english":"Gone","category":"Snack"}]', 35, 35);
alter table public.orders enable trigger orders_sync_legacy_lines;
select public.order_lines_from_legacy('a3000000-0000-0000-0000-000000000003', true);
select results_eq(
  $$select name_english, category::text, is_active, archived_at is not null from public.menu_items where id = 'f3000000-0000-0000-0000-0000000000dd'$$,
  $$values ('Gone'::text, 'Snack'::text, false, true)$$, 'deleted item: archived placeholder');

-- An old page edits the order: lines are replaced.
update public.orders set order_items =
  '[{"id":"f3000000-0000-0000-0000-000000000002","cart_id":"c9","price":20,"quantity":3,"name_burmese":"Tea-mm"}]', subtotal = 60, total_amount = 60
where id = 'a3000000-0000-0000-0000-000000000001';
select results_eq($$select kind, quantity, line_total from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000001'$$,
  $$values ('item'::text, 3, 60.00)$$, 'old-page edit replaces the lines');

-- A status-only update doesn't touch lines.
update public.order_lines set note = 'kept' where order_id = 'a3000000-0000-0000-0000-000000000001';
update public.orders set pos_order_status = 'completed', payment_status = 'paid', payment_method = 'cash'
where id = 'a3000000-0000-0000-0000-000000000001';
select is((select note from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000001'), 'kept',
  'status update leaves lines alone');

-- An order made by create_order (order_items '[]') is untouched by the trigger.
insert into public.orders (id, order_number) values ('a3000000-0000-0000-0000-000000000004', 'x');
insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
values ('a3000000-0000-0000-0000-000000000004', 'item', 1, 'f3000000-0000-0000-0000-000000000002', 1, 20, 20, 'Tea-mm');
update public.orders set notes = 'hello', item_notes = '{}' where id = 'a3000000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000004'), 1,
  'new-path order keeps its lines');

select is((select count(*)::int from public.menu_items where id = '00000000-0000-0000-0000-0000000e0001' and archived_at is not null), 1,
  'unrecorded-extra placeholder exists and is archived');

-- Customer favourites come from the lines.
insert into public.customers (id, name, phone) values ('c3000000-0000-0000-0000-000000000001', 'Fav', '0812345678');
insert into public.orders (id, order_number, customer_id, payment_status, payment_method) values
  ('a3000000-0000-0000-0000-000000000005', 'x', 'c3000000-0000-0000-0000-000000000001', 'paid', 'cash');
insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
values ('a3000000-0000-0000-0000-000000000005', 'item', 1, 'f3000000-0000-0000-0000-000000000001', 2, 40, 80, 'Fish-mm');
update public.orders set pos_order_status = 'completed' where id = 'a3000000-0000-0000-0000-000000000005';
select is((select favorite_items -> 0 ->> 'name' from public.customers where id = 'c3000000-0000-0000-0000-000000000001'),
  'Fish-mm', 'favourites read order_lines');
select is((select (favorite_items -> 0 ->> 'count')::int from public.customers where id = 'c3000000-0000-0000-0000-000000000001'),
  2, 'favourite count is the quantity');

-- An old page signed in as a POS device writes and edits the JSON itself (not as postgres).
insert into auth.users (id, email) values ('b3000000-0000-0000-0000-000000000001', 'tab3@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b3000000-0000-0000-0000-000000000001', 'tab3', 'device', '{pos}');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b3000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
select lives_ok($$insert into public.orders (id, order_number, order_items, subtotal, total_amount)
  values ('a3000000-0000-0000-0000-000000000006', 'x',
    '[{"id":"f3000000-0000-0000-0000-000000000002","cart_id":"c1","price":20,"quantity":1,"extra_price":0}]', 20, 20)$$,
  'a device can place an old-page order');
select lives_ok($$update public.orders set order_items =
    '[{"id":"f3000000-0000-0000-0000-000000000002","cart_id":"c1","price":20,"quantity":3,"extra_price":0}]',
    subtotal = 60, total_amount = 60
  where id = 'a3000000-0000-0000-0000-000000000006'$$,
  'a device can edit an old-page order');
select throws_ok($$insert into public.orders (id, order_number, order_items, subtotal, total_amount)
  values ('a3000000-0000-0000-0000-000000000007', 'x',
    '[{"id":"f3000000-0000-0000-0000-0000000000ff","cart_id":"c1","price":1,"quantity":1,"name_burmese":"Made up"}]', 1, 1)$$,
  'P0001', null, 'an old page can''t sell an item that doesn''t exist');
reset role;
select is((select count(*)::int from public.menu_items where id = 'f3000000-0000-0000-0000-0000000000ff'), 0,
  'a device can''t create menu items through order JSON');
select is((select sum(quantity)::int from public.order_lines where order_id = 'a3000000-0000-0000-0000-000000000006'), 3,
  'the edit rewrote the lines');

select has_trigger('public', 'orders', 'orders_sync_legacy_lines', 'sync trigger exists');
select ok(not has_function_privilege('authenticated', 'public.order_lines_from_legacy(uuid, boolean)', 'execute'),
  'legacy conversion is not callable over the API');

select * from finish();
rollback;
