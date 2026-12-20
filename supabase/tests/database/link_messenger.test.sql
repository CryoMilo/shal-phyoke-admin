-- Linking a saved customer to their Messenger chat; a customer Pillow made for that chat is merged in.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- A regular saved from the POS, and the customer Pillow made for their chat, with one order.
insert into public.customers (id, name, delivery_address) values ('c1000000-0000-0000-0000-000000000001', 'Ma Aye', 'Rye B');
insert into public.customers (id, name, delivery_address, messenger_psid, messenger_name)
values ('c1000000-0000-0000-0000-000000000002', 'Aye Aye', 'Rich Park', 'PSID-AYE', 'Aye Aye');
insert into public.orders (id, order_number, order_type, customer_id, subtotal, total_amount, delivery_address)
values ('0d000000-0000-0000-0000-000000000001', 'T-LINK-1', 'delivery', 'c1000000-0000-0000-0000-000000000002', 99, 99, 'Rich Park');
insert into public.bot_orders (psid, messenger_name, status) values ('PSID-AYE', 'Aye Aye', 'placed'), ('PSID-NEW', 'Ko Ko', 'collecting');

set local role authenticated;
select pg_temp.as_app('{"role": "staff"}');
select is((select count(*)::int from public.messenger_chats() where psid in ('PSID-AYE', 'PSID-NEW')), 2, 'staff see the Messenger chats');
select is((select customer_name from public.messenger_chats() where psid = 'PSID-AYE'), 'Aye Aye', 'a chat shows the customer it belongs to');

select throws_ok($$ select public.link_messenger('c1000000-0000-0000-0000-000000000001', 'PSID-AYE') $$, '42501', null, 'staff cannot merge: deleting a customer is for admins');
select pg_temp.as_app('{"role": "admin"}');
select public.link_messenger('c1000000-0000-0000-0000-000000000001', 'PSID-AYE');
select is((select messenger_psid || '/' || messenger_name from public.customers where id = 'c1000000-0000-0000-0000-000000000001'), 'PSID-AYE/Aye Aye', 'the regular now has the chat');
select is((select customer_id from public.orders where id = '0d000000-0000-0000-0000-000000000001'), 'c1000000-0000-0000-0000-000000000001'::uuid, 'the Pillow order moved to the regular');
select is((select count(*)::int from public.customers where id = 'c1000000-0000-0000-0000-000000000002'), 0, 'the duplicate is gone');
select is((select total_orders from public.customers where id = 'c1000000-0000-0000-0000-000000000001'), 1, 'the totals are recalculated');
select is((select delivery_address from public.customers where id = 'c1000000-0000-0000-0000-000000000001'), 'Rich Park', 'the address comes from the latest order');

select public.link_messenger('c1000000-0000-0000-0000-000000000001', null);
select is((select messenger_psid from public.customers where id = 'c1000000-0000-0000-0000-000000000001'), null, 'unlinking clears the chat');

reset role;
set local role anon;
select throws_ok($$ select public.link_messenger('c1000000-0000-0000-0000-000000000001', 'PSID-NEW') $$, '42501', null, 'anon cannot link');

select * from finish();
rollback;
