-- Settings and the Telegram batch (docs/overhaul/2026-12-19-settings-telegram-design.md).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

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

-- ── Late, then a second nudge, once each; timings from Settings ──
delete from public.app_settings where key = 'telegram';
insert into public.orders (id, order_number, order_type, customer_name, delivery_address, payment_status, created_by_name, created_at) values
  ('7f000000-0000-0000-0000-000000000001', 'ORD-ST-1', 'delivery', 'Old', 'Soi 1', 'unpaid', 'Su Su', now() - interval '61 minutes'),
  ('7f000000-0000-0000-0000-000000000002', 'ORD-ST-2', 'delivery', 'Mid', 'Soi 2', 'unpaid', 'Su Su', now() - interval '41 minutes'),
  ('7f000000-0000-0000-0000-000000000003', 'ORD-ST-3', 'delivery', 'New', 'Soi 3', 'unpaid', 'Su Su', now() - interval '31 minutes');
select public.telegram_watch();
select public.telegram_watch();
select is(pg_temp.sent('late'), 2, 'late at 40 minutes, once each');
select is(pg_temp.sent('late_nudge'), 1, 'the second nudge at 60 minutes, once');
select is(pg_temp.last('late_nudge') ->> 'order_id', '7f000000-0000-0000-0000-000000000001', 'for the order past 60 minutes');
select is(pg_temp.last('late_nudge') -> 'extra' ->> 'minutes', '60', 'saying how long');

insert into public.app_settings (key, value) values ('telegram', '{"lateMinutes": 30, "nudgeMinutes": "x"}');
select public.telegram_watch();
select is(pg_temp.sent('late'), 3, 'a shorter late time from Settings applies');
select is(pg_temp.last('late') -> 'extra' ->> 'minutes', '30', 'and the message says 30');
select is(public.telegram_minutes('nudgeMinutes', 60), 60, 'a timing that is not a number falls back to the default');
update public.orders set pos_order_status = 'cancelled' where id::text like '7f000000-0000-0000-0000-00000000000%';

-- ── Cash counts: gaps and a bag short of small notes ──
insert into public.cash_records (day, kind, change_bag, income, bag_notes, bag_target, created_by_name, created_at) values
  ('2026-12-11', 'opening', 2200, 0, '{"1000":1,"100":12}', 2200, 'Su Su', '2026-12-11 09:00+07');
insert into public.orders (id, order_number, order_type, payment_method, payment_status, pos_order_status, subtotal, total_amount, created_by_name, created_at, paid_at, closed_at) values
  ('7f000000-0000-0000-0000-0000000000c1', 'ORD-ST-C1', 'takeaway', 'cash', 'paid', 'completed', 500, 500, 'Su Su', '2026-12-11 10:00+07', '2026-12-11 10:00+07', '2026-12-11 10:05+07'),
  ('7f000000-0000-0000-0000-0000000000c2', 'ORD-ST-C2', 'takeaway', 'cash', 'paid', 'completed', 300, 300, 'Su Su', '2026-12-11 13:00+07', '2026-12-11 13:00+07', '2026-12-11 13:05+07');
update public.orders set paid_at = created_at where id::text like '7f000000-%' and payment_status = 'paid';
insert into public.cash_records (day, kind, change_bag, income, bag_notes, drawer_notes, bag_target, created_by_name, created_at) values
  ('2026-12-11', 'close', 2200, 450, '{"1000":1,"100":12}', '{"100":4,"50":1}', 2200, 'Su Su', '2026-12-11 12:00+07');
select is(pg_temp.sent('cash_gap'), 0, 'a drawer within the coin margin (−50 of 100) is fine');
select is(pg_temp.sent('bag_low'), 0, 'small notes at ฿1,200 are above the ฿1,000 level');
insert into public.cash_records (day, kind, change_bag, income, bag_notes, drawer_notes, bag_target, created_by_name, created_at) values
  ('2026-12-11', 'close', 2200, 150, '{"1000":1,"100":12}', '{"100":1,"50":1}', 2200, 'Ko Thu', '2026-12-11 18:00+07');
select is(pg_temp.sent('cash_gap'), 1, 'a drawer ฿150 short is a gap');
select is(pg_temp.last('cash_gap') -> 'extra',
  '{"session":"Evening","drawer_counted":150,"drawer_expected":300,"bag_counted":2200,"bag_target":2200,"by":"Ko Thu"}'::jsonb,
  'the evening, counted against expected, the bag and who counted');
insert into public.cash_records (day, kind, change_bag, bag_notes, bag_target, created_by_name, created_at) values
  ('2026-12-11', 'bag_check', 2100, '{"1000":2,"50":2}', 2200, 'Damian', '2026-12-11 19:00+07');
select is(pg_temp.sent('cash_gap'), 1, 'an admin bag check is not a close');
select is(pg_temp.last('bag_low') -> 'extra', '{"small_notes":100,"level":1000,"by":"Damian"}'::jsonb, 'a bag with ฿100 of small notes is low');

