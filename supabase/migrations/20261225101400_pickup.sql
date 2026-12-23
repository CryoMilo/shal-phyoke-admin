-- Pickup behaves like a takeaway: "Pickup" on the slip, a status link, Ready, combining (with another pickup),
-- and Order App / Messenger pickups are saved as Pickup. Functions copied whole from their newest migrations.

create or replace function public.table_label(p_type public.order_type, p_table int) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_type = 'dine_in' then 'T-' || coalesce(p_table::text, 'null')  -- old ticket printed T-null
    when p_type = 'takeaway' and p_table is not null then 'TA-T' || p_table
    when p_type = 'takeaway' then 'Takeaway'
    when p_type = 'pickup' then 'Pickup'
    else 'Delivery'
  end
$$;

create or replace function public.order_link(p_order_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_type public.order_type;
  v_token text;
begin
  perform public.require_pos();
  select order_type into v_type from public.orders where id = p_order_id;
  if v_type is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if v_type not in ('takeaway', 'pickup', 'delivery') then
    raise exception 'only takeaway and delivery orders have a status link' using errcode = 'P0001';
  end if;
  insert into public.order_links (order_id) values (p_order_id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = p_order_id;
  return v_token;
end;
$$;

create or replace function public.mark_ready(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type not in ('takeaway', 'pickup', 'delivery') then
    raise exception 'not a takeaway or delivery order' using errcode = 'P0001';
  end if;
  if o.pos_order_status = 'ready' then
    return o;
  end if;
  if o.pos_order_status <> 'pending' then
    raise exception 'order not cooking: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders set pos_order_status = 'ready' where id = p_order_id returning * into o;
  return o;
end;
$$;

create or replace function public.combine_orders(p_source uuid, p_target uuid)
returns public.orders
language plpgsql
security definer
set search_path to ''
as $$
declare
  s public.orders;
  t public.orders;
  v_offset int;
  v_lines uuid[];
  v_note text;
begin
  if not (select public.is_admin()) then
    raise exception 'only admins can combine orders' using errcode = '42501';
  end if;
  if p_source is null or p_target is null or p_source = p_target then
    raise exception 'pick two different orders' using errcode = 'P0001';
  end if;
  -- Lock in id order, so two phones combining the same pair the other way round can't deadlock.
  if p_source < p_target then
    s := public.lock_order_for_pos(p_source);
    t := public.lock_order_for_pos(p_target);
  else
    t := public.lock_order_for_pos(p_target);
    s := public.lock_order_for_pos(p_source);
  end if;

  if s.order_type not in ('takeaway', 'pickup', 'delivery') or t.order_type not in ('takeaway', 'pickup', 'delivery') then
    raise exception 'only takeaway and delivery orders can be combined' using errcode = 'P0001';
  end if;
  if s.order_type <> t.order_type then
    raise exception 'orders of different types (takeaway, pickup, delivery) cannot be combined' using errcode = 'P0001';
  end if;
  if s.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order % is not open', s.order_number using errcode = 'P0001';
  end if;
  if t.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order % is not open', t.order_number using errcode = 'P0001';
  end if;
  if s.payment_status <> t.payment_status or s.payment_method is distinct from t.payment_method then
    raise exception 'paid differently: cannot combine' using errcode = 'P0001';
  end if;
  -- A combined order's status link shows the target, address included: never across customers.
  if (s.customer_id is not null and t.customer_id is not null and s.customer_id <> t.customer_id)
     or lower(nullif(trim(s.customer_name), '')) <> lower(nullif(trim(t.customer_name), '')) then
    raise exception 'orders for different customers cannot be combined' using errcode = 'P0001';
  end if;
  if s.delivery_trip_id is not null and s.delivery_trip_id is distinct from t.delivery_trip_id then
    raise exception 'order % is on a trip of its own', s.order_number using errcode = 'P0001';
  end if;

  select coalesce(max(position), 0) into v_offset from public.order_lines where order_id = t.id;
  update public.order_lines set order_id = t.id, position = position + v_offset
  where order_id = s.id;
  select coalesce(array_agg(id), '{}') into v_lines from public.order_lines where order_id = t.id and position > v_offset;

  insert into public.order_combines (source_id, target_id, source_before, target_notes_before, target_total_before, line_ids, position_offset, combined_by_name)
  values (s.id, t.id, to_jsonb(s), t.notes, t.total_amount, v_lines, v_offset, public.current_actor_name());

  v_note := nullif(trim(s.notes), '');
  update public.orders
  set subtotal = subtotal + s.subtotal,
      discount_amount = discount_amount + s.discount_amount,
      delivery_fee = delivery_fee + s.delivery_fee,
      total_amount = total_amount + s.total_amount,
      notes = case when v_note is null then notes
                   else concat_ws(E'\n', nullif(trim(notes), ''), s.order_number || ': ' || v_note) end
  where id = t.id returning * into t;

  update public.orders
  set subtotal = 0, discount_amount = 0, delivery_fee = 0, total_amount = 0,
      pos_order_status = 'cancelled', combined_into = t.id, cancelled_by_name = public.current_actor_name(),
      delivery_trip_id = null
  where id = s.id;

  if s.delivery_trip_id is not null then
    update public.delivery_trips set order_count = greatest(order_count - 1, 1) where id = s.delivery_trip_id;
  end if;
  return t;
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
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'pickup' end::public.order_type,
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
