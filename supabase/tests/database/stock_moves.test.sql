-- The stock ledger (design 2026-12-25): every write of an order's lines adds the difference, so an edited order counts right.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000003', 'stock@shop.test');

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('f8000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်ကြော်', 'Drumstick', 30, 'Snack', true),
  ('f8000000-0000-0000-0000-000000000002', 'ကြက်ပေါင် topping', 'Drumstick topping', 10, 'Extra', false),
  ('f8000000-0000-0000-0000-000000000003', 'မုန့်ဟင်းခါး', 'Mohinga', 59, 'Noodles', false);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('f8000000-0000-0000-0000-000000000003', 'f8000000-0000-0000-0000-000000000002', 10);
insert into public.shared_items (id, name_burmese, counted) values ('58000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်', true);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id) values
  ('f8000000-0000-0000-0000-000000000001', '58000000-0000-0000-0000-000000000001'),
  ('f8000000-0000-0000-0000-000000000002', '58000000-0000-0000-0000-000000000001');

create function pg_temp.lines(n int, extra int default 0) returns jsonb language sql as $$
  select jsonb_build_object('customer', jsonb_build_object('name', 'Stock Test'), 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000001', 'quantity', n)) ||
    case when extra > 0 then jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000003', 'quantity', extra,
      'extras', jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000002', 'quantity', 1)))) else '[]' end);
$$;
create function pg_temp.make(n int, extra int default 0) returns uuid language sql as $$
  select (public.create_order(pg_temp.lines(n, extra) || jsonb_build_object('order_type', 'takeaway', 'client_request_id', gen_random_uuid()))).id;
$$;
create function pg_temp.left_now() returns int language sql as $$
  select "left" from public.stock_left(null) where source_id = '58000000-0000-0000-0000-000000000001';
$$;
create temp table t (k text primary key, id uuid);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{"role":"admin"}}', true);

insert into t select 'old', pg_temp.make(2);
-- One transaction has one now(): this order was made an hour before the count.
update public.stock_moves set at = now() - interval '1 hour';
select public.set_stock('shared', '58000000-0000-0000-0000-000000000001', 10);
select is(pg_temp.left_now(), 10, 'an order before the count does not come off');
select public.update_order_lines(id, pg_temp.lines(2)) from t where k = 'old';
select is(pg_temp.left_now(), 10, 'an edit that changes nothing changes nothing');
select public.update_order_lines(id, pg_temp.lines(5)) from t where k = 'old';
select is(pg_temp.left_now(), 7, 'an edited older order takes only the difference');

insert into t select 'extra', pg_temp.make(1, 2);
select is(pg_temp.left_now(), 4, 'extras count per parent (1 dish + 2 toppings)');
insert into t select 'target', pg_temp.make(1);
select is(pg_temp.left_now(), 3, 'another order takes 1');
select public.combine_orders((select id from t where k = 'extra'), (select id from t where k = 'target'));
select is(pg_temp.left_now(), 3, 'combining keeps it deducted once');
select public.update_order_lines(id, pg_temp.lines(1)) from t where k = 'target';
select is(pg_temp.left_now(), 6, 'editing the combined order gives back what was taken out');
select public.update_order_lines(id, pg_temp.lines(2)) from t where k = 'target';
select is(pg_temp.left_now(), 5, 'and takes what is added');
select public.cancel_order((select id from t where k = 'target'));
select is(pg_temp.left_now(), 7, 'cancelling the combined order gives all of it back');

insert into t select 'a', pg_temp.make(1);
insert into t select 'b', pg_temp.make(2);
select public.combine_orders((select id from t where k = 'a'), (select id from t where k = 'b'));
select public.uncombine_order((select id from t where k = 'a'));
select is(pg_temp.left_now(), 4, 'undoing the combine keeps it deducted once');
select public.cancel_order((select id from t where k = 'a'));
select is(pg_temp.left_now(), 5, 'and each order is its own again');

set local role authenticated;
select throws_ok('select * from public.stock_moves', '42501', null, 'nobody reads the ledger directly');
reset role;
-- A set is counted through the dishes in it (Damian asked, 2026-12-27): a drumstick set takes a drumstick.
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f8000000-0000-0000-0000-000000000009', 'SET T', 'SET T', 99, 'Snack', true);
insert into public.combo_steps (id, combo_id, position, label, min_pick, max_pick) values
  ('c8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000009', 1, 'Fried', 1, 1);
insert into public.combo_step_options (step_id, menu_item_id, position) values
  ('c8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000001', 1);
update public.shared_items set stock_count = 10, stock_set_at = now() where id = '58000000-0000-0000-0000-000000000001';
create temp table n as select pg_temp.left_now() as was;
create temp table o as select public.create_order(jsonb_build_object('customer', jsonb_build_object('name', 'Stock Test'), 'order_type', 'takeaway', 'client_request_id', gen_random_uuid(),
  'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000009', 'quantity', 3))));
select is(pg_temp.left_now(), (select was - 3 from n), 'three sets take three from the shared item');

select * from finish();
rollback;
