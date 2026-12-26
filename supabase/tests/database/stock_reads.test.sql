-- What the screens read (design 2026-12-25): the stock board, cooking times in the Order App's menu, the wait on an order.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000003', 'stock@shop.test');
update public.shared_items set counted = false; -- the local demo data

insert into public.menu_items (id, name_burmese, name_english, price, category, is_active) values
  ('f8000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်ကြော်', 'Drumstick', 30, 'Snack', true),
  ('f8000000-0000-0000-0000-000000000002', 'ဖက်တီး', 'Phat Tee', 99, 'Rice', true),
  ('f8000000-0000-0000-0000-000000000003', 'အီကြာ', 'Dough', 25, 'Snack', true);
insert into public.shared_items (id, name_burmese, name_english, counted, refill) values
  ('58000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်', 'Fried drumsticks', true, true),
  ('58000000-0000-0000-0000-000000000002', 'ထမင်း', 'Rice', true, false),
  ('58000000-0000-0000-0000-000000000003', 'အီကြာကွေး', 'Dough stick', true, false);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('f8000000-0000-0000-0000-000000000001', '58000000-0000-0000-0000-000000000001', 1),
  ('f8000000-0000-0000-0000-000000000002', '58000000-0000-0000-0000-000000000001', 2),
  ('f8000000-0000-0000-0000-000000000002', '58000000-0000-0000-0000-000000000002', 1),
  ('f8000000-0000-0000-0000-000000000003', '58000000-0000-0000-0000-000000000003', 1);
insert into public.bot_orders (id, psid, source, status, fulfilment, messenger_name, items) values
  ('d8000000-0000-0000-0000-000000000001', 'psid-rd-1', 'page', 'approval_wait', 'pickup', 'Secret Name', '[{"menu_item_id":"f8000000-0000-0000-0000-000000000002","name":"Phat Tee","quantity":2,"price":99}]');
insert into public.order_page_links (token, psid, expires_at) values ('stockreadstockreadstockreadstock', 'psid-rd-1', now() + interval '1 hour');

create function pg_temp.app(n int) returns jsonb language sql as $$
  select i from jsonb_array_elements(public.order_page_menu('stockreadstockreadstockreadstock') -> 'items') i where i ->> 'id' = 'f8000000-0000-0000-0000-00000000000' || n $$;
create function pg_temp.buy(n int) returns text language plpgsql as $$
declare o uuid := (public.create_order(jsonb_build_object('order_type', 'takeaway', 'client_request_id', gen_random_uuid(), 'customer', jsonb_build_object('name', 'Stock Test'),
    'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000002', 'quantity', n))))).id; t text;
begin insert into public.order_links (order_id) values (o) returning token into t; return t; end $$;
create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true) $$;
create temp table t (k text primary key, token text);
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.as_app('{"role":"admin"}');
select public.stock_answer('58000000-0000-0000-0000-000000000001', 'count', 1);
select public.stock_answer('58000000-0000-0000-0000-000000000002', 'count', 9);
select public.stock_answer('58000000-0000-0000-0000-000000000003', 'count', 0);
select is(pg_temp.app(3) ->> 'out', 'today', 'not cooked again at 0: sold out today');
select is(pg_temp.app(1) ->> 'out', null, '1 left: can be ordered');
select is(pg_temp.app(2) ->> 'out', 'soon', 'needs 2 and 1 is left, cooked again: back soon');
insert into t select 'before', pg_temp.buy(1);
update public.stock_moves set at = now() - interval '5 minutes';
select public.stock_answer('58000000-0000-0000-0000-000000000001', 'set', 0);
select is(pg_temp.app(1) ->> 'out', 'soon', 'ran out, no time picked: back soon');
select is(pg_temp.app(1) ->> 'cook_until', null, 'and no time yet');

select set_eq($$ select i ->> 'state' from jsonb_array_elements(public.stock_board() -> 'items') i $$, array['out'], 'the board asks about the one that ran out');
select public.stock_answer('58000000-0000-0000-0000-000000000001', 'cook', 15);
select is((pg_temp.app(1) ->> 'cook_until')::timestamptz, now() + interval '15 minutes', 'cooking: its time');
select is(pg_temp.app(1) ->> 'out', null, 'and it can be ordered');
select is(pg_temp.app(2) ->> 'left', '9', 'the other item it needs still limits it');

insert into t select 'during', pg_temp.buy(2);
select is(public.get_order_status((select token from t where k = 'before')) -> 'cooking', '[]'::jsonb, 'an order from before does not wait');
select is(public.get_order_status((select token from t where k = 'during')) -> 'cooking',
  jsonb_build_array(jsonb_build_object('name', 'ကြက်ပေါင်', 'name_english', 'Fried drumsticks', 'until', now() + interval '15 minutes')), 'one made while it cooks does');
select is((select i ->> 'ordered' from jsonb_array_elements(public.stock_board() -> 'items') i), '4', 'the board shows how many are ordered already');
select is((select r -> 'cooking' from jsonb_array_elements(public.order_requests()) r where r ->> 'id' = 'd8000000-0000-0000-0000-000000000001'),
  jsonb_build_array(jsonb_build_object('name', 'ကြက်ပေါင်', 'qty', 4, 'until', now() + interval '15 minutes')), 'a request shows what it waits for');

select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select is(jsonb_array_length(public.stock_board() -> 'items'), 1, 'staff see the same board');
select ok(public.stock_board()::text !~ 'Secret', 'without the customer');
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_ok($$ select public.stock_board() $$, '42501', null, 'a device does not');
reset role;
select set_config('request.jwt.claims', '', true);

update public.orders set pos_order_status = 'ready' where id = (select order_id from public.order_links where token = (select token from t where k = 'during'));
select is(public.get_order_status((select token from t where k = 'during')) -> 'cooking', '[]'::jsonb, 'a ready order waits for nothing');
update public.orders set pos_order_status = 'pending', ready_at = null where id = (select order_id from public.order_links where token = (select token from t where k = 'during'));
select public.stock_answer('58000000-0000-0000-0000-000000000001', 'count', 20);
select is(public.get_order_status((select token from t where k = 'during')) -> 'cooking', '[]'::jsonb, 'nor once the batch is counted');
select is(pg_temp.app(1) ->> 'left', '16', 'the app shows what is left of the batch');
select throws_ok($$ select public.stock_board() $$, '42501', null, 'nor anyone without a role');
-- The shared item's switch (Damian, 2026-12-27): off closes its dishes in the app, as add-ons and set choices too.
reset role;
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f8000000-0000-0000-0000-000000000004', 'SET T', 'SET T', 99, 'Snack', true);
insert into public.combo_steps (id, combo_id, position, label, min_pick, max_pick) values
  ('c8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000004', 1, 'Side', 1, 1);
insert into public.combo_step_options (step_id, menu_item_id, position) values
  ('c8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000003', 1);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('f8000000-0000-0000-0000-000000000004', 'f8000000-0000-0000-0000-000000000003', 10);
update public.shared_items set counted = false, in_stock = true where id = '58000000-0000-0000-0000-000000000003';
select is(pg_temp.app(3) ->> 'is_active', 'true', 'switched on: on sale');
update public.shared_items set in_stock = false where id = '58000000-0000-0000-0000-000000000003';
select is(pg_temp.app(3) ->> 'is_active', 'false', 'switched off: its dish is off');
select is(pg_temp.app(4) #>> '{steps,0,options,0,available}', 'false', 'and cannot be picked in a set');
select is(pg_temp.app(4) -> 'extras', '[]'::jsonb, 'nor added on');

select * from finish();
rollback;
