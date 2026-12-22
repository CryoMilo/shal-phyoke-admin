-- Order requests in the POS (docs/overhaul/2026-12-22-order-requests-design.md): one approval stage, the admin
-- and staff reads, holds kept until Paid.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.shared_items (id, name_burmese) values ('5a000000-0000-0000-0000-000000000001', 'ကြက်သားဟင်း');
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('fb000000-0000-0000-0000-000000000001', 'ကြက်သားဟင်း ထမင်း', 'Chicken curry rice', 59, 'Rice', true),
  ('fb000000-0000-0000-0000-000000000002', 'Set A', 'Set A', 89, 'Rice', true),
  ('fb000000-0000-0000-0000-000000000003', 'မုန့်ဟင်းခါး', 'Mohinga', 60, 'Noodles', true);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('fb000000-0000-0000-0000-000000000001', '5a000000-0000-0000-0000-000000000001', 1),
  ('fb000000-0000-0000-0000-000000000002', '5a000000-0000-0000-0000-000000000001', 2);

insert into public.bot_orders (id, psid, source, status, messenger_name, fulfilment, address, items, asks, count_with, count_at, stage_at) values
  ('db000000-0000-0000-0000-000000000001', 'psid-req-1', 'page', 'approval_wait', 'Minzayya Secret', 'delivery', 'Somewhere Condo 8F',
   '[{"menu_item_id":"fb000000-0000-0000-0000-000000000001","name":"ကြက်သားဟင်း ထမင်း","quantity":2,"price":59,"note":null,"stock_check":true},
     {"menu_item_id":"fb000000-0000-0000-0000-000000000002","name":"Set A","quantity":1,"price":89,"note":"no onion","stock_check":true,
      "choices":[{"step_id":"5b000000-0000-0000-0000-000000000001","menu_item_id":"fb000000-0000-0000-0000-000000000003"}]}]',
   '[{"kind":"shared","source_id":"5a000000-0000-0000-0000-000000000001","name":"ကြက်သားဟင်း","need":4,"parts":"","numbers":[],"message_id":null,"answer":null}]',
   'staff', now(), now());

select lives_ok($$ insert into public.bot_orders (psid, source, status) values ('psid-req-2', 'page', 'approval_wait') $$, 'approval_wait is a status');
select throws_ok($$ insert into public.bot_orders (psid, source, status) values ('psid-req-1', 'page', 'collecting') $$, '23505', null,
  'a request being approved blocks a second open draft');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'bot_orders'
  and column_name in ('stage_at', 'count_with', 'count_at', 'sounded', 'nudged_at', 'extended', 'ask_cancel', 'approved_by')), 8, 'request clock columns exist');

-- Admins read requests; staff can't (Review Focus 5).
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select is((select r ->> 'fee_needed' from jsonb_array_elements(public.order_requests()) r where r ->> 'id' = 'db000000-0000-0000-0000-000000000001'),
  'true', 'admins read the request; a delivery without a fee needs one');
-- The API runs stable functions read-only, and the quote needs a rolled-back insert (final review, 2026-12-22).
select is((select provolatile from pg_proc where oid = 'public.order_requests()'::regprocedure), 'v'::"char", 'order_requests is not read-only, so its quote works through the API');
select is((select r -> 'lines' from jsonb_array_elements(public.order_requests()) r where r ->> 'id' = 'db000000-0000-0000-0000-000000000001'),
  '[{"name":"ကြက်သားဟင်း ထမင်း","note":null,"total":118,"extras":[],"members":[],"quantity":2},
    {"name":"Set A","note":"no onion","total":89,"extras":[],"members":["မုန့်ဟင်းခါး"],"quantity":1}]'::jsonb,
  'admins read each line with its set choices, note and total, like an order card');
select is(public.stock_checks(), '[]'::jsonb, 'admins see no count while it is with staff');
reset role;

select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select throws_ok($$ select public.order_requests() $$, '42501', null, 'staff cannot read requests');
select is(jsonb_array_length(public.stock_checks() -> 0 -> 'asks'), 1, 'staff see the one dish to count');
select ok(public.stock_checks()::text !~ 'Minzayya|Somewhere|59', 'staff never see the customer, place or prices');
-- A shared item used by two dishes in the request shows both, with their uses (Review Focus 4).
select is((select jsonb_agg(d order by d ->> 'name') from jsonb_array_elements(public.stock_checks() -> 0 -> 'asks' -> 0 -> 'dishes') d),
  '[{"name":"Set A","uses":2},{"name":"ကြက်သားဟင်း ထမင်း","uses":1}]'::jsonb, 'a shared item lists every dish on it');
reset role;

-- Handed over after 2 minutes: the count moves from staff to admins.
update public.bot_orders set count_with = 'admin' where id = 'db000000-0000-0000-0000-000000000001';
select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select is(jsonb_array_length(public.stock_checks()), 1, 'admins read a count handed to them');
reset role;
select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select is(public.stock_checks(), '[]'::jsonb, 'and it leaves the staff list');
reset role;
update public.bot_orders set count_with = 'staff' where id = 'db000000-0000-0000-0000-000000000001';

-- Holds only for counted sources, for the minutes given.
select set_config('request.jwt.claims', '', true);
select public.set_stock('shared', '5a000000-0000-0000-0000-000000000001', 9);
select public.keep_holds('db000000-0000-0000-0000-000000000001',
  '[{"kind":"shared","source_id":"5a000000-0000-0000-0000-000000000001","qty":4},{"kind":"dish","source_id":"fb000000-0000-0000-0000-000000000003","qty":1}]', 20);
select is((select count(*)::int from public.stock_holds where draft_id = 'db000000-0000-0000-0000-000000000001'), 1, 'a hold only where a count exists');
select ok((select until between now() + interval '19 minutes' and now() + interval '21 minutes' from public.stock_holds
           where draft_id = 'db000000-0000-0000-0000-000000000001'), 'held for the minutes given');

select lives_ok($$ insert into public.bot_events (psid, kind) values ('psid-req-1', 'request') $$, 'a request event can be logged');

-- The minute job wakes Pillow's clock once while a request is in a timed stage.
select vault.create_secret('http://example.test', 'project_url');
select vault.create_secret('test-secret', 'telegram_secret');
select lives_ok($$ select public.order_page_timeouts() $$, 'the minute job wakes the request clock');

select * from finish();
rollback;
