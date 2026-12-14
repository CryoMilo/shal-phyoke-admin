-- Phase 3 stage 2: order_lines refuses data that breaks its rules (design 5.1).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f1000000-0000-0000-0000-000000000001', 'A', 'A', 50, 'Rice'),
  ('f1000000-0000-0000-0000-000000000002', 'B', 'B', 40, 'Noodles'),
  ('f1000000-0000-0000-0000-000000000005', 'E', 'E', 15, 'Extra');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f1000000-0000-0000-0000-000000000003', 'C', 'C', 80, 'Rice', true);
with s as (insert into public.combo_steps (combo_id, label, position) values ('f1000000-0000-0000-0000-000000000003', 'step 1', 1) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position) select id, 'f1000000-0000-0000-0000-000000000001', true, 1 from s;
insert into public.orders (id, order_number) values
  ('a1000000-0000-0000-0000-000000000001', 'x'), ('a1000000-0000-0000-0000-000000000002', 'x');
insert into public.order_lines (id, order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese) values
  ('b1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'item', 1, 'f1000000-0000-0000-0000-000000000002', 1, 40, 40, 'B'),
  ('b1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000001', 'item', 2, 'f1000000-0000-0000-0000-000000000003', 1, 80, 80, 'C');
insert into public.order_lines (id, order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese) values
  ('b1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'extra', 1, 'f1000000-0000-0000-0000-000000000005', 1, 10, 10, 'E');

select throws_ok($$insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'item', 9, 'f1000000-0000-0000-0000-000000000001', 1, 1, 1, 'x')$$,
  '23514', null, 'an item line has no parent');
select throws_ok($$insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'extra', 9, 'f1000000-0000-0000-0000-000000000005', 1, 1, 1, 'x')$$,
  '23514', null, 'an extra needs a parent');
select throws_ok($$insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'extra', 9, 'f1000000-0000-0000-0000-000000000005', 1, 1, 1, 'x')$$,
  '23514', null, 'an extra cannot hang off an extra');
select throws_ok($$insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'extra', 9, 'f1000000-0000-0000-0000-000000000005', 1, 1, 1, 'x')$$,
  '23514', null, 'the parent must be in the same order');
select throws_ok($$insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'combo_member', 9, 'f1000000-0000-0000-0000-000000000001', 1, 0, 0, 'x')$$,
  '23514', null, 'a combo member needs a combo parent');
select throws_ok($$insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'combo_member', 9, 'f1000000-0000-0000-0000-000000000002', 1, 0, 0, 'x')$$,
  '23514', null, 'a combo member must belong to the combo');
select throws_ok($$insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'item', 9, 'f1000000-0000-0000-0000-000000000001', 0, 1, 1, 'x')$$,
  '23514', null, 'quantity must be positive');
select throws_ok($$insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'item', 9, 'f1000000-0000-0000-0000-000000000001', 1, -1, 1, 'x')$$,
  '23514', null, 'price cannot be negative');
select throws_ok($$insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'item', 1, 'f1000000-0000-0000-0000-000000000001', 1, 1, 1, 'x')$$,
  '23505', null, 'positions are unique among an order''s items');
select throws_ok($$delete from public.menu_items where id = 'f1000000-0000-0000-0000-000000000002'$$,
  '23503', null, 'a sold menu item cannot be deleted');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
select throws_ok($$insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese)
  values ('a1000000-0000-0000-0000-000000000001', 'item', 7, 'f1000000-0000-0000-0000-000000000001', 1, 1, 1, 'x')$$,
  '42501', null, 'a pos device cannot write lines directly');
reset role;

select * from finish();
rollback;
