-- A returning customer sees their name with Edit in the Order App; approving an Order App order renames the linked
-- customer when the name changed (Damian, 2026-12-23). Both functions copied whole from their newest migrations.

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
      'fulfilment', d.fulfilment, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'pay', d.pay, 'coupon', d.coupon,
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
    'stamps', public.stamp_status(v_psid));
end;
$$;

create or replace function public.bot_place_order(p_draft uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  d public.bot_orders;
  v_customer uuid;
  v_order public.orders;
  v_token text;
  v_first text;
  v_note text;
  v_lines jsonb;
  v_fee numeric;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  select order_number into v_first from public.orders where id = d.addon_to;

  if d.order_id is null then
    -- A coupon only counts if this chat still has one (one placing at a time per chat).
    if d.coupon then
      perform pg_advisory_xact_lock(hashtext('coupon:' || d.psid));
      if coalesce((public.stamp_status(d.psid) ->> 'coupons')::int, 0) < 1 then
        update public.bot_orders set coupon = false where id = d.id returning * into d;
      end if;
    end if;
    select id into v_customer from public.customers where messenger_psid = d.psid;
    if v_customer is null then
      begin
        insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
        values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'), nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
        returning id into v_customer;
      exception when unique_violation then
        -- Someone else already has this name and address (two "Aye Aye"s picking up): tell them apart by the chat.
        insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
        values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' ' || right(d.psid, 4), nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
        returning id into v_customer;
      end;
    else
      if nullif(trim(d.phone), '') is not null then
        update public.customers set phone = trim(d.phone) where id = v_customer and coalesce(phone, '') = '';
      end if;
      -- An Order App order carries the name the customer saw or edited: keep the linked customer in step.
      -- A chat order carries the Facebook name, so it never renames. A name someone else has keeps the old one.
      if d.source = 'page' and nullif(regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g'), '') is not null then
        begin
          update public.customers set name = regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g')
          where id = v_customer and name is distinct from regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g');
        exception when unique_violation then null;
        end;
      end if;
    end if;

    insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method, created_by_name)
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'takeaway' end::public.order_type,
            case when d.pay = 'cod' then 'unpaid' else 'paid' end::public.payment_status,
            case when d.pay = 'cod' then null else 'qr' end::public.payment_method,
            case when d.source = 'page' then 'Pillow' else 'Messenger bot' end)
    on conflict (client_request_id) do nothing
    returning * into v_order;
    if v_order.id is null then
      select * into v_order from public.orders where client_request_id = d.id;
    else
      perform public.apply_order_fields(v_order.id, jsonb_build_object(
        'customer', jsonb_build_object('id', v_customer,
          'name', coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'),
          'phone', nullif(trim(d.phone), ''),
          'delivery_address', case when d.fulfilment = 'delivery' then d.address end)));
      -- Lines the shop marked sold out stay off the order.
      v_lines := (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
                  where not d.sold_out @> to_jsonb(i.ordinality - 1));
      v_fee := case when d.addon_to is not null then 0 else coalesce(d.fee, 0) end;
      perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee));
      if d.coupon or coalesce(d.discount, 0) > 0 then
        -- The coupon plus the admin's discount on the request, never more than the food.
        select * into v_order from public.orders where id = v_order.id;
        perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee,
          'discount_amount', least(v_order.subtotal,
            case when d.coupon then (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page') else 0 end
            + coalesce(d.discount, 0))));
      end if;
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end,
                                         case when d.coupon then 'Stamp coupon' end,
                                         case when coalesce(d.discount, 0) > 0 then 'Discount ฿' || trim(to_char(d.discount, 'FM999990.##')) end,
                                         nullif(trim(d.notes), '')), '');
      if v_note is not null then
        update public.orders set notes = v_note where id = v_order.id returning * into v_order;
      end if;
      perform public.enqueue_kitchen_ticket(v_order.id, false);
    end if;
    update public.bot_orders set order_id = v_order.id, status = 'placed', updated_at = now() where id = d.id;
    delete from public.stock_holds where draft_id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token,
                            'addon_to_number', v_first);
end;
$$;

revoke execute on function public.bot_place_order(uuid) from public, anon, authenticated;
grant execute on function public.bot_place_order(uuid) to service_role;
