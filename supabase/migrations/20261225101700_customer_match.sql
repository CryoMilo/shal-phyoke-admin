-- Customers are the single source of truth (design 2026-12-24-customer-single-source-design.md).
-- An app request from a chat with no customer looks for old customers with the same name and the same place or
-- phone; an admin links one or picks New customer before Approve. Same-name new customers become "#2", "#3".

alter table public.bot_orders
  add column matches uuid[] not null default '{}',
  add column match_done boolean not null default true;

-- Old customers (no Messenger yet) this request may be: same name as the unique index normalises it, and the same
-- place (the part before the first comma) or the same phone (8+ digits). Newest first, at most 3.
create function public.customer_matches(p_name text, p_address text, p_phone text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id order by x.last_order_at desc nulls last), '{}') from (
    select c.id, c.last_order_at from public.customers c
    where c.messenger_psid is null
      and lower(regexp_replace(c.name, '[^a-zA-Z0-9\u1000-\u109F]', '', 'g'))
          = lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9\u1000-\u109F]', '', 'g'))
      and nullif(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9\u1000-\u109F]', '', 'g'), '') is not null
      and ((nullif(lower(trim(split_part(c.delivery_address, ',', 1))), '') = nullif(lower(trim(split_part(coalesce(p_address, ''), ',', 1))), ''))
        or (length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 8
            and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')))
    order by c.last_order_at desc nulls last
    limit 3) x;
$$;

-- The admin's answer: a listed customer gets this chat (only while it has none), or null = New customer.
create function public.match_decide(p_draft uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.bot_orders;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  if p_customer is not null then
    if not (p_customer = any(d.matches)) then
      raise exception 'not_a_match' using errcode = '22023';
    end if;
    begin
      update public.customers set messenger_psid = d.psid, messenger_name = coalesce(messenger_name, d.messenger_name)
      where id = p_customer and messenger_psid is null;
    exception when unique_violation then
      found := false; -- the chat was put on another customer meanwhile
    end;
    if not found then
      raise exception 'taken' using errcode = 'P0001';
    end if;
  end if;
  update public.bot_orders set match_done = true, updated_at = now() where id = d.id;
end;
$$;

revoke execute on function public.customer_matches(text, text, text), public.match_decide(uuid, uuid) from public, anon, authenticated;
grant execute on function public.customer_matches(text, text, text), public.match_decide(uuid, uuid) to service_role;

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
  v_n int;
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
        -- Someone else already has this name and address (two "Aye Aye"s at Rich Park): "Aye Aye #2", "#3" (2026-12-24).
        for v_n in 2..9 loop
          begin
            insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
            values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' #' || v_n, nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
            returning id into v_customer;
            exit;
          exception when unique_violation then null;
          end;
        end loop;
        -- shortcut: a tenth namesake at one address falls back to the chat's last 4, fine until that ever happens.
        if v_customer is null then
          insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
          values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' ' || right(d.psid, 4), nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
          returning id into v_customer;
        end if;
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

create or replace function public.order_requests() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'status', d.status, 'messenger_name', d.messenger_name, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'fee_done', d.fee_done,
      'fee_needed', d.fulfilment = 'delivery' and d.fee_done is not true, 'stock_done', d.stock_done,
      'asks', d.asks, 'count_with', d.count_with, 'count_at', d.count_at, 'stage_at', d.stage_at,
      'reminded_at', d.reminded_at, 'ask_cancel', d.ask_cancel, 'extended', d.extended, 'pay', d.pay,
      'slip_url', d.slip_url, 'coupon', d.coupon, 'discount', d.discount,
      'psid', d.psid, 'nudged_at', d.nudged_at,
      -- Old customers this chat may be (mockup M1): open until an admin links one or picks New customer.
      'match_open', d.match_done = false,
      'matches', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'address', c.delivery_address, 'phone', c.phone,
                                   'orders', c.total_orders, 'last_order_at', c.last_order_at) order by x.n)
                           from unnest(d.matches) with ordinality x(id, n) join public.customers c on c.id = x.id), '[]'),
      -- The customer this Messenger is on, for the sheet's link row (mockup L1–L3).
      'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'orders', c.total_orders, 'last_order_at', c.last_order_at)
                   from public.customers c where c.messenger_psid = d.psid limit 1), 'notes', d.notes, 'cancel_reason', d.cancel_reason, 'cancelled_by', d.cancelled_by,
      'approved_by', d.approved_by, 'quote', public.draft_quote(d.id), 'updated_at', d.updated_at,
      -- Each line as an order card shows it: extras and set choices by name, the line's note and total.
      'lines', (select coalesce(jsonb_agg(jsonb_build_object(
          'quantity', (it ->> 'quantity')::int, 'name', it ->> 'name', 'note', it ->> 'note',
          'total', (it ->> 'price')::numeric * (it ->> 'quantity')::int,
          'extras', coalesce((select jsonb_agg(m.name_burmese || case when (e.value ->> 'quantity')::int > 1 then ' x' || (e.value ->> 'quantity') else '' end order by e.ordinality)
            from jsonb_array_elements(coalesce(it -> 'extras', '[]')) with ordinality e join public.menu_items m on m.id = (e.value ->> 'menu_item_id')::uuid), '[]'),
          'members', coalesce((select jsonb_agg(m.name_burmese order by c.ordinality)
            from jsonb_array_elements(coalesce(it -> 'choices', '[]')) with ordinality c join public.menu_items m on m.id = (c.value ->> 'menu_item_id')::uuid), '[]'))
          order by i.ordinality), '[]')
        from jsonb_array_elements(d.items) with ordinality i(it, ordinality)
        where not d.sold_out @> to_jsonb(i.ordinality - 1)))
      order by d.created_at desc)
    from public.bot_orders d
    where d.source = 'page'
      and (d.status in ('approval_wait', 'pay_wait', 'slip_wait')
           or (d.status in ('cancelled', 'expired') and d.updated_at > now() - interval '2 minutes'))), '[]');
end;
$$;
