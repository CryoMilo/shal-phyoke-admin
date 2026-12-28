-- stock_sold as one query (2026-12-28): the same answers as asking per dish sold, for every kind of order and item.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.shared_items (id, name_burmese, name_english, counted) values
  ('5d000000-0000-0000-0000-0000000000a1', 'S1', 'Zz counted', true), ('5d000000-0000-0000-0000-0000000000a2', 'S2', 'Zz not counted', false);
insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('5d000000-0000-0000-0000-0000000000d1', 'D1', 'Uses S1 twice', 10, 'Rice', true),
  ('5d000000-0000-0000-0000-0000000000d2', 'D2', 'Counted itself', 10, 'Rice', true),
  ('5d000000-0000-0000-0000-0000000000d3', 'D3', 'Never counted', 10, 'Rice', false),
  ('5d000000-0000-0000-0000-0000000000d4', 'D4', 'Uses S1 once', 10, 'Rice', false),
  ('5d000000-0000-0000-0000-0000000000d5', 'D5', 'Its shared item is not counted', 10, 'Rice', true);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id, uses) values
  ('5d000000-0000-0000-0000-0000000000d1', '5d000000-0000-0000-0000-0000000000a1', 2),
  ('5d000000-0000-0000-0000-0000000000d4', '5d000000-0000-0000-0000-0000000000a1', 1),
  ('5d000000-0000-0000-0000-0000000000d5', '5d000000-0000-0000-0000-0000000000a2', 1);
-- 1 open, 2 cancelled, 3 combined into 1, 4 combined into the cancelled 2, 5 sold before the count.
insert into public.orders (id, order_number, order_type, pos_order_status, combined_into) values
  ('5d000000-0000-0000-0000-000000000001', 'x', 'takeaway', 'pending', null),
  ('5d000000-0000-0000-0000-000000000002', 'x', 'takeaway', 'cancelled', null),
  ('5d000000-0000-0000-0000-000000000003', 'x', 'takeaway', 'cancelled', '5d000000-0000-0000-0000-000000000001'),
  ('5d000000-0000-0000-0000-000000000004', 'x', 'takeaway', 'cancelled', '5d000000-0000-0000-0000-000000000002'),
  ('5d000000-0000-0000-0000-000000000005', 'x', 'takeaway', 'completed', null);
insert into public.stock_moves (order_id, menu_item_id, qty, at)
select o.id, m.id, 3, case when o.id = '5d000000-0000-0000-0000-000000000005' then now() - interval '2 hours' else now() end
from public.orders o cross join public.menu_items m where o.id::text like '5d000000-%' and m.id::text like '5d000000-%';
-- A dish taken off an order again.
insert into public.stock_moves (order_id, menu_item_id, qty) values ('5d000000-0000-0000-0000-000000000001', '5d000000-0000-0000-0000-0000000000d4', -1);

create function pg_temp.sold(k text, id text, since interval) returns int language sql as $$
  select public.stock_sold(k, ('5d000000-0000-0000-0000-0000000000' || id)::uuid, now() - since) $$;
select is(pg_temp.sold('shared', 'a1', '1 hour'), 17, 'a shared item: every dish by what it uses, combined orders in, cancelled out, a removed dish back');
select is(pg_temp.sold('shared', 'a1', '3 hours'), 26, 'from an earlier time: the older sale too');
select is(pg_temp.sold('dish', 'd2', '1 hour'), 6, 'a dish counted by itself');
select is(pg_temp.sold('dish', 'd1', '1 hour'), 0, 'a dish with a counted shared item is counted there, not here');
select is(pg_temp.sold('dish', 'd3', '1 hour'), 0, 'a dish without the stock check is not counted');
select is(pg_temp.sold('dish', 'd5', '1 hour'), 6, 'a shared item that is not counted leaves the dish to itself');
select is(pg_temp.sold('shared', 'a2', '1 hour'), 0, 'and counts nothing');
select is(pg_temp.sold('shared', 'a1', '-1 hour'), 0, 'nothing sold: 0, not null');

-- The rule for what a dish uses also lives in stock_sources: both must say the same for every item.
select is((select count(*)::int from (select 'shared' as kind, id from public.shared_items union all select 'dish', id from public.menu_items) i
  cross join (values (now() - interval '1 hour'), (now() - interval '10 years')) s(since)
  where public.stock_sold(i.kind, i.id, s.since) is distinct from (
    select coalesce(sum(m.qty * ss.uses), 0)::int from public.stock_moves m cross join lateral public.stock_sources(m.menu_item_id) ss
    where m.at >= s.since and ss.kind = i.kind and ss.source_id = i.id and public.stock_order_live(m.order_id))), 0, 'every item: the same as asking stock_sources per dish sold');

select * from finish();
rollback;
