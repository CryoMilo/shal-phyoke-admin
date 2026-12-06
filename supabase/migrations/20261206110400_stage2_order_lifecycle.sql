-- Phase 3 stage 2: the order lifecycle as functions (design 5.2). Each locks its order row first,
-- runs in one transaction, and is safe to call twice.

alter table public.orders add column cancel_reason text;

-- Locks and returns an order, after checking the caller may use the POS.
create function public.lock_order_for_pos(p_order_id uuid) returns public.orders
language plpgsql set search_path = '' as $$
declare
  o public.orders;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  return o;
end;
$$;
revoke execute on function public.lock_order_for_pos(uuid) from public, anon, authenticated;

-- Editing a pending order. Payment is changed with pay_order, not here.
create function public.update_order_lines(p_order_id uuid, p jsonb) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status <> 'pending' then
    raise exception 'order not editable: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  perform public.apply_order_fields(p_order_id, p);
  perform public.write_order_lines(p_order_id, p -> 'lines');
  perform public.enqueue_kitchen_ticket(p_order_id);
  select * into o from public.orders where id = p_order_id;
  return o;
end;
$$;

create function public.pay_order(p_order_id uuid, p_method public.payment_method) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if p_method is null or p_method = 'unpaid' then
    raise exception 'payment method must be cash or qr' using errcode = 'P0001';
  end if;
  if o.payment_status = 'paid' then
    if o.payment_method = p_method then
      return o;
    end if;
    raise exception 'order already paid by %', o.payment_method using errcode = 'P0001';
  end if;
  if o.payment_status = 'refunded' or o.pos_order_status = 'cancelled' then
    raise exception 'order is cancelled' using errcode = 'P0001';
  end if;
  update public.orders set payment_status = 'paid', payment_method = p_method where id = p_order_id
  returning * into o;
  return o;
end;
$$;

create function public.complete_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'completed' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  if o.payment_status <> 'paid' then
    raise exception 'order not paid' using errcode = 'P0001';
  end if;
  -- One rule for both screens (plan call 10): a delivery goes with a staff trip or with Bolt.
  if o.order_type = 'delivery' and o.delivery_trip_id is null and o.delivery_provider is distinct from 'bolt' then
    raise exception 'delivery not assigned to a trip or Bolt' using errcode = 'P0001';
  end if;
  update public.orders set pos_order_status = 'completed' where id = p_order_id returning * into o;
  return o;
end;
$$;

create function public.set_out_for_delivery(p_order_id uuid, p_trip_id uuid default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if o.pos_order_status not in ('pending', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders
  set pos_order_status = 'out_for_delivery',
      delivery_trip_id = coalesce(p_trip_id, delivery_trip_id)
  where id = p_order_id returning * into o;
  return o;
end;
$$;

-- Today's "Cancel" and "Refund Bill" in one: a paid order's payment becomes refunded.
create function public.cancel_order(p_order_id uuid, p_reason text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'cancelled' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders
  set pos_order_status = 'cancelled',
      payment_status = case when payment_status = 'paid' then 'refunded'::public.payment_status else payment_status end,
      cancel_reason = nullif(trim(p_reason), '')
  where id = p_order_id returning * into o;
  return o;
end;
$$;

revoke execute on function public.update_order_lines(uuid, jsonb), public.pay_order(uuid, public.payment_method),
  public.complete_order(uuid), public.set_out_for_delivery(uuid, uuid), public.cancel_order(uuid, text) from public, anon;
grant execute on function public.update_order_lines(uuid, jsonb), public.pay_order(uuid, public.payment_method),
  public.complete_order(uuid), public.set_out_for_delivery(uuid, uuid), public.cancel_order(uuid, text) to authenticated;
