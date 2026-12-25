-- Two names for one person become one customer (approved mockup, 2026-12-25).
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000019', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.customers (id, name, phone, delivery_address, building_info, default_notes, messenger_psid, messenger_name) values
  ('ca000000-0000-0000-0000-000000000001', 'Zz Appname', '0865550119', 'Zz Park, 7C', null, null, 'zz-1', 'Zz Appname'),
  ('ca000000-0000-0000-0000-000000000002', 'Zz Oldname', '0811111111', 'Zz Old, 1', 'Zz Tower', 'Less spicy', null, null),
  ('ca000000-0000-0000-0000-000000000003', 'Zz Same', null, 'Zz A', null, null, 'zz-3', 'Zz Same'),
  ('ca000000-0000-0000-0000-000000000004', 'Zz Same', null, 'Zz B', null, null, null, null),
  ('ca000000-0000-0000-0000-000000000005', 'Zz Other', '0899990001', 'Zz C', null, null, 'zz-5', 'Zz Other'),
  ('ca000000-0000-0000-0000-000000000006', 'Zz Regular', '0877770001', 'Zz D', null, null, null, null),
  ('ca000000-0000-0000-0000-000000000007', 'Zz Twin', '0866660001', 'Zz E', null, null, null, null),
  ('ca000000-0000-0000-0000-000000000008', 'Zz Twinny', '086 666 0001', 'Zz F', null, null, null, null);
insert into public.orders (id, order_number, order_type, customer_id, subtotal, total_amount, delivery_address, pos_order_status, created_at) values
  ('0a000000-0000-0000-0000-000000000001', 'ZZ-1', 'delivery', 'ca000000-0000-0000-0000-000000000001', 100, 100, 'Zz Park, 7C', 'completed', now() - interval '1 day'),
  ('0a000000-0000-0000-0000-000000000002', 'ZZ-2', 'delivery', 'ca000000-0000-0000-0000-000000000002', 200, 200, 'Zz Old, 1', 'completed', now() - interval '9 days'),
  ('0a000000-0000-0000-0000-000000000003', 'ZZ-3', 'delivery', 'ca000000-0000-0000-0000-000000000003', 50, 50, 'Zz A', 'completed', now() - interval '9 days'),
  ('0a000000-0000-0000-0000-000000000004', 'ZZ-4', 'delivery', 'ca000000-0000-0000-0000-000000000004', 60, 60, 'Zz B', 'completed', now() - interval '1 day'),
  ('0a000000-0000-0000-0000-000000000005', 'ZZ-5', 'delivery', 'ca000000-0000-0000-0000-000000000004', 70, 70, 'Zz B', 'completed', now() - interval '2 days');
insert into public.customer_coupons (customer_id, amount, given_by) values ('ca000000-0000-0000-0000-000000000002', 50, 'test');
-- An open request that lists the old name as a possible match.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name, matches, match_done) values
  ('da000000-0000-0000-0000-000000000001', 'zz-9', 'page', 'approval_wait', '[]', 'pickup', 0, 'cod', 'Zz Oldname', array['ca000000-0000-0000-0000-000000000002']::uuid[], false);

select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select throws_ok($$ select public.merge_customers('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000002', 'ca000000-0000-0000-0000-000000000001') $$, '42501', null, 'staff cannot merge');
select throws_ok($$ select public.customer_lookalikes() $$, '42501', null, 'staff do not see the look-alikes');

select pg_temp.as_app('{"role":"admin"}');
select throws_like($$ select public.merge_customers('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000005', 'ca000000-0000-0000-0000-000000000001') $$, '%both_messenger%', 'two Messengers are not merged');
select throws_ok($$ select public.merge_customers('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001') $$, 'P0002', null, 'a customer is not merged with itself');

