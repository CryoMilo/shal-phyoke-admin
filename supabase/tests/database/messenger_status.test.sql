-- Ready, Out for delivery and the proof photo reach the customer in Messenger, any order type (Damian, 2026-12-24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select vault.create_secret('http://example.test', 'project_url');
select vault.create_secret('test-secret', 'telegram_secret');

create temp table c as select id from public.customers order by id limit 2;
update public.customers set messenger_psid = 'PSID-STATUS' where id = (select id from c order by id limit 1);
update public.customers set messenger_psid = null where id = (select id from c order by id desc limit 1);
create temp table o as select id from public.orders order by created_at desc limit 2;
delete from public.bot_orders where order_id in (select id from o);
update public.orders set order_type = 'takeaway', pos_order_status = 'pending', proof_path = null, customer_id = (select id from c order by id limit 1) where id = (select id from o order by id limit 1 offset 0);
update public.orders set order_type = 'takeaway', pos_order_status = 'pending', proof_path = null, customer_id = (select id from c order by id desc limit 1) where id = (select id from o order by id limit 1 offset 1);
create temp table q0 as select coalesce(max(id), 0) as id from net.http_request_queue;
create temp view sent as select convert_from(body, 'utf8')::jsonb as b from net.http_request_queue where id > (select id from q0);

select ok(public.messenger_should_notify((select id from o order by id limit 1 offset 0)), 'a bound customer''s takeaway gets status messages');
select ok(not public.messenger_should_notify((select id from o order by id limit 1 offset 1)), 'not a customer with no Messenger');
select has_trigger('public', 'orders', 'orders_messenger_status', 'the status trigger is on orders');

update public.orders set pos_order_status = 'ready' where id = (select id from o order by id limit 1 offset 0);
select is((select b->>'status' from sent where b->>'kind' = 'status'), 'ready', 'Ready posts a status event');
update public.orders set pos_order_status = 'ready' where id = (select id from o order by id limit 1 offset 0);
select is((select count(*)::int from sent where b->>'kind' = 'status'), 1, 'an update that keeps the status posts nothing');
update public.orders set pos_order_status = 'ready' where id = (select id from o order by id limit 1 offset 1);
select is((select count(*)::int from sent where b->>'kind' = 'status'), 1, 'nothing for a customer with no Messenger');

update public.orders set proof_path = 'p/1.jpg' where id = (select id from o order by id limit 1 offset 0);
select is((select count(*)::int from sent where b->>'kind' = 'proof'), 1, 'the first proof photo posts a proof event');
update public.orders set proof_path = 'p/2.jpg' where id = (select id from o order by id limit 1 offset 0);
select is((select count(*)::int from sent where b->>'kind' = 'proof'), 2, 'a replaced photo is sent too');

select * from finish();
rollback;
