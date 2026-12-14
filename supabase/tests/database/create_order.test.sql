-- Phase 3 stage 2: create_order — server prices, money rules, idempotency, attribution, the ticket.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- ── Fixtures (as postgres) ────────────────────────────────────────────────
insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f2000000-0000-0000-0000-00000000000a', 'A-mm', 'A', 50, 'Rice'),
  ('f2000000-0000-0000-0000-00000000000b', 'B-mm', 'B', 40, 'Noodles'),
  ('f2000000-0000-0000-0000-00000000000e', 'E-mm', 'E', 15, 'Extra');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f2000000-0000-0000-0000-00000000000c', 'C-mm', 'C', 80, 'Rice', true);
insert into public.menu_items (id, name_burmese, name_english, price, category, archived_at, is_active) values
  ('f2000000-0000-0000-0000-000000000001', 'X-mm', 'X', 10, 'Rice', now(), false);
insert into public.menu_items (id, name_burmese, name_english, price, category, is_active) values
  ('f2000000-0000-0000-0000-000000000002', 'Y-mm', 'Y', 10, 'Rice', false);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('f2000000-0000-0000-0000-00000000000b', 'f2000000-0000-0000-0000-00000000000e', 10);
with s as (insert into public.combo_steps (combo_id, label, position) values ('f2000000-0000-0000-0000-00000000000c', 'step 1', 1) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position) select id, 'f2000000-0000-0000-0000-00000000000a', true, 1 from s;
with s as (insert into public.combo_steps (combo_id, label, position) values ('f2000000-0000-0000-0000-00000000000c', 'step 2', 2) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position) select id, 'f2000000-0000-0000-0000-00000000000b', true, 1 from s;

insert into auth.users (id, email) values
  ('b2000000-0000-0000-0000-000000000001', 'tab1@device.local'),
  ('b2000000-0000-0000-0000-000000000002', 'koko@staff.local'),
  ('b2000000-0000-0000-0000-000000000003', 'menu1@device.local');
insert into public.employees (id, name, phone, daily_rate) values ('e2000000-0000-0000-0000-000000000001', 'Ko Ko', '000', 1);
insert into public.shop_accounts (id, username, kind, employee_id, allowed_modules) values
  ('b2000000-0000-0000-0000-000000000001', 'tab1', 'device', null, '{pos}'),
  ('b2000000-0000-0000-0000-000000000002', 'koko', 'staff', 'e2000000-0000-0000-0000-000000000001', '{}'),
  ('b2000000-0000-0000-0000-000000000003', 'menu1', 'device', null, '{menu}');
update public.app_settings set value = jsonb_set(value, '{autoPrintKitchenTicket}', 'true') where key = 'sidebar_permissions';

