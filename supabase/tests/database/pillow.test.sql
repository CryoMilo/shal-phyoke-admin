-- Pillow: COD and add-on orders, the events log, the daily numbers and the on/off setting.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

select has_column('public', 'bot_orders', 'pay', 'drafts know how the customer pays');
select has_column('public', 'bot_orders', 'addon_to', 'drafts can be add-ons');
select has_table('public', 'bot_events', 'Pillow logs what it does');

create temp table d as select id, price from public.menu_items where is_active and archived_at is null and not is_combo order by price limit 1;
grant select on d to anon, authenticated;
create function pg_temp.item() returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('menu_item_id', (select id from d), 'quantity', 1)) $$;

-- A COD order: unpaid, "COD" in the General Note.
insert into public.bot_orders (id, psid, status, fulfilment, address, fee, pay, items)
values ('7c000000-0000-0000-0000-000000000001', 'PSID-C', 'slip_wait', 'delivery', 'Rye B', 10, 'cod', pg_temp.item());
create temp table cod_r as select public.bot_place_order('7c000000-0000-0000-0000-000000000001') as r;
create temp table cod as select * from public.orders where id = (select (r ->> 'order_id')::uuid from cod_r);
select is((select payment_status::text || '/' || coalesce(notes, '')  from cod), 'unpaid/COD', 'COD orders are unpaid with COD in the note');

-- A normal QR order is unchanged.
insert into public.bot_orders (id, psid, status, fulfilment, address, fee, items)
values ('7c000000-0000-0000-0000-000000000002', 'PSID-Q', 'slip_wait', 'pickup', null, 0, pg_temp.item());
create temp table qr_r as select public.bot_place_order('7c000000-0000-0000-0000-000000000002') as r;
create temp table qr as select * from public.orders where id = (select (r ->> 'order_id')::uuid from qr_r);
select is((select payment_status::text || '/' || payment_method::text || '/' || coalesce(notes, '-') from qr), 'paid/qr/-', 'QR orders stay paid by QR with no note');

-- An add-on to the QR order: no fee, a note pointing at the first order.
insert into public.bot_orders (id, psid, status, fulfilment, address, fee, addon_to, items)
values ('7c000000-0000-0000-0000-000000000003', 'PSID-Q', 'slip_wait', 'pickup', null, 0, (select id from qr), pg_temp.item());
create temp table addon as select public.bot_place_order('7c000000-0000-0000-0000-000000000003') as r;
create temp table a as select * from public.orders where id = (select (r ->> 'order_id')::uuid from addon);
select is((select delivery_fee from a), 0::numeric, 'add-ons have no delivery fee');
select is((select notes from a), 'Add to #' || (select order_number from qr), 'add-ons point at the first order');
select is((select r ->> 'addon_to_number' from addon), (select order_number from qr), 'the first order number comes back');

-- The customer keeps the latest delivery address; a pickup leaves it alone.
-- (The first order is moved a day back: inside one test transaction both orders would share a time.)
update public.orders set created_at = now() - interval '1 day' where id = (select id from cod);
insert into public.bot_orders (id, psid, status, fulfilment, address, fee, pay, items)
values ('7c000000-0000-0000-0000-000000000004', 'PSID-C', 'slip_wait', 'delivery', 'Rich Park', 10, 'cod', pg_temp.item());
select public.bot_place_order('7c000000-0000-0000-0000-000000000004');
select is((select delivery_address from public.customers where messenger_psid = 'PSID-C'), 'Rich Park', 'a new delivery address replaces the old one');
insert into public.bot_orders (id, psid, status, fulfilment, address, fee, items)
values ('7c000000-0000-0000-0000-000000000005', 'PSID-C', 'slip_wait', 'pickup', null, 0, pg_temp.item());
select public.bot_place_order('7c000000-0000-0000-0000-000000000005');
select is((select delivery_address from public.customers where messenger_psid = 'PSID-C'), 'Rich Park', 'a pickup keeps the address');

-- The daily numbers.
select pg_temp.as_app('{"role":"admin"}');
insert into public.bot_events (psid, kind) values ('P1', 'reply'), ('P1', 'reply');
insert into public.bot_events (psid, kind, reason) values ('P2', 'handover', 'thai');
select is((select public.pillow_day((now() at time zone 'Asia/Bangkok')::date) - 'tokens_in' - 'tokens_out' - 'placed' - 'hands_free' - 'feedback_up' - 'feedback_down'),
  '{"chats": 2, "replies": 2, "handovers": {"thai": 1}}'::jsonb, 'chats, replies and handovers by reason');

select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select throws_ok($$ select public.pillow_day(current_date) $$, '42501', null, 'only admins read the numbers');
reset role;

select is((select value ->> 'enabled' from public.app_settings where key = 'pillow'), 'true', 'Pillow starts switched on');

select * from finish();
rollback;
