-- Revise on an order request (Damian, 2026-12-30): the foods that can run out in it, and switching the picked ones off.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

-- Pork (shared, never counted) is in Pork rice, Pork plate and Big pork; Egg is an extra; Soup only a set's pick.
insert into public.shared_items (id, name_burmese) values ('5a000000-0000-0000-0000-0000000000a1', 'Pork'), ('5a000000-0000-0000-0000-0000000000a2', 'Beans');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('fb000000-0000-0000-0000-0000000000a1', 'Pork rice', 'Pork rice', 80, 'Rice', false),
  ('fb000000-0000-0000-0000-0000000000a2', 'Pork plate', 'Pork plate', 60, 'Rice', false),
  ('fb000000-0000-0000-0000-0000000000a3', 'Big pork', 'Big pork', 90, 'Rice', false),
  ('fb000000-0000-0000-0000-0000000000a4', 'Egg', 'Egg', 10, 'Extra', false),
  ('fb000000-0000-0000-0000-0000000000a5', 'Soup', 'Soup', 30, 'Rice', false),
  ('fb000000-0000-0000-0000-0000000000a6', 'Lunch set', 'Lunch set', 120, 'Rice', true),
  ('fb000000-0000-0000-0000-0000000000a7', 'Tea salad', 'Tea salad', 70, 'Rice', false),
  ('fb000000-0000-0000-0000-0000000000a8', 'Old pork', 'Old pork', 70, 'Rice', false);
update public.menu_items set archived_at = now(), is_active = false where id = 'fb000000-0000-0000-0000-0000000000a8';
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('fb000000-0000-0000-0000-0000000000a1', '5a000000-0000-0000-0000-0000000000a1', 2),
  ('fb000000-0000-0000-0000-0000000000a2', '5a000000-0000-0000-0000-0000000000a1', 1),
  ('fb000000-0000-0000-0000-0000000000a3', '5a000000-0000-0000-0000-0000000000a1', 1),
  ('fb000000-0000-0000-0000-0000000000a8', '5a000000-0000-0000-0000-0000000000a1', 1);
insert into public.bot_orders (id, psid, source, status, fulfilment, items) values
  ('db000000-0000-0000-0000-0000000000a1', 'psid-rev-1', 'page', 'approval_wait', 'pickup',
   '[{"menu_item_id":"fb000000-0000-0000-0000-0000000000a1","name":"Pork rice","quantity":2,"price":80,"extras":[{"menu_item_id":"fb000000-0000-0000-0000-0000000000a4","quantity":1}]},
     {"menu_item_id":"fb000000-0000-0000-0000-0000000000a7","name":"Tea salad","quantity":1,"price":70},
     {"menu_item_id":"fb000000-0000-0000-0000-0000000000a6","name":"Lunch set","quantity":1,"price":120,
      "choices":[{"menu_item_id":"fb000000-0000-0000-0000-0000000000a2"},{"menu_item_id":"fb000000-0000-0000-0000-0000000000a5"}]}]');

select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select is((select jsonb_agg(f ->> 'name') from jsonb_array_elements(public.request_foods('db000000-0000-0000-0000-0000000000a1')) f),
  '["Pork","Egg","Tea salad","Soup"]'::jsonb, 'a shared item once for all its dishes, else the dish; extras and set picks too, never the set itself');
select is((select f from jsonb_array_elements(public.request_foods('db000000-0000-0000-0000-0000000000a1')) f where f ->> 'name' = 'Pork'),
  '{"key":"shared:5a000000-0000-0000-0000-0000000000a1","name":"Pork","qty":3,"in":["Pork rice","Lunch set"],"also":["Big pork"]}'::jsonb,
  'a food says how many, in which lines, and what else goes off with it');
select is((select f from jsonb_array_elements(public.request_foods('db000000-0000-0000-0000-0000000000a1')) f where f ->> 'name' = 'Tea salad'),
  '{"key":"dish:fb000000-0000-0000-0000-0000000000a7","name":"Tea salad","qty":1,"in":[],"also":[]}'::jsonb, 'a dish on its own line needs no "In"');
select is((select f -> 'in' from jsonb_array_elements(public.request_foods('db000000-0000-0000-0000-0000000000a1')) f where f ->> 'name' = 'Egg'),
  '["Pork rice"]'::jsonb, 'an extra names its line');
select is(public.request_foods('db000000-0000-0000-0000-00000000ffff'), '[]'::jsonb, 'an unknown request has none');
select throws_ok($$ select public.foods_off('db000000-0000-0000-0000-0000000000a1', array['dish:fb000000-0000-0000-0000-0000000000a7']) $$, '42501', null,
  'only the server switches off');
reset role;
select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select throws_ok($$ select public.request_foods('db000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'staff cannot read it');
reset role;
set local role anon;
select throws_ok($$ select public.request_foods('db000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'nor can a visitor');
reset role;

set local role service_role;
select is(public.foods_off('db000000-0000-0000-0000-0000000000a1',
  array['shared:5a000000-0000-0000-0000-0000000000a1', 'dish:fb000000-0000-0000-0000-0000000000a5', 'dish:fb000000-0000-0000-0000-0000000000a3', 'nonsense']),
  array['Pork', 'Soup'], 'the picked foods of this order, by name; anything else is ignored');
reset role;
select is((select in_stock from public.shared_items where id = '5a000000-0000-0000-0000-0000000000a1'), false, 'the shared item is off');
select is((select is_active from public.menu_items where id = 'fb000000-0000-0000-0000-0000000000a5'), false, 'the dish is off');
select is((select count(*)::int from public.menu_items where id in ('fb000000-0000-0000-0000-0000000000a1', 'fb000000-0000-0000-0000-0000000000a3', 'fb000000-0000-0000-0000-0000000000a7') and is_active), 3,
  'its other dishes keep their own switch');
select is((select in_stock from public.shared_items where id = '5a000000-0000-0000-0000-0000000000a2'), true, 'other shared items stay on');
select is(public.foods_off('db000000-0000-0000-0000-0000000000a1', '{}'), '{}'::text[], 'nothing picked, nothing off');
select * from finish();
rollback;
