-- An app request from a chat with no customer is matched to old customers by name plus place or phone; an admin
-- links one or picks New customer before Approve. Same-name new customers are told apart as "#2", "#3" (2026-12-24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values
  ('fc000000-0000-0000-0000-000000000001', 'ရှမ်းခေါက်ဆွဲ', 'Shan noodles', 59, 'Noodles', false, '{day}');
insert into public.customers (id, name, delivery_address, phone, messenger_psid, last_order_at) values
  ('cc000000-0000-0000-0000-000000000001', 'Aye Aye', 'Rich Park', '081 234 5678', null, now()),
  ('cc000000-0000-0000-0000-000000000002', 'Aye Aye', 'Lumpini A', '089 555 0101', null, now() - interval '1 day'),
  ('cc000000-0000-0000-0000-000000000003', 'Aye  aye.', 'Rich Park, Tower 2', null, 'p-old', now()),
  ('cc000000-0000-0000-0000-000000000004', 'Ko Ko', 'Rich Park', null, null, now());

select is(public.customer_matches('aye aye', 'Rich Park, Building B', null),
  array['cc000000-0000-0000-0000-000000000001']::uuid[], 'same name and place, linked customers skipped');
select is(public.customer_matches('Aye Aye', 'Somewhere', '0895550101'),
  array['cc000000-0000-0000-0000-000000000002']::uuid[], 'same name and phone digits');
select is(public.customer_matches('Aye Aye', 'Somewhere', '123'), '{}'::uuid[], 'a short phone never matches');

insert into public.bot_orders (id, psid, source, status, items, fulfilment, address, fee, pay, messenger_name, matches, match_done) values
  ('dc000000-0000-0000-0000-000000000001', 'p-new', 'page', 'approval_wait',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]',
   'delivery', 'Rich Park, Building B', 20, 'cod', 'Aye Aye',
   array['cc000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000002']::uuid[], false);

select throws_like($$ select public.match_decide('dc000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000004') $$,
  '%not_a_match%', 'only a listed match can be linked');

-- Somebody else's chat took the second match meanwhile.
update public.customers set messenger_psid = 'p-other' where id = 'cc000000-0000-0000-0000-000000000002';
select throws_like($$ select public.match_decide('dc000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000002') $$,
  '%taken%', 'a match on another Messenger is refused');

select public.match_decide('dc000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000001');
select ok((select messenger_psid = 'p-new' from public.customers where id = 'cc000000-0000-0000-0000-000000000001')
  and (select match_done from public.bot_orders where id = 'dc000000-0000-0000-0000-000000000001'), 'Link puts the chat on the customer and settles the match');

insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name, matches, match_done) values
  ('dc000000-0000-0000-0000-000000000002', 'p-new2', 'page', 'approval_wait', '[]', 'pickup', 0, 'cod', 'Ko Ko',
   array['cc000000-0000-0000-0000-000000000004']::uuid[], false);
select public.match_decide('dc000000-0000-0000-0000-000000000002', null);
select ok((select match_done from public.bot_orders where id = 'dc000000-0000-0000-0000-000000000002')
  and (select messenger_psid is null from public.customers where id = 'cc000000-0000-0000-0000-000000000004'), 'New customer settles the match and links nobody');

-- Two more Aye Ayes at Rich Park from new chats: the plain name is taken by the first one.
update public.customers set messenger_psid = null where id = 'cc000000-0000-0000-0000-000000000001';
insert into public.bot_orders (id, psid, source, status, items, fulfilment, address, fee, pay, messenger_name) values
  ('dc000000-0000-0000-0000-000000000003', 'p-a3', 'page', 'collecting',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'delivery', 'Rich Park', 20, 'cod', 'Aye Aye'),
  ('dc000000-0000-0000-0000-000000000004', 'p-a4', 'page', 'collecting',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'delivery', 'Rich Park', 20, 'cod', 'Aye Aye');
select public.bot_place_order('dc000000-0000-0000-0000-000000000003');
select public.bot_place_order('dc000000-0000-0000-0000-000000000004');
select is((select array_agg(name order by name) from public.customers where messenger_psid in ('p-a3', 'p-a4')),
  array['Aye Aye #2', 'Aye Aye #3'], 'same name and address become #2 and #3');

insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name, matches, match_done) values
  ('dc000000-0000-0000-0000-000000000005', 'p-new5', 'page', 'approval_wait',
   '[{"menu_item_id":"fc000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]', 'pickup', 0, 'cod', 'Aye Aye',
   array['cc000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000004']::uuid[], false);
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select ok((select (r ->> 'match_open')::boolean and jsonb_array_length(r -> 'matches') = 2 and r -> 'matches' -> 0 ->> 'address' = 'Rich Park'
           from jsonb_array_elements(public.order_requests()) r where r ->> 'id' = 'dc000000-0000-0000-0000-000000000005'),
  'order_requests carries the open match and its customers');
reset role;

select * from finish();
rollback;
