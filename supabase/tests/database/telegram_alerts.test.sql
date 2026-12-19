-- Telegram alerts: what the database queues for the telegram server function (docs/overhaul/2026-12-15-telegram-alerts-design.md).
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

-- What the function would receive, by kind.
create function pg_temp.sent(k text) returns int language sql as $$
  select count(*)::int from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = k;
$$;
create function pg_temp.last(k text) returns jsonb language sql as $$
  select convert_from(body, 'utf8')::jsonb from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = k order by id desc limit 1;
$$;
create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

insert into public.orders (id, order_number, order_type, table_number, customer_name, delivery_address, payment_method, payment_status, created_by_name, created_at) values
  ('7e000000-0000-0000-0000-000000000001', 'ORD-TG-1', 'delivery', null, 'Ko Aung', 'Soi 24', 'cash', 'paid', 'Su Su', now()),
  ('7e000000-0000-0000-0000-000000000002', 'ORD-TG-2', 'dine_in', '4', null, null, 'cash', 'paid', 'Su Su', now()),
  ('7e000000-0000-0000-0000-000000000003', 'ORD-TG-3', 'takeaway', null, null, null, 'qr', 'paid', 'Su Su', now()),
  ('7e000000-0000-0000-0000-000000000004', 'ORD-TG-4', 'delivery', null, 'Late', 'Soi 9', null, 'unpaid', 'Su Su', now() - interval '41 minutes'),
  ('7e000000-0000-0000-0000-000000000005', 'ORD-TG-5', 'delivery', null, 'Fine', 'Soi 9', null, 'unpaid', 'Su Su', now() - interval '39 minutes');
insert into storage.objects (bucket_id, name) values
  ('refund-photos', '7e000000-0000-0000-0000-000000000002/a.jpg');

-- The Bolt link: added, updated (cost), removed.
update public.orders set ride_link = 'https://bolt.eu/r/1', ride_cost = 79 where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.last('ride_link') -> 'extra' ->> 'change', 'added', 'adding a Bolt link queues "added"');
update public.orders set ride_cost = 85 where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.last('ride_link') -> 'extra' ->> 'change', 'updated', 'changing the cost queues "updated"');
update public.orders set ride_link = null, ride_cost = null where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.last('ride_link') -> 'extra' ->> 'change', 'removed', 'clearing the link queues "removed"');

-- Ready and out, for deliveries only.
update public.orders set pos_order_status = 'ready' where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.last('ready') ->> 'order_id', '7e000000-0000-0000-0000-000000000001', 'a delivery marked ready is queued');
update public.orders set pos_order_status = 'out_for_delivery' where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.sent('out'), 1, 'a delivery going out is queued');
update public.orders set pos_order_status = 'ready' where id = '7e000000-0000-0000-0000-000000000002';
select is(pg_temp.sent('ready'), 1, 'a dine-in order marked ready queues nothing');

-- Proof photos: each new photo, not a removal.
update public.orders set proof_path = '7e000000-0000-0000-0000-000000000001/p1.jpg' where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.sent('proof'), 1, 'a proof photo is queued');
update public.orders set proof_path = '7e000000-0000-0000-0000-000000000001/p2.jpg' where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.sent('proof'), 2, 'a replaced photo is queued again');
update public.orders set proof_path = null where id = '7e000000-0000-0000-0000-000000000001';
select is(pg_temp.sent('proof'), 2, 'removing the photo queues nothing');

-- Refunds by staff only.
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.cancel_order('7e000000-0000-0000-0000-000000000002', 'customer left', '7e000000-0000-0000-0000-000000000002/a.jpg');
reset role;
select is(pg_temp.last('refund') ->> 'order_id', '7e000000-0000-0000-0000-000000000002', 'a staff refund is queued');
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select public.cancel_order('7e000000-0000-0000-0000-000000000003', 'wrong order');
reset role;
select is(pg_temp.sent('refund'), 1, 'an admin refund queues nothing');

