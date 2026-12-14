-- Count by note (docs/overhaul/2026-12-13-cash-count-design.md). Staff count the change bag and the
-- drawer note by note; the database works out the totals. The bag is checked against a fixed amount
-- (copied onto each count), the drawer against the session's cash from ฿0. Admins can count the bag
-- themselves at any time. Staff must give a reason to refund a paid order.

-- ── Notes on each count, the bag amount at the time, and admin bag checks ──
alter table public.cash_records
  add column drawer_notes jsonb,
  add column bag_notes jsonb,
  add column bag_target numeric(10,2) check (bag_target >= 0);
alter table public.cash_records drop constraint cash_records_kind_check;
alter table public.cash_records add constraint cash_records_kind_check
  check (kind in ('opening', 'close', 'refill', 'bag_check'));
alter table public.cash_records drop constraint cash_records_check1;
alter table public.cash_records add constraint cash_records_counts_check check (
  kind = 'refill'
  or (kind = 'bag_check' and change_bag is not null and bag_notes is not null)
  or (kind in ('opening', 'close') and change_bag is not null and income is not null));

-- Total of a note count like {"1000": 2, "100": 3}. Only real notes, whole numbers 0–999.
create function public.cash_notes_total(p_notes jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  v_total numeric := 0;
  r record;
begin
  if p_notes is null then
    return null;
  end if;
  if jsonb_typeof(p_notes) <> 'object' then
    raise exception 'count each note as a whole number' using errcode = 'P0001';
  end if;
  for r in select key, value from jsonb_each(p_notes) loop
    if r.key not in ('1000', '500', '100', '50', '20')
       or jsonb_typeof(r.value) <> 'number'
       or r.value::numeric <> trunc(r.value::numeric)
       or r.value::numeric not between 0 and 999 then
      raise exception 'count each note as a whole number' using errcode = 'P0001';
    end if;
    v_total := v_total + r.key::numeric * r.value::numeric;
  end loop;
  return v_total;
end;
$$;

-- ── Cash settings: the bag's fixed amount, the coin margin, the small-notes warning level ──
insert into public.app_settings (key, value)
values ('cash_settings', '{"bagAmount": 2200, "coinMargin": 100, "smallNotesLevel": 1000}')
on conflict (key) do nothing;

create function public.cash_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"bagAmount": 2200, "coinMargin": 100, "smallNotesLevel": 1000}'::jsonb
         || coalesce((select value from public.app_settings where key = 'cash_settings'), '{}'::jsonb);
$$;
revoke execute on function public.cash_settings() from public, anon;
grant execute on function public.cash_settings() to authenticated;

-- ── Counts by note. Same rules as before: one count at a time, one opening, two closes, a repeated close ignored. ──
drop function public.record_cash_count(text, numeric, numeric);
create function public.record_cash_count(p_kind text, p_drawer_notes jsonb, p_bag_notes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_step jsonb;
  v_id uuid;
  v_bag numeric := public.cash_notes_total(p_bag_notes);
  v_drawer numeric := public.cash_notes_total(p_drawer_notes);
begin
  perform pg_advisory_xact_lock(hashtext('record_cash_count'));
  v_step := public.cash_next_step();
  if p_kind not in ('opening', 'close') then
    raise exception 'unknown count' using errcode = 'P0001';
  end if;
  if v_bag is null or (p_kind = 'close' and v_drawer is null) then
    raise exception 'count both the drawer and the bag' using errcode = 'P0001';
  end if;
  if p_kind = 'opening' and v_step ->> 'next' <> 'opening' then
    raise exception 'today''s opening count is already in' using errcode = 'P0001';
  end if;
  if p_kind = 'close' and v_step ->> 'next' = 'done' then
    raise exception 'both sessions are already closed' using errcode = 'P0001';
  end if;
  -- The same notes again within 5 minutes is the same close sent twice (a lost reply, a second tap):
  -- answer as saved. Different notes are the next session's close, however soon.
  if p_kind = 'close' and exists (
    select 1 from public.cash_records r
    where r.kind = 'close' and r.created_at > now() - interval '5 minutes'
      and r.drawer_notes = p_drawer_notes and r.bag_notes = p_bag_notes) then
    return;
  end if;
  -- The drawer is empty at opening: everything is rolled at the evening close.
  insert into public.cash_records (kind, change_bag, income, bag_notes, drawer_notes, bag_target)
  values (p_kind, v_bag, coalesce(v_drawer, 0), p_bag_notes, case when p_kind = 'close' then p_drawer_notes end,
          (public.cash_settings() ->> 'bagAmount')::numeric)
  returning id into v_id;
  if p_kind = 'close' then
    perform public.queue_cash_slip(v_id, case when (v_step ->> 'closes')::int = 0 then 'Morning close' else 'Evening close' end);
  end if;
end;
$$;
revoke execute on function public.record_cash_count(text, jsonb, jsonb) from public, anon;
grant execute on function public.record_cash_count(text, jsonb, jsonb) to authenticated;

-- An admin's own count of the bag. No slip, and it doesn't move the day's counts on.
create function public.record_bag_check(p_bag_notes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_bag numeric := public.cash_notes_total(p_bag_notes);
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_bag is null then
    raise exception 'count the bag' using errcode = 'P0001';
  end if;
  insert into public.cash_records (kind, change_bag, bag_notes, bag_target)
  values ('bag_check', v_bag, p_bag_notes, (public.cash_settings() ->> 'bagAmount')::numeric);
end;
$$;
revoke execute on function public.record_bag_check(jsonb) from public, anon;
grant execute on function public.record_bag_check(jsonb) to authenticated;

-- ── Refunds: staff refunding a paid order must say why. Unpaid cancels and admins are as before. ──
create or replace function public.cancel_order(p_order_id uuid, p_reason text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'cancelled' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  if o.payment_status = 'paid' and nullif(trim(p_reason), '') is null and not (select public.is_admin()) then
    raise exception 'give a reason for the refund' using errcode = 'P0001';
  end if;
  update public.orders
  set pos_order_status = 'cancelled',
      payment_status = case when payment_status = 'paid' then 'refunded'::public.payment_status else payment_status end,
      cancel_reason = nullif(trim(p_reason), '')
  where id = p_order_id returning * into o;
  return o;
end;
$$;