-- ── Day report: Bolt and in-house money, failed sends ──
insert into public.delivery_trips (id, employee_id, trip_fee, order_count, created_at)
  select '7f000000-0000-0000-0000-0000000000f1', id, 20, 2, '2026-12-09 12:00+07' from public.employees limit 1;
insert into public.orders (id, order_number, order_type, payment_method, payment_status, pos_order_status, subtotal, delivery_fee, ride_cost, total_amount,
                           delivery_provider, delivery_trip_id, created_by_name, created_at, paid_at, closed_at) values
  ('7f000000-0000-0000-0000-0000000000b1', 'ORD-ST-B1', 'delivery', 'qr', 'paid', 'completed', 100, 50, 80, 150, 'bolt', null, 'Su Su', '2026-12-09 11:00+07', '2026-12-09 11:00+07', '2026-12-09 11:40+07'),
  ('7f000000-0000-0000-0000-0000000000b2', 'ORD-ST-B2', 'delivery', 'qr', 'paid', 'completed', 100, 40, null, 140, 'in_house', '7f000000-0000-0000-0000-0000000000f1', 'Su Su', '2026-12-09 11:00+07', '2026-12-09 11:00+07', '2026-12-09 12:30+07'),
  ('7f000000-0000-0000-0000-0000000000b3', 'ORD-ST-B3', 'delivery', 'cash', 'paid', 'completed', 100, 40, null, 140, 'in_house', '7f000000-0000-0000-0000-0000000000f1', 'Su Su', '2026-12-09 11:10+07', '2026-12-09 11:10+07', '2026-12-09 12:35+07');
update public.orders set paid_at = created_at where id::text like '7f000000-%' and payment_status = 'paid';
insert into public.telegram_failures (kind, bot, chat, error, created_at) values ('ready', 'cocoa', 'admin', 'Bad Request', '2026-12-09 13:00+07');
select is(public.telegram_day_report('2026-12-09') - array['day','sales','cash','qr','refunds','refund_count','deliveries','expenses'],
  '{"bolt_count":1,"bolt_fees":50,"bolt_rides":80,"home_count":2,"home_fees":80,"home_trips":1,"home_paid":20,"missed":1}'::jsonb,
  'Bolt fees against rides, in-house fees against trip pay, one missed alert');

-- ── Weekly summary (week ending Sunday 13 Dec) ──
insert into public.orders (id, order_number, order_type, payment_method, payment_status, pos_order_status, subtotal, total_amount, created_by_name, created_at, paid_at, closed_at) values
  ('7f000000-0000-0000-0000-0000000000e0', 'ORD-ST-E0', 'takeaway', 'cash', 'paid', 'completed', 200, 200, 'Su Su', '2026-12-03 12:00+07', '2026-12-03 12:00+07', '2026-12-03 12:05+07');
update public.orders set paid_at = created_at where id::text like '7f000000-%' and payment_status = 'paid';
insert into public.order_lines (order_id, menu_item_id, kind, position, quantity, unit_price, line_total, name_burmese)
  select '7f000000-0000-0000-0000-0000000000c2', id, 'item', 1, 3, 100, 300, 'မုန့်ဟင်းခါး' from public.menu_items limit 1;
select is((public.telegram_week_report('2026-12-13') ->> 'sales')::numeric, 1230::numeric, 'sales for 7–13 Dec');
select is((public.telegram_week_report('2026-12-13') ->> 'prev_sales')::numeric, 200::numeric, 'against the week before');
select is(public.telegram_week_report('2026-12-13') ->> 'busiest_day', '2026-12-11', 'the busiest day');
select is(public.telegram_week_report('2026-12-13') -> 'top' -> 0, '{"name":"မုန့်ဟင်းခါး","qty":3}'::jsonb, 'the top dish');
select is((public.telegram_week_report('2026-12-13') ->> 'bolt_net')::numeric, -30::numeric, 'Bolt lost ฿30');
select is((public.telegram_week_report('2026-12-13') ->> 'home_net')::numeric, 60::numeric, 'in-house gained ฿60');

-- ── Scheduled messages and tests: admins only ──
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select lives_ok($$insert into public.telegram_scheduled (bot, chat, text, send_at) values ('mint', 'admin', 'admin note', now() + interval '1 day')$$, 'an admin schedules a message');
select lives_ok($$select public.telegram_send_test('{"key":"home_ready","text":"{customer}"}')$$, 'an admin sends a test');
reset role;
update public.telegram_scheduled set sent_at = now() where text = 'admin note';
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
update public.telegram_scheduled set text = 'changed' where text = 'admin note';
reset role;
select is((select count(*)::int from public.telegram_scheduled where text = 'admin note'), 1, 'a sent message cannot be changed');

select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select is((select count(*)::int from public.telegram_scheduled), 0, 'staff cannot see scheduled messages');
select throws_ok($$select public.telegram_send_test('{"bot":"mint","text":"hi"}')$$, '42501', null, 'staff cannot send a test');
select is((select count(*)::int from public.app_settings where key = 'telegram'), 0, 'staff cannot read the Telegram settings');
reset role;
select is(pg_temp.sent('test'), 1, 'one test queued');

select * from finish();
rollback;