-- Payment switched: by staff only (Mint's message says "someone from staff").
set local role authenticated;
select pg_temp.as_app('{"role":"admin"}');
select public.change_payment_method('7e000000-0000-0000-0000-000000000001', 'qr');
reset role;
select is(pg_temp.sent('payment'), 0, 'an admin switching payment queues nothing');
set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select public.change_payment_method('7e000000-0000-0000-0000-000000000001', 'cash');
reset role;
select is(pg_temp.last('payment') -> 'extra' ->> 'from', 'qr', 'a staff payment switch is queued with where it came from');
select is((select max(timeout_milliseconds) from net.http_request_queue), 30000, 'the function gets 30 seconds to answer');

-- The watch: late deliveries once; the printer down once, then back.
select public.telegram_watch();
select is(pg_temp.last('late') ->> 'order_id', '7e000000-0000-0000-0000-000000000004', 'a delivery not out after 40 minutes is queued');
select public.telegram_watch();
select is(pg_temp.sent('late'), 1, 'once per order, and not for one at 39 minutes');
insert into public.print_jobs (id, order_no, items, status, created_at) values
  ('7e000000-0000-0000-0000-0000000000a1', 'ORD-TG-1', '[]', 'pending', now() - interval '3 minutes');
select public.telegram_watch();
select is((pg_temp.last('printer_down') -> 'extra' ->> 'waiting')::int, 1, 'a ticket stuck over 2 minutes: printer down');
select public.telegram_watch();
select is(pg_temp.sent('printer_down'), 1, 'one alert per outage');
update public.print_jobs set status = 'done' where id = '7e000000-0000-0000-0000-0000000000a1';
select public.telegram_watch();
select is(pg_temp.sent('printer_back'), 1, 'the queue cleared: printer back');

-- The day report.
insert into public.orders (id, order_number, order_type, table_number, payment_method, payment_status, pos_order_status, subtotal, total_amount, created_by_name, created_at, closed_at) values
  ('7e000000-0000-0000-0000-0000000000d1', 'ORD-TG-D1', 'takeaway', null, 'cash', 'paid', 'completed', 100, 100, 'Su Su', '2026-12-10 12:00+07', '2026-12-10 12:30+07'),
  ('7e000000-0000-0000-0000-0000000000d2', 'ORD-TG-D2', 'delivery', null, 'qr', 'paid', 'completed', 200, 200, 'Su Su', '2026-12-10 13:00+07', '2026-12-10 13:40+07'),
  ('7e000000-0000-0000-0000-0000000000d3', 'ORD-TG-D3', 'takeaway', null, 'cash', 'refunded', 'cancelled', 50, 50, 'Su Su', '2026-12-10 14:00+07', '2026-12-10 14:10+07');
update public.orders set paid_at = created_at where id::text like '7e000000-0000-0000-0000-0000000000d%';
insert into public.daily_expenses (date, amount) values ('2026-12-10', 30);
select is(public.telegram_day_report('2026-12-10'),
  '{"day":"2026-12-10","sales":300,"cash":100,"qr":200,"refunds":50,"refund_count":1,"deliveries":1,"expenses":30,"bolt_count":0,"bolt_fees":0,"bolt_rides":0,"home_count":0,"home_fees":0,"home_trips":0,"home_paid":0,"missed":0}'::jsonb,
  'the day report adds up the day');

-- No secrets: the change still goes through, nothing is queued.
delete from vault.secrets where name = 'telegram_secret';
select lives_ok($$update public.orders set pos_order_status = 'ready' where id = '7e000000-0000-0000-0000-000000000005'$$, 'without secrets the order still changes');
select is(pg_temp.sent('ready'), 1, 'and nothing is queued');

select ok(not has_function_privilege('authenticated', 'public.telegram_post(text, uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.telegram_watch()', 'execute')
  and not has_function_privilege('authenticated', 'public.telegram_day_report(date)', 'execute'), 'app accounts cannot call the alert functions');

select * from finish();
rollback;