-- Look-alikes: same name or same phone, not two Messengers, not the ones marked different.
select is((select count(*)::int from jsonb_array_elements(public.customer_lookalikes()) p where p -> 'a' ->> 'name' like 'Zz %'), 2, 'the same name and the same phone are look-alikes');
select public.customers_not_same('ca000000-0000-0000-0000-000000000008', 'ca000000-0000-0000-0000-000000000007');
select is((select count(*)::int from jsonb_array_elements(public.customer_lookalikes()) p where p -> 'a' ->> 'name' like 'Zz Twin%'), 0, 'Not the same hides the pair');

-- The app name stays.
select is(public.merge_customers('ca000000-0000-0000-0000-000000000002', 'ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001'),
  'ca000000-0000-0000-0000-000000000001'::uuid, 'the Messenger customer is the one kept');
select is((select name || '/' || other_names || '/' || messenger_psid from public.customers where id = 'ca000000-0000-0000-0000-000000000001'), 'Zz Appname/Zz Oldname/zz-1', 'one name with the Messenger, the old name remembered');
select is((select total_orders || '/' || total_spent::int from public.customers where id = 'ca000000-0000-0000-0000-000000000001'), '2/300', 'orders and spent add up');
select is((select phone || '/' || delivery_address || '/' || building_info || '/' || default_notes from public.customers where id = 'ca000000-0000-0000-0000-000000000001'),
  '0865550119/Zz Park, 7C/Zz Tower/Less spicy', 'app phone, latest address, the old building and notes');
select is((select count(*)::int from public.customers where id = 'ca000000-0000-0000-0000-000000000002'), 0, 'the second name is gone');
select is((select jsonb_array_length(public.customer_coupons_of('ca000000-0000-0000-0000-000000000001') -> 'given')), 1, 'the coupon came along');
reset role;
select is((select matches::text || match_done::text from public.bot_orders where id = 'da000000-0000-0000-0000-000000000001'), '{}true', 'a request waiting on the merged name is not stuck');
select is((select count(*)::int from public.search_customers('zz oldname')), 1, 'searching the old name finds them');
insert into public.orders (id, order_number, order_type, customer_name, subtotal, total_amount) values ('0a000000-0000-0000-0000-000000000006', 'ZZ-6', 'takeaway', 'zz oldname', 10, 10);
select is((select customer_id from public.orders where id = '0a000000-0000-0000-0000-000000000006'), 'ca000000-0000-0000-0000-000000000001'::uuid, 'a POS order under the old name goes to the same customer');

-- Same name on both, the old one ordered last: its address must not clash halfway.
set local role authenticated;
select lives_ok($$ select public.merge_customers('ca000000-0000-0000-0000-000000000003', 'ca000000-0000-0000-0000-000000000004', 'ca000000-0000-0000-0000-000000000004') $$, 'two customers with the same name merge');
select is((select total_orders || '/' || delivery_address || '/' || coalesce(other_names, 'none') from public.customers where id = 'ca000000-0000-0000-0000-000000000003'), '3/Zz B/none', 'and hold all orders at the latest address');
reset role;

-- From a request: the chat has no customer yet.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name, phone, matches, match_done) values
  ('da000000-0000-0000-0000-000000000002', 'zz-6', 'page', 'approval_wait', '[]', 'pickup', 0, 'cod', 'Zz Freshname', '0877770001', array['ca000000-0000-0000-0000-000000000006']::uuid[], false);
select is(public.customer_matches('Zz Freshname', 'Zz D, 5', '087 777 0001'), array['ca000000-0000-0000-0000-000000000006']::uuid[], 'the same phone and place is a match under another name');
select is(public.customer_matches('Zz Freshname', 'Elsewhere', '087 777 0001'), '{}'::uuid[], 'a typed phone alone is no match');
select is(public.customer_matches('zz oldname', 'Zz Park', ''), '{}'::uuid[], 'a customer already on a Messenger is no match');
select public.match_decide('da000000-0000-0000-0000-000000000002', 'ca000000-0000-0000-0000-000000000006', false);
select is((select name || '/' || other_names || '/' || messenger_psid || '/' || name_kept from public.customers where id = 'ca000000-0000-0000-0000-000000000006'), 'Zz Freshname/Zz Regular/zz-6/false', 'Merge on a request takes the app name');

