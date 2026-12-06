-- Phase 3 stage 2: delivery trips in one transaction each, replacing the separate browser writes in
-- deliveryTripStore (design 5.2), so a trip is never left without its orders or the reverse.
-- Field values are the ones the store writes today.

create function public.require_pos() returns void
language plpgsql set search_path = '' as $$
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.require_pos() from public, anon, authenticated;

create function public.create_staff_trip(p_employee_id uuid, p_order_ids uuid[], p_trip_fee numeric default 20,
                                         p_notes text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_trip uuid;
begin
  perform public.require_pos();
  if p_order_ids is null or cardinality(p_order_ids) = 0 then
    raise exception 'a trip needs at least one order' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.orders where id = any(p_order_ids) and order_type <> 'delivery') then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  insert into public.delivery_trips (employee_id, trip_fee, order_count, notes)
  values (p_employee_id, coalesce(nullif(p_trip_fee, 0), 20), cardinality(p_order_ids), nullif(trim(p_notes), ''))
  returning id into v_trip;
  update public.orders
  set delivery_trip_id = v_trip, delivery_provider = 'in_house', delivery_fee_paid = true
  where id = any(p_order_ids);
  return v_trip;
end;
$$;

create function public.mark_bolt(p_order_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_pos();
  update public.orders
  set delivery_provider = 'bolt', delivery_trip_id = null, delivery_fee_paid = true
  where id = any(p_order_ids);
end;
$$;

create function public.unmark_bolt(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_pos();
  update public.orders
  set delivery_provider = null, delivery_trip_id = null, delivery_fee_paid = false
  where id = p_order_id;
end;
$$;

create function public.delete_trip(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_pos();
  update public.orders
  set delivery_trip_id = null, delivery_fee_paid = false, delivery_provider = null
  where delivery_trip_id = p_trip_id;
  delete from public.delivery_trips where id = p_trip_id;
end;
$$;

create function public.transfer_trip(p_trip_id uuid, p_employee_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_pos();
  update public.delivery_trips set employee_id = p_employee_id where id = p_trip_id;
end;
$$;

-- Kept for POS accounts as today (plan call 9): clears every trip.
create function public.reset_all_trips() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_pos();
  update public.orders
  set delivery_trip_id = null, delivery_fee_paid = false, delivery_provider = null
  where delivery_trip_id is not null;
  delete from public.delivery_trips where true;
end;
$$;

revoke execute on function public.create_staff_trip(uuid, uuid[], numeric, text), public.mark_bolt(uuid[]),
  public.unmark_bolt(uuid), public.delete_trip(uuid), public.transfer_trip(uuid, uuid), public.reset_all_trips()
  from public, anon;
grant execute on function public.create_staff_trip(uuid, uuid[], numeric, text), public.mark_bolt(uuid[]),
  public.unmark_bolt(uuid), public.delete_trip(uuid), public.transfer_trip(uuid, uuid), public.reset_all_trips()
  to authenticated;
