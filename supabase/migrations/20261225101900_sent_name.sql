-- The name a request was sent with, for its details card after a stock check (body from 20261225101800, one key added).
create or replace function public.order_page_state(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_psid text := public.order_page_psid(p_token);
  d public.bot_orders;
  v_cust public.customers;
  v_order public.orders;
  v_track text;
begin
  if v_psid is null then
    return null;
  end if;
  select * into d from public.bot_orders where psid = v_psid order by created_at desc limit 1;
  select * into v_cust from public.customers where messenger_psid = v_psid;
  if d.order_id is not null then
    select * into v_order from public.orders where id = d.order_id;
    select token into v_track from public.order_links where order_id = d.order_id;
  end if;
  return jsonb_build_object(
    'draft', case when d.id is null then null else jsonb_build_object(
      'id', d.id, 'status', d.status, 'source', d.source, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'messenger_name', d.messenger_name, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'pay', d.pay, 'coupon', d.coupon, 'given_coupon', d.given_coupon,
      'stock_done', d.stock_done, 'fee_done', d.fee_done, 'wait_started_at', d.wait_started_at, 'slip_at', d.slip_at, 'reminded_at', d.reminded_at, 'notes', d.notes,
      'stage_at', d.stage_at, 'ask_cancel', d.ask_cancel, 'extended', d.extended, 'cancel_reason', d.cancel_reason,
      -- the customer learns who cancelled only as customer / Pillow / shop, never an admin's name
      'cancelled_by', case when d.cancelled_by in ('customer', 'Pillow') then d.cancelled_by when d.cancelled_by is not null then 'shop' end,
      'slip', d.slip_url is not null, 'created_at', d.created_at,
      'hold_until', (select max(h.until) from public.stock_holds h where h.draft_id = d.id and h.until > now()),
      'held', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(s.name_burmese, m.name_burmese), 'qty', h.qty, 'until', h.until)), '[]')
               from public.stock_holds h left join public.shared_items s on h.kind = 'shared' and s.id = h.source_id
               left join public.menu_items m on h.kind = 'dish' and m.id = h.source_id
               where h.draft_id = d.id and h.until > now()),
      'order_number', v_order.order_number, 'track_token', v_track) end,
    'id', d.id,
    'quote', case when d.id is null then null else public.draft_quote(d.id) end,
    -- The linked customer's name, so a returning customer need not type it (Damian, 2026-12-23).
    'name', case when lower(trim(v_cust.name)) in ('', 'messenger customer') then null else trim(v_cust.name) end,
    'saved_place', case when v_cust.id is null then null else jsonb_build_object('address', v_cust.delivery_address, 'phone', v_cust.phone) end,
    'usual_notes', coalesce((
      select jsonb_agg(t) from (
        select p as t from public.orders o cross join lateral unnest(string_to_array(o.notes, ' · ')) p
        where o.customer_id = v_cust.id and o.created_at > now() - interval '90 days'
          and trim(p) <> '' and p <> 'COD' and p !~ '^Add to #'
          and not exists (select 1 from public.app_settings a, jsonb_array_elements(a.value -> 'ticks') k
                          where a.key = 'order_page' and k.value ->> 'my' = p)
        group by p order by max(o.created_at) desc limit 6) x), '[]'),
    'dish_notes', coalesce((
      select jsonb_object_agg(menu_item_id, notes) from (
        select l.menu_item_id, jsonb_agg(distinct trim(l.note)) as notes
        from public.order_lines l join public.orders o on o.id = l.order_id
        where o.customer_id = v_cust.id and l.kind = 'item' and l.note is not null and trim(l.note) <> ''
          and o.created_at > now() - interval '90 days'
        group by l.menu_item_id) x), '{}'),
    'ticks', coalesce((select value -> 'ticks' from public.app_settings where key = 'order_page'), '[]'),
    'stamps', public.stamp_status(v_psid),
    -- Coupons an admin gave this customer, still free to use (app only).
    'given', case when v_cust.id is null then '[]'::jsonb
                  else (select coalesce(jsonb_agg(g - 'given_by'), '[]') from jsonb_array_elements(public.coupons_free(v_cust.id)) g) end);
end;
$$;