-- Keep the old name: later app orders leave it alone.
insert into public.bot_orders (id, psid, source, status, items, fulfilment, fee, pay, messenger_name) values
  ('da000000-0000-0000-0000-000000000003', 'zz-7', 'page', 'collecting', '[]', 'pickup', 0, 'cod', 'Zz Chatname');
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select public.link_messenger('ca000000-0000-0000-0000-000000000007', 'zz-7', true);
select is((select name || '/' || other_names || '/' || name_kept from public.customers where id = 'ca000000-0000-0000-0000-000000000007'), 'Zz Twin/Zz Chatname/true', 'the old name can stay');
select throws_like($$ select public.link_messenger('ca000000-0000-0000-0000-000000000007', 'zz-other') $$, '%taken%', 'a customer is not taken off their Messenger');
reset role;
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check, tags) values ('fa000000-0000-0000-0000-000000000001', 'zz', 'zz', 59, 'Noodles', false, '{day}');
update public.bot_orders set items = '[{"menu_item_id":"fa000000-0000-0000-0000-000000000001","name":"x","quantity":1,"price":59,"note":null,"stock_check":false}]' where id in ('da000000-0000-0000-0000-000000000003', 'da000000-0000-0000-0000-000000000002');
select public.bot_place_order('da000000-0000-0000-0000-000000000003');
select is((select name from public.customers where messenger_psid = 'zz-7'), 'Zz Twin', 'an app order does not rename a kept name');
update public.bot_orders set messenger_name = 'Zz Edited' where id = 'da000000-0000-0000-0000-000000000002';
select public.bot_place_order('da000000-0000-0000-0000-000000000002');
select is((select name || '/' || other_names from public.customers where messenger_psid = 'zz-6'), 'Zz Edited/Zz Regular', 'else the app name follows; a name typed in the app never becomes an old name');
select is(public.names_with(null, 'Zz A · Zz B', 'Zz'), 'Zz A Zz B', 'one name cannot pass for two');
update public.customers set other_names = 'Zz Shared' where id in ('ca000000-0000-0000-0000-000000000006', 'ca000000-0000-0000-0000-000000000007');
insert into public.orders (id, order_number, order_type, customer_name, subtotal, total_amount) values ('0a000000-0000-0000-0000-000000000007', 'ZZ-7', 'takeaway', 'Zz Shared', 10, 10);
select ok((select customer_id is null or customer_id not in ('ca000000-0000-0000-0000-000000000006', 'ca000000-0000-0000-0000-000000000007') from public.orders where id = '0a000000-0000-0000-0000-000000000007'), 'an old name two people had goes to neither');

-- Linking a chat that already has its own customer merges, as in Customers.
insert into public.customers (id, name, messenger_psid, messenger_name) values ('ca000000-0000-0000-0000-000000000010', 'Zz Chat', 'zz-10', 'Zz Chat');
set local role authenticated;
select public.link_messenger('ca000000-0000-0000-0000-000000000008', 'zz-10');
select is((select count(*)::int from public.customers where id in ('ca000000-0000-0000-0000-000000000008', 'ca000000-0000-0000-0000-000000000010')), 1, 'no second name is left behind');
select is((select name || '/' || other_names from public.customers where messenger_psid = 'zz-10'), 'Zz Chat/Zz Twinny', 'and the app name stays');
select ok((select (r -> 'matches') is not null from jsonb_array_elements(public.order_requests()) r limit 1), 'order_requests still answers');
reset role;
set local role anon;
select throws_ok($$ select public.merge_customers('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000003', 'ca000000-0000-0000-0000-000000000001') $$, '42501', null, 'anon cannot merge');
select throws_ok($$ select * from public.customer_not_same $$, '42501', null, 'the marks are not readable from outside');

select * from finish();
rollback;