create function pg_temp.as_user(id uuid, app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', id, 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_user(uuid, jsonb) to authenticated, anon;

-- Order 1: B ×2 with extra E, A ×1, discount 15, delivery fee 20; the client's price is ignored.
-- Discounts are admin-only (cash control), so the tablet's account is signed in as an admin here.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"admin"}');
create temp table o1 as select * from public.create_order('{
  "client_request_id": "c2000000-0000-0000-0000-000000000001", "order_type": "delivery",
  "customer": {"name": "Ma Ma", "phone": "0899999999", "delivery_address": "Rich Park"},
  "delivery_fee": 20, "discount_amount": 15,
  "lines": [
    {"menu_item_id": "f2000000-0000-0000-0000-00000000000b", "quantity": 2, "price": 1, "note": "Less spicy",
     "extras": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000e", "quantity": 1}]},
    {"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1}]}'::jsonb);
reset role;

select results_eq(
  $$select l.kind, l.unit_price, l.quantity, l.line_total, l.discount_share from public.order_lines l
    join o1 on o1.id = l.order_id
    order by coalesce((select position from public.order_lines p where p.id = l.parent_line_id), l.position), l.parent_line_id nulls first$$,
  $$values ('item'::text, 40.00, 2, 80.00, 8.00), ('extra', 10.00, 1, 20.00, 2.00), ('item', 50.00, 1, 50.00, 5.00)$$,
  'lines, server prices and discount shares');
select is((select subtotal from o1), 150.00, 'subtotal from the server prices');
select is((select total_amount from o1), 155.00, 'total = subtotal - discount + fee');
select is((select sum(discount_share) from public.order_lines where order_id = (select id from o1)), 15.00, 'shares add up to the discount');
select matches((select order_number from o1), '^ORD-\d{8}-\d{3,}$', 'order number format');
select results_eq($$select payment_status::text, payment_method::text from o1$$, $$values ('unpaid', null::text)$$, 'no method: unpaid');
select is((select created_by from o1), 'b2000000-0000-0000-0000-000000000001'::uuid, 'created_by from the sign-in');
select is((select created_by_name from o1), 'tab1', 'device: created_by_name is the username');
select is((select customer_name from o1), 'Ma Ma', 'customer fields saved');

-- Idempotency: the same request again returns the same order and prints nothing more.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
select is((public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000001", "order_type": "dine_in", "table_number": 1,
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 9}]}'::jsonb)).id,
  (select id from o1), 'same client_request_id returns the same order');
reset role;
select is((select count(*)::int from public.orders where client_request_id = 'c2000000-0000-0000-0000-000000000001'), 1, 'one order');
select is((select count(*)::int from public.print_jobs where order_no = (select order_number from o1)), 1, 'one print job');

-- Combo, paid at the counter, by a staff account.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000002', '{"role":"staff"}');
create temp table o2 as select * from public.create_order('{
  "client_request_id": "c2000000-0000-0000-0000-000000000002", "order_type": "takeaway", "table_number": 4,
  "payment_method": "cash",
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000c", "quantity": 1}]}'::jsonb);
reset role;
select results_eq(
  $$select kind, unit_price, line_total from public.order_lines where order_id = (select id from o2) order by parent_line_id nulls first, position$$,
  $$values ('item'::text, 80.00, 80.00), ('combo_member', 0.00, 0.00), ('combo_member', 0.00, 0.00)$$,
  'a combo expands into its members at no price');
select results_eq($$select payment_status::text, payment_method::text from o2$$, $$values ('paid', 'cash')$$, 'paid at the counter');
select is((select created_by_name from o2), 'Ko Ko', 'staff: created_by_name is the employee name');
select is((select items -> 0 ->> 'note' from public.print_jobs where order_no = (select order_number from o2)),
  'A-mm + B-mm', 'combo ticket: members joined with " + " like combo_note_summary');
select is(public.table_label('dine_in', null), 'T-null', 'dine-in without a table: same label the old ticket printed');
select is((select table_no from public.print_jobs where order_no = (select order_number from o2)), 'TA-T4', 'takeaway table label');
select is((select payment_method::text from public.print_jobs where order_no = (select order_number from o2)), 'cash', 'paid ticket shows the method');

-- Golden ticket: B ×2, note "Less spicy", extra E, dine-in table 4, unpaid.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
create temp table o3 as select * from public.create_order('{
  "client_request_id": "c2000000-0000-0000-0000-000000000003", "order_type": "dine_in", "table_number": 4, "notes": "No ice",
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000b", "quantity": 2, "note": "Less spicy",
             "extras": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000e", "quantity": 1}]}]}'::jsonb);
reset role;
select results_eq(
  $$select order_no, table_no, payment_method::text, items, note, status, subtotal, discount_amount, delivery_fee, total_amount
    from public.print_jobs where order_no = (select order_number from o3)$$,
  $$select (select order_number from o3), 'T-4', 'unpaid',
    '[{"name":"B-mm","qty":2,"price":50,"extra_price":10,"final_price":50,"note":"E-mm, Less spicy","own_note":"E-mm, Less spicy","extras":"E-mm","item_note":"Less spicy","children":[]}]'::jsonb,
    'No ice', 'pending', 100::numeric, 0::numeric, 0::numeric, 100::numeric$$,
  'golden ticket: same columns and values as sendToKitchenPrinter, extras first in the note; plus children, own_note, extras and item_note for the updated bridge');

-- Auto-print off: no ticket; reprint makes one.
update public.app_settings set value = jsonb_set(value, '{autoPrintKitchenTicket}', 'false') where key = 'sidebar_permissions';
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
create temp table o4 as select * from public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000004",
  "order_type": "dine_in", "table_number": 2, "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1}]}'::jsonb);
reset role;
select is((select count(*)::int from public.print_jobs where order_no = (select order_number from o4)), 0, 'auto-print off: no ticket');
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
select public.reprint_kitchen_ticket((select id from o4));
reset role;
select is((select count(*)::int from public.print_jobs where order_no = (select order_number from o4)), 1, 'reprint makes a ticket');

-- Refusals.
set local role authenticated;
select pg_temp.as_user('b2000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000011", "order_type": "dine_in", "table_number": 1,
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-000000000001", "quantity": 1}]}'::jsonb)$$, 'item not available%', 'archived item refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000012", "order_type": "dine_in", "table_number": 1,
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-000000000002", "quantity": 1}]}'::jsonb)$$, 'item not available%', 'inactive item refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000013", "order_type": "dine_in", "table_number": 1,
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1,
             "extras": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000e", "quantity": 1}]}]}'::jsonb)$$, 'extra not available%', 'unlinked extra refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000014", "order_type": "dine_in", "table_number": 1,
  "discount_amount": 51, "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1}]}'::jsonb)$$, 'discount must be%', 'discount above subtotal refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000015", "order_type": "delivery",
  "delivery_fee": -1, "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1}]}'::jsonb)$$, 'delivery fee%', 'negative fee refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000016", "order_type": "dine_in", "table_number": 1,
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 0}]}'::jsonb)$$, 'quantity must be%', 'zero quantity refused');
select throws_like($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000017", "order_type": "dine_in", "lines": []}'::jsonb)$$,
  'an order needs%', 'empty order refused');
select is((select count(*)::int from public.orders where client_request_id::text like 'c2000000-0000-0000-0000-00000000001%'), 0,
  'a refused order leaves nothing behind');

select pg_temp.as_user('b2000000-0000-0000-0000-000000000003', '{"role":"device","allowed_modules":["menu"]}');
select throws_ok($$select public.create_order('{"client_request_id": "c2000000-0000-0000-0000-000000000021", "order_type": "dine_in",
  "lines": [{"menu_item_id": "f2000000-0000-0000-0000-00000000000a", "quantity": 1}]}'::jsonb)$$, '42501', null, 'menu-only device cannot create orders');
select throws_ok($$select public.reprint_kitchen_ticket((select id from public.orders limit 1))$$, '42501', null, 'menu-only device cannot reprint');
reset role;
set local role anon;
select throws_ok($$select public.create_order('{}'::jsonb)$$, '42501', null, 'anon cannot create orders');
reset role;

select is(public.table_label('dine_in', 4), 'T-4', 'dine-in label');
select is(public.table_label('takeaway', null), 'Takeaway', 'takeaway without table');
select is(public.table_label('delivery', null), 'Delivery', 'delivery label');

select * from finish();
rollback;
