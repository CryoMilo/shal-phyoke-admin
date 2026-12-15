-- Ride cost: what the shop pays for the Bolt/Grab ride, saved with the link (Telegram alerts design, 2026-12-16).
-- Staff see it in the app; get_order_status lists its fields one by one, so the customer's link never shows it.
alter table public.orders add column ride_cost numeric(10,2) check (ride_cost > 0);

drop function public.set_ride_link(uuid, text);
create function public.set_ride_link(p_order_id uuid, p_link text, p_cost numeric) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
  v_link text := nullif(trim(p_link), '');
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if v_link is not null and (v_link !~ '^https://[^\s]+$' or length(v_link) > 500) then
    raise exception 'ride link must be an https link' using errcode = 'P0001';
  end if;
  if v_link is not null and (p_cost is null or p_cost <= 0 or p_cost >= 100000) then
    raise exception 'ride cost must be more than 0' using errcode = 'P0001';
  end if;
  update public.orders set ride_link = v_link, ride_cost = case when v_link is null then null else p_cost end
  where id = p_order_id returning * into o;
  return o;
end;
$$;
revoke execute on function public.set_ride_link(uuid, text, numeric) from public, anon;
grant execute on function public.set_ride_link(uuid, text, numeric) to authenticated;
