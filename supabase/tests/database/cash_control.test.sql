-- Cash control: paid time, blind counts, payment switches, admin-only discounts.
begin;
create extension if not exists pgtap with schema extensions;
delete from public.cash_records; -- counts made on this stack by hand; rolled back at the end
select plan(20);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000001', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.orders (id, order_number, order_type) values ('a7000000-0000-0000-0000-000000000001', 'x', 'takeaway');
select is((select paid_at from public.orders where id = 'a7000000-0000-0000-0000-000000000001'), null, 'an unpaid order has no paid time');

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.pay_order('a7000000-0000-0000-0000-000000000001', 'cash');
reset role;
select isnt((select paid_at from public.orders where id = 'a7000000-0000-0000-0000-000000000001'), null, 'paying sets the paid time');

-- Counts are blind: POS writes, never reads.
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select is(public.cash_next_step() ->> 'next', 'opening', 'the day starts with an opening count');
select lives_ok($$select public.record_cash_count('opening', null, '{"100":22}')$$, 'POS records the opening count');
select throws_like($$select public.record_cash_count('opening', null, '{"100":22}')$$, '%already in%', 'only one opening a day');
select is((select count(*)::int from public.cash_records), 0, 'POS cannot read counts back');
select throws_ok($$insert into public.cash_records (kind, amount) values ('refill', 500)$$, '42501', null, 'POS cannot record a refill');

-- A switch before the close is fine for staff and is logged.
select is((public.change_payment_method('a7000000-0000-0000-0000-000000000001', 'qr')).payment_method, 'qr'::public.payment_method, 'staff can switch before the close');
select lives_ok($$select public.record_cash_count('close', '{"1000":4}', '{"100":21}')$$, 'POS records the morning close');
select throws_ok($$select public.change_payment_method('a7000000-0000-0000-0000-000000000001', 'cash')$$, '42501', null, 'after the close, staff cannot switch');
reset role;
update public.cash_records set created_at = created_at - interval '1 hour' where kind = 'close'; -- the next close comes hours later
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select lives_ok($$select public.record_cash_count('close', '{"1000":1,"500":1}', '{"100":20}')$$, 'POS records the evening close');
select is(public.cash_next_step() ->> 'next', 'done', 'two closes finish the day');

select pg_temp.as_app('{"role":"admin"}');
select is((public.change_payment_method('a7000000-0000-0000-0000-000000000001', 'cash')).payment_method, 'cash'::public.payment_method, 'an admin can switch after the close');
select results_eq($$select count(*)::int, count(created_by)::int from public.cash_records$$,
  $$values (3, 3)$$, 'admins read the counts, with who counted');
reset role;
select set_eq($$select from_method::text, to_method::text from public.order_payment_changes$$,
  $$values ('cash', 'qr'), ('qr', 'cash')$$, 'both switches are logged');

-- Discounts: staff give them too (2026-12-23).
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
update public.orders set payment_status = 'unpaid', payment_method = null where id = 'a7000000-0000-0000-0000-000000000001';
select lives_ok($$update public.orders set subtotal = 50, discount_amount = 10, total_amount = 40 where id = 'a7000000-0000-0000-0000-000000000001'$$,
  'a POS account can give a discount');
update public.orders set payment_status = 'paid', payment_method = 'cash', created_at = now() - interval '1 minute' where id = 'a7000000-0000-0000-0000-000000000001';
select throws_ok($$update public.orders set discount_amount = 20, total_amount = 30 where id = 'a7000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'but not on a paid order');

-- A new order with Cash or QR picked first is saved as paid, then gets its discount (order 104, 2026-12-28).
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000001', 'pos@device.local') on conflict do nothing;
insert into public.menu_items (id, name_burmese, name_english, price, category) values ('a7000000-0000-0000-0000-0000000000d1', 'D-mm', 'D', 227, 'Rice');
create temp table paid_first (id uuid, total numeric, discount numeric, status text);
select lives_ok($$insert into paid_first select id, total_amount, discount_amount, payment_status::text from public.create_order('{
  "client_request_id": "a7000000-0000-0000-0000-0000000000d2", "order_type": "dine_in", "table_number": 20, "payment_method": "qr",
  "discount_amount": 60, "lines": [{"menu_item_id": "a7000000-0000-0000-0000-0000000000d1", "quantity": 1}]}'::jsonb)$$,
  'a POS account can process a new order with the payment picked and a discount');
select results_eq('select total, discount, status from paid_first', $$values (167.00, 60.00, 'paid')$$, 'and it is saved paid, with the discount off');
update public.orders set created_at = now() - interval '1 minute' where id = (select id from paid_first);
select throws_ok($$update public.orders set discount_amount = 10, total_amount = 217 where id = (select id from paid_first)$$,
  '42501', null, 'once saved, its discount is for admins only');

select * from finish();
rollback;
