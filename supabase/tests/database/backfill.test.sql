-- Phase 3: what stays of the history backfill after stage 3 removed the JSON and its sync
-- (the backfill and old-page sync were tested before stage 3; see git history of this file).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f3000000-0000-0000-0000-000000000001', 'Fish-mm', 'Fish', 40, 'Rice');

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

select * from finish();
rollback;
