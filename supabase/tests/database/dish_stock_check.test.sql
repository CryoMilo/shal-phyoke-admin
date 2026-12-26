-- Stock check on ordinary dishes (2026-12-26): a dish counts itself unless one of its shared items is counted.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000003', 'stock@shop.test');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{"role":"admin"}}', true);
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('fa000000-0000-0000-0000-000000000001', 'မုန့်ဟင်းခါး', 'Mohinga small', 59, 'Noodles', true),
  ('fa000000-0000-0000-0000-000000000002', 'ရှမ်းခေါက်ဆွဲ', 'Shan noodles', 65, 'Noodles', false);
insert into public.shared_items (id, name_burmese, counted) values
  ('5c000000-0000-0000-0000-000000000001', 'မုန့်ဖတ်', false), ('5c000000-0000-0000-0000-000000000002', 'ကြက်ဥ', false);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id) values
  ('fa000000-0000-0000-0000-000000000001', '5c000000-0000-0000-0000-000000000001'),
  ('fa000000-0000-0000-0000-000000000001', '5c000000-0000-0000-0000-000000000002'),
  ('fa000000-0000-0000-0000-000000000002', '5c000000-0000-0000-0000-000000000001');
create function pg_temp.src(n int) returns text language sql as $$
  select string_agg(kind || right(source_id::text, 1), ',' order by kind, source_id) from public.stock_sources(('fa000000-0000-0000-0000-00000000000' || n)::uuid) $$;

select is(pg_temp.src(1), 'dish1', 'only uncounted shared items: the dish counts itself');
select is(pg_temp.src(2), null, 'stock check off: nothing is counted');
select public.set_stock('dish', 'fa000000-0000-0000-0000-000000000001', 3);
select public.create_order(jsonb_build_object('order_type', 'takeaway', 'client_request_id', gen_random_uuid(), 'customer', jsonb_build_object('name', 'Stock Test'),
  'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'fa000000-0000-0000-0000-000000000001', 'quantity', 2))));
select is((select "left" from public.stock_left(null) where source_id = 'fa000000-0000-0000-0000-000000000001'), 1, 'a sale takes it down');
update public.shared_items set counted = true where id = '5c000000-0000-0000-0000-000000000001';
select is(pg_temp.src(1), 'shared1', 'one shared item counted: that one is asked, not the dish');
update public.shared_items set counted = false where id = '5c000000-0000-0000-0000-000000000001';

update public.menu_items set price = 60 where id = 'fa000000-0000-0000-0000-000000000001';
select is((select stock_count from public.menu_items where id = 'fa000000-0000-0000-0000-000000000001'), 3, 'another edit keeps the count');
update public.menu_items set requires_stock_check = false where id = 'fa000000-0000-0000-0000-000000000001';
select is((select stock_count from public.menu_items where id = 'fa000000-0000-0000-0000-000000000001'), null, 'switched off: the count goes');
select is_empty($$ select 1 from public.stock_left(null) where source_id = 'fa000000-0000-0000-0000-000000000001' $$, 'and nothing limits its sales');
update public.menu_items set requires_stock_check = true where id = 'fa000000-0000-0000-0000-000000000001';
select is((select stock_set_at from public.menu_items where id = 'fa000000-0000-0000-0000-000000000001'), null, 'on again: not counted yet');
select * from finish();
rollback;
