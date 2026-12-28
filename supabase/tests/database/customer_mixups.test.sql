-- An admin's correction stays, a paid app order is always made, and two customers with one name stay apart (2026-12-29).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

select set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{"role":"admin"}}', true);

insert into public.menu_items (id, name_burmese, name_english, price, category, tags, is_combo) values
  ('fd000000-0000-0000-0000-000000000001', 'ခေါက်ဆွဲ', 'Noodles', 59, 'Noodles', '{day}', false),
  ('fd000000-0000-0000-0000-000000000002', 'ထမင်း', 'Rice', 40, 'Rice', '{day}', false),
  ('fd000000-0000-0000-0000-000000000003', 'ကြက်ဥ', 'Egg', 10, 'Extra', '{day}', false),
  ('fd000000-0000-0000-0000-000000000004', 'အတွဲ', 'Set', 100, 'Rice', '{day}', true);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('fd000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000003', 10);
insert into public.combo_steps (id, combo_id, label, min_pick, max_pick, position) values
  ('fd100000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000004', 'Main', 1, 1, 1);
insert into public.combo_step_options (step_id, menu_item_id, position) values
  ('fd100000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000002', 1);

create function pg_temp.place(p_name text, p_address text, p_phone text default '', p_id uuid default null, p_notes text default '') returns public.orders language sql as $$
  select public.create_order(jsonb_build_object('client_request_id', gen_random_uuid(), 'order_type', 'delivery', 'notes', p_notes,
    'customer', jsonb_build_object('id', p_id, 'name', p_name, 'phone', p_phone, 'delivery_address', p_address),
    'lines', '[{"menu_item_id":"fd000000-0000-0000-0000-000000000002","quantity":1}]'::jsonb));
$$;
create function pg_temp.c(n int) returns uuid language sql as $$ select ('cd000000-0000-0000-0000-00000000000' || n)::uuid $$;

-- 1. An admin corrects a customer; the order they already had moves on.
create temp table o1 as select * from pg_temp.place('Zz Mover', 'Old Place', '', null, 'no chilli');
update public.customers set delivery_address = 'New Place', default_notes = null where id = (select customer_id from o1);
select public.mark_ready((select id from o1));
select is((select delivery_address from public.customers where id = (select customer_id from o1)), 'New Place', 'a status tap keeps the corrected address');
select is((select default_notes from public.customers where id = (select customer_id from o1)), null, 'and the cleared note stays cleared');
update public.orders set notes = 'call first' where id = (select id from o1);
select is((select delivery_address || '/' || default_notes from public.customers where id = (select customer_id from o1)), 'New Place/call first',
  'a new note on the order saves the note only');
select pg_temp.place('Zz Mover', 'Third Place');
select is((select delivery_address || '/' || total_orders from public.customers where id = (select customer_id from o1)), 'Third Place/2',
  'a new order still saves the address it went to');

-- 3. Two people with one name.
insert into public.customers (id, name, delivery_address, phone) values
  (pg_temp.c(1), 'Zz Aye', 'Rich Park', '0811111111'), (pg_temp.c(2), 'Zz Aye', 'Lumpini', '0822222222'),
  (pg_temp.c(3), 'Zz Solo', 'Rich Park', null);
select is((pg_temp.place('Zz Aye', 'Rich Park')).customer_id, pg_temp.c(1), 'one name twice: the one at that address');
select is((pg_temp.place('zz aye', 'lumpini')).customer_id, pg_temp.c(2), 'and the other at theirs');
create temp table third as select * from pg_temp.place('Zz Aye', 'Somewhere else', '0899999999');
select ok((select customer_id not in (pg_temp.c(1), pg_temp.c(2)) from third), 'a third address is a new customer');
select is((select string_agg(delivery_address || ' ' || phone, ', ' order by id) from public.customers where id in (pg_temp.c(1), pg_temp.c(2))),
  'Rich Park 0811111111, Lumpini 0822222222', 'nobody else''s phone or address changes');
select is((pg_temp.place('Zz Solo', 'Moved House')).customer_id, pg_temp.c(3), 'the only one with a name is still found at a new address');
select is((pg_temp.place('Zz-Aye', 'Rich Park')).customer_id, pg_temp.c(1), 'the same name written another way at the same address is not a second customer');
select is((pg_temp.place('Zz Aye', 'Lumpini', '', pg_temp.c(1))).customer_id, pg_temp.c(1), 'a picked customer going to a namesake''s address still orders');
select is((select delivery_address from public.customers where id = pg_temp.c(1)), 'Rich Park', 'and keeps their own address');
insert into public.customers (id, name, phone) values (pg_temp.c(4), 'Zz Mum', '0833333333'), (pg_temp.c(5), 'Zz Son', '0833333333');
select is((pg_temp.place('Zz Son', 'Home', '0833333333')).customer_id, pg_temp.c(5), 'a shared phone goes to the one with that name');
select pg_temp.place('สมชาย', 'Condo');
select lives_ok($$ select pg_temp.place('มานี', 'Condo') $$, 'two Thai names at one address: the order is still made');

-- 2. Paid in the app, then a dish, an extra and a set's pick are switched off or archived.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('dd000000-0000-0000-0000-000000000001', 'p-paid', 'page', 'slip_wait',
   '[{"menu_item_id":"fd000000-0000-0000-0000-000000000001","name":"x","quantity":2,"extras":[{"menu_item_id":"fd000000-0000-0000-0000-000000000003","quantity":1}]},
     {"menu_item_id":"fd000000-0000-0000-0000-000000000004","name":"x","quantity":1,"choices":[{"step_id":"fd100000-0000-0000-0000-000000000001","menu_item_id":"fd000000-0000-0000-0000-000000000002"}]}]',
   'pickup', 0, 'promptpay', 'Zz Paid');
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, messenger_name) values
  ('dd000000-0000-0000-0000-000000000002', 'p-cart', 'page', 'collecting',
   '[{"menu_item_id":"fd000000-0000-0000-0000-000000000001","name":"x","quantity":1}]', 'pickup', 0, 'Zz Cart');
update public.menu_items set is_active = false where id in ('fd000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000003');
update public.menu_items set archived_at = now() where id = 'fd000000-0000-0000-0000-000000000002';
select is((public.draft_quote('dd000000-0000-0000-0000-000000000001') ->> 'total')::numeric, 238::numeric, 'the slip check still shows what they paid');
select lives_ok($$ select public.bot_place_order('dd000000-0000-0000-0000-000000000001') $$, 'Paid makes the order');
select is((select total_amount from public.orders where client_request_id = 'dd000000-0000-0000-0000-000000000001'), 238::numeric, 'for the amount they paid');
select ok(public.draft_quote('dd000000-0000-0000-0000-000000000002') ? 'error', 'a cart not yet approved is still refused');
select throws_like($$ select public.create_order('{"client_request_id":"ad000000-0000-0000-0000-000000000001","order_type":"dine_in","approved":true,"lines":[{"menu_item_id":"fd000000-0000-0000-0000-000000000001","quantity":1}]}') $$,
  '%not available%', 'the POS still can''t sell a switched-off dish');
select ok(not has_function_privilege('authenticated', 'public.write_order_lines(uuid, jsonb, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.write_order_lines(uuid, jsonb, boolean)', 'execute'), 'nobody signed in can call it directly');

select * from finish();
rollback;
