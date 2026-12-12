-- Cash control (docs/overhaul/2026-12-12-cash-control-design.md): when an order was paid, blind cash
-- counts per session, change-bag refills, a log of cash/QR switches, and discounts for admins only.

-- ── When an order was paid: the session a cash sale belongs to ──
alter table public.orders add column paid_at timestamptz;
-- shortcut: old orders get their creation time, close enough for history; only new counts use paid_at.
update public.orders set paid_at = created_at where payment_status in ('paid', 'refunded') and paid_at is null;
create index orders_paid_at on public.orders (paid_at) where paid_at is not null;

create function public.orders_paid_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid') then
    new.paid_at := now();
  elsif new.payment_status = 'unpaid' then
    new.paid_at := null;
  end if;
  return new;
end;
$$;
create trigger orders_paid_at before insert or update of payment_status on public.orders
  for each row execute function public.orders_paid_at();

-- ── Discounts: admins only. Staff edits that keep an admin's discount as it is still pass. ──
create function public.orders_discount_admin_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(new.discount_amount, 0) is distinct from (case when tg_op = 'INSERT' then 0 else coalesce(old.discount_amount, 0) end)
     and auth.uid() is not null and not (select public.is_admin()) then
    raise exception 'only admins can give a discount' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger orders_discount_admin_only before insert or update of discount_amount on public.orders
  for each row execute function public.orders_discount_admin_only();

-- ── Cash records: opening and closing counts (staff, blind) and change-bag refills (admins) ──
create table public.cash_records (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Asia/Bangkok')::date),
  kind text not null check (kind in ('opening', 'close', 'refill')),
  change_bag numeric(10,2) check (change_bag >= 0),
  income numeric(10,2) check (income >= 0),
  amount numeric(10,2) check (amount > 0),
  recount numeric(10,2) check (recount >= 0),
  note text,
  created_by uuid default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now(),
  check ((kind = 'refill') = (amount is not null)),
  check (kind = 'refill' or (change_bag is not null and income is not null))
);
create index cash_records_day on public.cash_records (day, created_at);
alter table public.cash_records enable row level security;
-- Staff never read counts back (the count is blind); they write through record_cash_count.
create policy "cash_records: admin all" on public.cash_records for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.cash_records_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by_name := coalesce(new.created_by_name, public.current_actor_name());
  return new;
end;
$$;
create trigger cash_records_name before insert on public.cash_records
  for each row execute function public.cash_records_name();

-- What the POS should ask next today: an opening count, a close (at most two), or nothing.
create function public.cash_next_step() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Bangkok')::date;
  v_open boolean;
  v_closes int;
  v_last timestamptz;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select bool_or(kind = 'opening'), count(*) filter (where kind = 'close'), max(created_at) filter (where kind = 'close')
    into v_open, v_closes, v_last from public.cash_records where day = v_day;
  return jsonb_build_object(
    'next', case when v_closes >= 2 then 'done' when coalesce(v_open, false) or v_closes > 0 then 'close' else 'opening' end,
    'closes', v_closes,
    'last_close_at', v_last);
end;
$$;

create function public.record_cash_count(p_kind text, p_change_bag numeric, p_income numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_step jsonb := public.cash_next_step();
begin
  if p_kind not in ('opening', 'close') then
    raise exception 'unknown count' using errcode = 'P0001';
  end if;
  if p_change_bag is null or p_income is null or p_change_bag < 0 or p_income < 0 then
    raise exception 'enter both amounts' using errcode = 'P0001';
  end if;
  if p_kind = 'opening' and v_step ->> 'next' <> 'opening' then
    raise exception 'today''s opening count is already in' using errcode = 'P0001';
  end if;
  if p_kind = 'close' and v_step ->> 'next' = 'done' then
    raise exception 'both sessions are already closed' using errcode = 'P0001';
  end if;
  insert into public.cash_records (kind, change_bag, income) values (p_kind, p_change_bag, p_income);
end;
$$;
revoke execute on function public.cash_next_step(), public.record_cash_count(text, numeric, numeric) from public, anon;
grant execute on function public.cash_next_step(), public.record_cash_count(text, numeric, numeric) to authenticated;

-- ── Cash ↔ QR switches, logged. After the session's close count, only admins may switch. ──
create table public.order_payment_changes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_method public.payment_method not null,
  to_method public.payment_method not null,
  changed_by uuid default auth.uid(),
  changed_by_name text,
  created_at timestamptz not null default now()
);
create index order_payment_changes_order on public.order_payment_changes (order_id);
create index order_payment_changes_created on public.order_payment_changes (created_at);
alter table public.order_payment_changes enable row level security;
create policy "order_payment_changes: admin select" on public.order_payment_changes for select to authenticated
  using ((select public.is_admin()));

create function public.change_payment_method(p_order_id uuid, p_method public.payment_method) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if p_method not in ('cash', 'qr') then
    raise exception 'payment method must be cash or qr' using errcode = 'P0001';
  end if;
  if o.payment_status <> 'paid' then
    raise exception 'only a paid order can switch' using errcode = 'P0001';
  end if;
  if o.payment_method = p_method then
    return o;
  end if;
  if not (select public.is_admin()) and exists (
    select 1 from public.cash_records r where r.kind = 'close' and r.created_at >= o.paid_at
  ) then
    raise exception 'that session is closed; ask an admin' using errcode = '42501';
  end if;
  insert into public.order_payment_changes (order_id, from_method, to_method, changed_by_name)
  values (p_order_id, o.payment_method, p_method, public.current_actor_name());
  update public.orders set payment_method = p_method where id = p_order_id returning * into o;
  return o;
end;
$$;
revoke execute on function public.change_payment_method(uuid, public.payment_method) from public, anon;
grant execute on function public.change_payment_method(uuid, public.payment_method) to authenticated;
