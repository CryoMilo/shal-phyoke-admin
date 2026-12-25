-- Stock counts: a remaining number on the shared item (or the dish when it has none), lowered by orders, held 5 minutes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- Pal Ei Kyar uses 2 of Ei Kyar Kway; the topping uses 1. Ohn No is a stock-check dish with no shared item.
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('f9000000-0000-0000-0000-000000000001', 'ပဲအီကြာ', 'Pal Ei Kyar', 40, 'Snack', true),
  ('f9000000-0000-0000-0000-000000000002', 'အီကြာကွေး topping', 'Ei Kyar topping', 10, 'Extra', false),
  ('f9000000-0000-0000-0000-000000000003', 'အုန်းနို့', 'Ohn No', 60, 'Noodles', true),
  ('f9000000-0000-0000-0000-000000000004', 'မုန့်ဟင်းခါး', 'Mohinga', 59, 'Noodles', false);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('f9000000-0000-0000-0000-000000000004', 'f9000000-0000-0000-0000-000000000002', 10);
insert into public.shared_items (id, name_burmese, name_english, counted) values ('5b000000-0000-0000-0000-000000000001', 'အီကြာကွေး', 'Ei Kyar Kway', true);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('f9000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-000000000001', 2),
  ('f9000000-0000-0000-0000-000000000002', '5b000000-0000-0000-0000-000000000001', 1);
insert into public.bot_orders (id, psid) values ('d9000000-0000-0000-0000-000000000001', 'psid-stock-a');

create function pg_temp.order_of(p_id uuid, p_at timestamptz) returns uuid language sql as $$
  insert into public.orders (id, order_number, client_request_id, order_type, payment_status, created_by_name, created_at)
  values (p_id, 'pending', p_id, 'takeaway', 'unpaid', 'test', p_at) returning id;
$$;
create function pg_temp.line(p_order uuid, p_item uuid, p_qty int, p_parent uuid default null, p_id uuid default gen_random_uuid()) returns uuid language sql as $$
  insert into public.order_lines (id, order_id, parent_line_id, menu_item_id, kind, position, quantity, unit_price, line_total, name_burmese)
  values (p_id, p_order, p_parent, p_item, case when p_parent is null then 'item' else 'extra' end,
          (select count(*) + 1 from public.order_lines where order_id = p_order and parent_line_id is not distinct from p_parent), p_qty, 0, 0, 'x');
  -- what write_order_lines adds to the ledger
  insert into public.stock_moves (order_id, menu_item_id, qty, at)
  select p_order, p_item, p_qty * coalesce((select quantity from public.order_lines where id = p_parent), 1), created_at from public.orders where id = p_order;
  select p_id;
$$;
create function pg_temp.left_of(p_id uuid, p_draft uuid default null) returns int language sql as $$
  select "left" from public.stock_left(p_draft) where source_id = p_id;
$$;

select has_column('public', 'menu_item_shared_items', 'uses', 'each link says how many it uses');

select public.set_stock('shared', '5b000000-0000-0000-0000-000000000001', 5);
select pg_temp.order_of('09000000-0000-0000-0000-000000000001', now());
select pg_temp.line('09000000-0000-0000-0000-000000000001', 'f9000000-0000-0000-0000-000000000001', 2);
select is(pg_temp.left_of('5b000000-0000-0000-0000-000000000001'), 1, 'count on shared item when dish has one');

select public.set_stock('dish', 'f9000000-0000-0000-0000-000000000003', 3);
select pg_temp.line('09000000-0000-0000-0000-000000000001', 'f9000000-0000-0000-0000-000000000003', 1);
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), 2, 'count on dish without shared item');

-- A topping (extra) under a mohinga ×2 uses 2 of the shared item.
select public.set_stock('shared', '5b000000-0000-0000-0000-000000000001', 10);
select pg_temp.order_of('09000000-0000-0000-0000-000000000002', now());
select pg_temp.line('09000000-0000-0000-0000-000000000002', 'f9000000-0000-0000-0000-000000000004', 2, null, '19000000-0000-0000-0000-000000000001');
select pg_temp.line('09000000-0000-0000-0000-000000000002', 'f9000000-0000-0000-0000-000000000002', 1, '19000000-0000-0000-0000-000000000001');
select is(pg_temp.left_of('5b000000-0000-0000-0000-000000000001'), 4, 'topping counts on shared item (10 − 4 Pal Ei Kyar − 2 topping)');

update public.orders set pos_order_status = 'cancelled' where id = '09000000-0000-0000-0000-000000000002';
select is(pg_temp.left_of('5b000000-0000-0000-0000-000000000001'), 6, 'cancelled orders give it back');

select pg_temp.order_of('09000000-0000-0000-0000-000000000003', now() - interval '1 hour');
select pg_temp.line('09000000-0000-0000-0000-000000000003', 'f9000000-0000-0000-0000-000000000003', 1);
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), 2, 'orders before the count do not count');

-- One transaction has one now(): move the earlier orders back so the new counts start clean.
update public.orders set created_at = now() - interval '2 hours' where id::text like '09000000-%';
update public.stock_moves set at = now() - interval '2 hours';
-- Food is kept for an app order from Approve on; a count keeps nothing.
select public.set_stock('dish', 'f9000000-0000-0000-0000-000000000003', 3);
select public.hold_stock('d9000000-0000-0000-0000-000000000001', '[{"kind":"dish","source_id":"f9000000-0000-0000-0000-000000000003","qty":3}]', 5);
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), 0, 'hold blocks others');
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003', 'd9000000-0000-0000-0000-000000000001'), 3, 'the holder still sees it');
select ok((select held_until > now() + interval '4 minutes' from public.stock_left(null) where source_id = 'f9000000-0000-0000-0000-000000000003'), 'held for 5 minutes');

update public.stock_holds set until = now() - interval '1 minute';
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), 3, 'lapsed hold frees it');

select public.set_stock('dish', 'f9000000-0000-0000-0000-000000000003', 1);
select pg_temp.order_of('09000000-0000-0000-0000-000000000004', now());
select pg_temp.line('09000000-0000-0000-0000-000000000004', 'f9000000-0000-0000-0000-000000000003', 2);
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), 0, 'left never below zero');

select public.set_stock('dish', 'f9000000-0000-0000-0000-000000000003', null);
select is(pg_temp.left_of('f9000000-0000-0000-0000-000000000003'), null, 'null count clears');

set local role authenticated;
select pg_temp.as_app('{"role": "staff"}');
select lives_ok($$ select public.set_stock('dish', 'f9000000-0000-0000-0000-000000000003', 2) $$, 'staff can set stock');
reset role;
select set_config('request.jwt.claims', '', true);

-- The 07:00 job clears every count and hold.
select public.set_stock('shared', '5b000000-0000-0000-0000-000000000001', 4);
select public.hold_stock('d9000000-0000-0000-0000-000000000001', '[{"kind":"shared","source_id":"5b000000-0000-0000-0000-000000000001","qty":2}]', 5);
do $$ begin execute (select command from cron.job where jobname = 'activate-menu-items-daily'); end $$;
select is((select count(*)::int from public.stock_left(null)) + (select count(*)::int from public.stock_holds), 0, 'daily job clears counts');

select * from finish();
rollback;
