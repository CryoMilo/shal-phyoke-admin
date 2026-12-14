-- Phase 3 stage 1: order numbers come from a per-day counter on the Bangkok date.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select is(public.next_order_number('2026-12-07'), 'ORD-20261207-001', 'first number of the day');
select is(public.next_order_number('2026-12-07'), 'ORD-20261207-002', 'second number of the day');

select public.next_order_number('2026-12-07') from generate_series(3, 9);
select is(public.next_order_number('2026-12-07'), 'ORD-20261207-010', '10th number');
select is(public.next_order_number('2026-12-07'), 'ORD-20261207-011', '11th number (the old bug repeated -010)');

update public.order_counters set last_number = 999 where day = '2026-12-07';
select is(public.next_order_number('2026-12-07'), 'ORD-20261207-1000', 'never truncated past 999');

insert into public.orders (id, order_number, created_at)
values ('cccccccc-0000-0000-0000-000000000001', 'x', '2026-12-07 17:30+00');
select matches((select order_number from public.orders where id = 'cccccccc-0000-0000-0000-000000000001'),
  '^ORD-20261208-\d{3,}$', 'Bangkok date, not UTC date');

-- The trigger overwrites order_number on insert, so the duplicate is forced by an update.
-- Both made now: the index only covers orders after the cut-over (when the migration ran).
insert into public.orders (id, order_number) values ('cccccccc-0000-0000-0000-000000000002', 'x'), ('cccccccc-0000-0000-0000-000000000003', 'x');
select throws_ok(
  $$update public.orders set order_number = (select order_number from public.orders where id = 'cccccccc-0000-0000-0000-000000000003')
    where id = 'cccccccc-0000-0000-0000-000000000002'$$,
  '23505', null, 'order numbers are unique from the cut-over on');

select ok(not has_table_privilege('authenticated', 'public.order_counters', 'select'),
  'order_counters is not readable by signed-in users');

select * from finish();
rollback;
