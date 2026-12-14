-- Phase 3 stage 1: order numbers from a per-day counter (database review finding 1).
-- The old trigger read substring(order_number from 16), only the last digit, so every order after
-- the 9th of a day became …-010. It also used the UTC date and raced between tablets.

create table public.order_counters (
  day date primary key,
  last_number int not null check (last_number > 0)
);
alter table public.order_counters enable row level security;
revoke all on table public.order_counters from public, anon, authenticated;

create function public.next_order_number(p_day date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  -- The row lock taken by the upsert serialises tablets saving at the same moment.
  insert into public.order_counters as c (day, last_number) values (p_day, 1)
  on conflict (day) do update set last_number = c.last_number + 1
  returning c.last_number into n;
  return 'ORD-' || to_char(p_day, 'YYYYMMDD') || '-' || lpad(n::text, greatest(3, length(n::text)), '0');
end;
$$;
revoke execute on function public.next_order_number(date) from public, anon, authenticated;

create or replace function public.set_order_number() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.order_number := public.next_order_number((coalesce(new.created_at, now()) at time zone 'Asia/Bangkok')::date);
  return new;
end;
$$;
revoke execute on function public.set_order_number() from public, anon, authenticated;

-- Carry on from today's highest number so the shop doesn't restart at -001 mid-day.
insert into public.order_counters (day, last_number)
select (created_at at time zone 'Asia/Bangkok')::date, max(split_part(order_number, '-', 3)::int)
from public.orders
where order_number ~ '^ORD-\d{8}-\d+$'
  and (created_at at time zone 'Asia/Bangkok')::date >= (now() at time zone 'Asia/Bangkok')::date
group by 1;

-- Unique from this migration on. Older rows keep their duplicates as history.
-- The cut-over is the moment this runs, written into the index as a constant.
do $$
begin
  execute format(
    'create unique index orders_order_number_unique on public.orders (order_number) where created_at >= %L::timestamptz',
    now());
end;
$$;
