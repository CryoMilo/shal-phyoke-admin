-- Phase 3 stage 2: the order lifecycle functions (design 5.2).
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f5000000-0000-0000-0000-00000000000a', 'A-mm', 'A', 50, 'Rice'),
  ('f5000000-0000-0000-0000-00000000000b', 'B-mm', 'B', 40, 'Noodles');
insert into auth.users (id, email) values
  ('b5000000-0000-0000-0000-000000000001', 'tab5@device.local'),
  ('b5000000-0000-0000-0000-000000000003', 'menu5@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b5000000-0000-0000-0000-000000000001', 'tab5', 'device', '{pos}'),
  ('b5000000-0000-0000-0000-000000000003', 'menu5', 'device', '{menu}');
insert into public.employees (id, name, phone, daily_rate) values ('e5000000-0000-0000-0000-000000000001', 'Rider', '000', 1);
insert into public.delivery_trips (id, employee_id) values ('d5000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001');
update public.app_settings set value = jsonb_set(value, '{autoPrintKitchenTicket}', 'true') where key = 'sidebar_permissions';

create function pg_temp.pos() returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"b5000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
$$;
create function pg_temp.menu() returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"b5000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["menu"]}}', true);
$$;
create function pg_temp.new_order(req text, typ text) returns uuid language sql as $$
  select (public.create_order(jsonb_build_object('client_request_id', req, 'order_type', typ, 'table_number', 3,
    'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f5000000-0000-0000-0000-00000000000a', 'quantity', 1))))).id
$$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.pos();
create temp table ids as select
  pg_temp.new_order('c5000000-0000-0000-0000-000000000001', 'dine_in') as dine,
  pg_temp.new_order('c5000000-0000-0000-0000-000000000002', 'delivery') as deliv,
  pg_temp.new_order('c5000000-0000-0000-0000-000000000003', 'dine_in') as unpaid_cancel,
  pg_temp.new_order('c5000000-0000-0000-0000-000000000004', 'dine_in') as paid_cancel;

-- update_order_lines (the discount needs an admin)
select set_config('request.jwt.claims', '{"sub":"b5000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((public.update_order_lines((select dine from ids), '{"order_type":"dine_in","table_number":5,"discount_amount":10,"notes":"edited",
  "lines":[{"menu_item_id":"f5000000-0000-0000-0000-00000000000b","quantity":3}]}'::jsonb)).subtotal, 120.00, 'edit recomputes the subtotal');
reset role;
select results_eq($$select total_amount, table_number, notes from public.orders where id = (select dine from ids)$$,
  $$values (110.00, 5, 'edited'::text)$$, 'edit updates the order fields');
select results_eq($$select menu_item_id::text, quantity from public.order_lines where order_id = (select dine from ids)$$,
  $$values ('f5000000-0000-0000-0000-00000000000b', 3)$$, 'edit replaces the lines');
select is((select count(*)::int from public.print_jobs where order_no = (select order_number from public.orders where id = (select dine from ids))),
  2, 'edit reprints when auto-print is on');
set local role authenticated;
select pg_temp.pos();

-- pay_order
select results_eq($$select payment_status::text, payment_method::text from public.pay_order((select dine from ids), 'cash')$$,
  $$values ('paid', 'cash')$$, 'pay: unpaid → paid cash');
select results_eq($$select payment_status::text, payment_method::text from public.pay_order((select dine from ids), 'cash')$$,
  $$values ('paid', 'cash')$$, 'pay again with the same method: no-op');
select throws_like($$select public.pay_order((select dine from ids), 'qr')$$, 'order already paid%', 'pay again with another method refused');
select throws_like($$select public.pay_order((select deliv from ids), 'unpaid')$$, 'payment method must be%', 'pay with "unpaid" refused');

-- complete_order
select throws_like($$select public.complete_order((select deliv from ids))$$, 'order not paid%', 'complete needs paid');
select is((public.complete_order((select dine from ids))).pos_order_status::text, 'completed', 'complete a paid dine-in order');
select is((public.complete_order((select dine from ids))).pos_order_status::text, 'completed', 'complete again: no-op');
select throws_like($$select public.update_order_lines((select dine from ids), '{"lines":[{"menu_item_id":"f5000000-0000-0000-0000-00000000000a","quantity":1}]}'::jsonb)$$,
  'order not editable%', 'a completed order cannot be edited');
select public.pay_order((select deliv from ids), 'qr');
select throws_like($$select public.complete_order((select deliv from ids))$$, 'delivery not assigned%', 'delivery needs a trip or Bolt');

-- set_out_for_delivery
select throws_like($$select public.set_out_for_delivery((select paid_cancel from ids))$$, 'not a delivery order%', 'only delivery orders go out');
select results_eq($$select pos_order_status::text, delivery_trip_id::text from public.set_out_for_delivery((select deliv from ids), 'd5000000-0000-0000-0000-000000000001')$$,
  $$values ('out_for_delivery', 'd5000000-0000-0000-0000-000000000001')$$, 'out for delivery with its trip');
select throws_like($$select public.complete_order((select deliv from ids))$$, 'only an admin can complete a delivery', 'staff and tablets cannot complete a delivery');
select set_config('request.jwt.claims', '{"sub":"b5000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select is((public.complete_order((select deliv from ids))).pos_order_status::text, 'completed', 'an admin completes a delivery on a trip');
select pg_temp.pos();

-- cancel_order
select public.pay_order((select paid_cancel from ids), 'cash');
insert into storage.objects (bucket_id, name) select 'refund-photos', paid_cancel || '/p.jpg' from ids;
select results_eq($$select pos_order_status::text, payment_status::text, payment_method::text from public.cancel_order((select paid_cancel from ids), 'customer left', (select paid_cancel || '/p.jpg' from ids))$$,
  $$values ('cancelled', 'refunded', 'cash')$$, 'cancel a paid order: refunded');
select results_eq($$select pos_order_status::text, payment_status::text from public.cancel_order((select unpaid_cancel from ids))$$,
  $$values ('cancelled', 'unpaid')$$, 'cancel an unpaid order: stays unpaid');
select throws_like($$select public.cancel_order((select dine from ids))$$, 'order not open%', 'a completed order cannot be cancelled');
reset role;
select is((select cancel_reason from public.orders where id = (select paid_cancel from ids)), 'customer left', 'cancel reason stored');

-- menu-only devices can't run any of them
set local role authenticated;
select pg_temp.menu();
select throws_ok($$select public.update_order_lines((select unpaid_cancel from ids), '{}'::jsonb)$$, '42501', null, 'menu: no edit');
select throws_ok($$select public.pay_order((select unpaid_cancel from ids), 'cash')$$, '42501', null, 'menu: no pay');
select throws_ok($$select public.complete_order((select unpaid_cancel from ids))$$, '42501', null, 'menu: no complete');
select throws_ok($$select public.set_out_for_delivery((select unpaid_cancel from ids))$$, '42501', null, 'menu: no out for delivery');
select throws_ok($$select public.cancel_order((select unpaid_cancel from ids))$$, '42501', null, 'menu: no cancel');
reset role;

select * from finish();
rollback;
