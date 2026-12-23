-- Delivered reaches every Messenger-bound delivery customer, Pillow's orders or not (Damian, 2026-12-21).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table c as select id from public.customers order by id limit 2;
update public.customers set messenger_psid = 'PSID-BOUND' where id = (select id from c order by id limit 1);
update public.customers set messenger_psid = null where id = (select id from c order by id desc limit 1);
create temp table o as select id from public.orders order by created_at desc limit 4;
delete from public.bot_orders where order_id in (select id from o); -- local data may link these orders to Pillow

update public.orders set order_type = 'delivery', customer_id = (select id from c order by id limit 1) where id = (select id from o order by id limit 1 offset 0);
update public.orders set order_type = 'takeaway', customer_id = (select id from c order by id limit 1) where id = (select id from o order by id limit 1 offset 1);
update public.orders set order_type = 'delivery', customer_id = (select id from c order by id desc limit 1) where id = (select id from o order by id limit 1 offset 2);

select ok(public.messenger_should_notify((select id from o order by id limit 1 offset 0)), 'a bound customer''s delivery gets the Delivered message');
select ok(public.messenger_should_notify((select id from o order by id limit 1 offset 1)), 'a takeaway gets it too (Damian, 2026-12-24)');
select ok(not public.messenger_should_notify((select id from o order by id limit 1 offset 2)), 'not for a customer with no Messenger');
insert into public.bot_orders (psid, status, order_id) values ('PSID-P', 'placed', (select id from o order by id limit 1 offset 3));
select ok(public.messenger_should_notify((select id from o order by id limit 1 offset 3)), 'Pillow''s own orders still get it');
select is(has_function_privilege('authenticated', 'public.messenger_should_notify(uuid)', 'execute'), false, 'the app cannot call it');

select * from finish();
rollback;
