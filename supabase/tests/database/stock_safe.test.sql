-- Safe to sell first (Damian, 2026-12-27): no question until that many are sold; Still plenty gives another round.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000004', 'safe@shop.test');
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, safe_count) values
  ('f9000000-0000-0000-0000-000000000001', 'တို့ဖူးနွေး', 'Tofu', 69, 'Noodles', true, 3),
  ('f9000000-0000-0000-0000-000000000002', 'Pot A', 'Pot A', 69, 'Noodles', false, null),
  ('f9000000-0000-0000-0000-000000000003', 'Egg', 'Egg', 10, 'Snack', true, null);
insert into public.shared_items (id, name_burmese, counted, safe_count) values ('59000000-0000-0000-0000-000000000001', 'Pot', true, 4);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('f9000000-0000-0000-0000-000000000002', '59000000-0000-0000-0000-000000000001', 2);
create function pg_temp.tofu() returns uuid language sql as $$ select 'f9000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.pot() returns uuid language sql as $$ select '59000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.sold(p uuid) returns int language sql as $$ select sold from public.stock_safe() where source_id = p $$;
create function pg_temp.asking(p uuid) returns boolean language sql as $$ select asking from public.stock_safe() where source_id = p $$;
create function pg_temp.buy(p text, n int) returns uuid language sql as $$
  select (public.create_order(jsonb_build_object('order_type', 'takeaway', 'client_request_id', gen_random_uuid(), 'customer', jsonb_build_object('name', 'Safe Test'),
    'lines', jsonb_build_array(jsonb_build_object('menu_item_id', p, 'quantity', n))))).id $$;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000004","role":"authenticated","app_metadata":{"role":"admin"}}', true);

select is(pg_temp.sold(pg_temp.tofu()), 0, 'nothing sold yet');
select is_empty($$ select 1 from public.stock_safe() where source_id = 'f9000000-0000-0000-0000-000000000003' $$, 'no number: asked from the first order, as before');
select pg_temp.buy('f9000000-0000-0000-0000-000000000001', 2);
select is(pg_temp.sold(pg_temp.tofu()), 2, 'POS sales count');
select is((select safe_asked_at from public.menu_items where id = pg_temp.tofu()), null, 'below the mark nobody is asked');

-- A waiting app order counts; so does kept food.
insert into public.bot_orders (id, psid, source, status, fulfilment, items, pay, messenger_name) values
  ('d9000000-0000-0000-0000-000000000001', 'psid-safe', 'page', 'approval_wait', 'pickup',
   '[{"menu_item_id":"f9000000-0000-0000-0000-000000000003","name":"x","quantity":2,"price":10,"extras":[{"menu_item_id":"f9000000-0000-0000-0000-000000000001","quantity":2}]}]', 'promptpay', 'Safe One');
select is(pg_temp.sold(pg_temp.tofu()), 6, 'a waiting app order counts, add-ons times the dish');
delete from public.bot_orders where id = 'd9000000-0000-0000-0000-000000000001';

select pg_temp.buy('f9000000-0000-0000-0000-000000000001', 1);
select is(pg_temp.asking(pg_temp.tofu()), true, 'the 3rd one: ask');
select is((select safe_sounded from public.menu_items where id = pg_temp.tofu()), 1, 'the speaker plays right then');
select is((select jsonb_array_length(public.stock_board() -> 'safe')), 1, 'and it is on the card list');
select is(public.stock_board() #>> '{safe,0,name}', 'တို့ဖူးနွေး', 'with its name');

select is(public.stock_safe_answer('dish', pg_temp.tofu(), null), true, 'Still plenty');
select is(pg_temp.sold(pg_temp.tofu()), 0, 'a new round');
select is((select safe_asked_at from public.menu_items where id = pg_temp.tofu()), null, 'the question closes');
select is(public.stock_safe_answer('dish', pg_temp.tofu(), null), false, 'a second tap is too late');
select pg_temp.buy('f9000000-0000-0000-0000-000000000001', 3);
select is(pg_temp.asking(pg_temp.tofu()), true, 'asked again 3 later');
select is(public.stock_safe_answer('dish', pg_temp.tofu(), 5), true, 'a count');
select is((select count from public.stock_left() where source_id = pg_temp.tofu()), 5, 'counted from there');
select is_empty($$ select 1 from public.stock_safe() where source_id = 'f9000000-0000-0000-0000-000000000001' $$, 'and the safe number is done for the day');

-- A shared pot, 2 a dish.
select pg_temp.buy('f9000000-0000-0000-0000-000000000002', 2);
select is(pg_temp.sold(pg_temp.pot()), 4, 'a shared item counts its uses');
select is(public.stock_safe_answer('shared', pg_temp.pot(), 7), true, 'counted');
select is((select count from public.stock_left() where source_id = pg_temp.pot()), 7, 'as any shared item');

select throws_ok($$ insert into public.menu_items (name_burmese, name_english, price, category, safe_count) values ('z', 'z', 1, 'Snack', 0) $$, '23514', null, 'the number is 1 or more');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$ select public.stock_safe_answer('dish', 'f9000000-0000-0000-0000-000000000001', 5) $$, '42501', null, 'staff and admins only');
select * from finish();
rollback;
