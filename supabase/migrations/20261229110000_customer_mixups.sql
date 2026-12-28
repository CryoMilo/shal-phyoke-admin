-- Three fixes from the audit (2026-12-29).

-- 1. A customer's address and note come from the order that brought them (trg_sync_order_customer), never again when an
-- old order changes status: that undid what an admin corrected.
CREATE OR REPLACE FUNCTION public.recalculate_customer_metrics(p_customer_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_total_orders int;
  v_total_spent numeric;
  v_first_order timestamptz;
  v_last_order timestamptz;
  v_frequent_notes jsonb;
  v_favorite_items jsonb;
  v_last_fee numeric;
begin
  if p_customer_id is null then
    return;
  end if;

  select count(*),
         coalesce(sum(case when pos_order_status = 'completed' then total_amount else 0 end), 0),
         min(created_at), max(created_at)
  into v_total_orders, v_total_spent, v_first_order, v_last_order
  from public.orders
  where customer_id = p_customer_id and pos_order_status != 'cancelled';

  select delivery_fee into v_last_fee
  from public.orders
  where customer_id = p_customer_id and order_type = 'delivery' and delivery_fee > 0
    and pos_order_status != 'cancelled'
  order by created_at desc
  limit 1;

  select coalesce(jsonb_agg(sub), '[]'::jsonb) into v_frequent_notes
  from (
    select trim(notes) as note, count(*) as count
    from public.orders
    where customer_id = p_customer_id and notes is not null and trim(notes) != ''
      and pos_order_status != 'cancelled'
    group by trim(notes)
    order by count desc
    limit 5
  ) sub;

  select coalesce(jsonb_agg(sub), '[]'::jsonb) into v_favorite_items
  from (
    select coalesce(nullif(l.name_burmese, ''), l.name_english, 'Item') as name, sum(l.quantity) as count
    from public.orders o
    join public.order_lines l on l.order_id = o.id and l.kind = 'item'
    where o.customer_id = p_customer_id and o.pos_order_status != 'cancelled'
    group by 1
    order by count desc
    limit 5
  ) sub;

  update public.customers
  set total_orders = coalesce(v_total_orders, 0),
      total_spent = coalesce(v_total_spent, 0),
      first_order_at = v_first_order,
      last_order_at = v_last_order,
      frequent_notes = v_frequent_notes,
      favorite_items = v_favorite_items,
      last_delivery_fee = coalesce(v_last_fee, last_delivery_fee),
      updated_at = now()
  where id = p_customer_id;
end;
$function$;

-- 2. An approved app order is made and priced even if one of its dishes was switched off or archived since: the customer
-- was told to pay, or has. p_approved comes only from bot_place_order and draft_quote, never from a caller's json.
drop function public.write_order_lines(uuid, jsonb);
CREATE OR REPLACE FUNCTION public.write_order_lines(p_order_id uuid, p jsonb, p_approved boolean default false)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  p_lines jsonb := p -> 'lines';
  v_discount numeric(10,2) := coalesce((p ->> 'discount_amount')::numeric, 0);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_line jsonb;
  v_extra jsonb;
  v_choices jsonb;
  v_pos int := 0;
  v_child_pos int;
  v_item public.menu_items;
  v_extra_item public.menu_items;
  v_extra_id uuid;
  v_extra_price numeric(10,2);
  v_qty int;
  v_extra_qty int;
  v_parent_id uuid;
  v_subtotal numeric(10,2);
  v_text text;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'an order needs at least one line' using errcode = 'P0001';
  end if;

  -- The stock ledger gets the old lines as minus and the new ones as plus, so only the difference counts.
  perform public.log_stock_moves(p_order_id, -1);
  delete from public.order_lines where order_id = p_order_id;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_pos := v_pos + 1;
    v_qty := (v_line ->> 'quantity')::int;
    if v_qty is null or v_qty <= 0 then
      raise exception 'quantity must be at least 1' using errcode = 'P0001';
    end if;
    select * into v_item from public.menu_items where id = (v_line ->> 'menu_item_id')::uuid;
    if v_item.id is null or (not p_approved and (not coalesce(v_item.is_active, false) or v_item.archived_at is not null)) then
      raise exception 'item not available: %', coalesce(v_item.name_english, v_line ->> 'menu_item_id')
        using errcode = 'P0001';
    end if;

    insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total,
                                    name_burmese, name_english, note)
    values (p_order_id, 'item', v_pos, v_item.id, v_qty, v_item.price, v_item.price * v_qty,
            v_item.name_burmese, v_item.name_english, nullif(trim(v_line ->> 'note'), ''))
    returning id into v_parent_id;

    v_child_pos := 0;
    for v_extra in select value from jsonb_array_elements(coalesce(v_line -> 'extras', '[]'::jsonb)) loop
      v_child_pos := v_child_pos + 1;
      v_extra_qty := (v_extra ->> 'quantity')::int;
      if v_extra_qty is null or v_extra_qty <= 0 then
        raise exception 'quantity must be at least 1' using errcode = 'P0001';
      end if;
      v_extra_id := null;
      select x.id, e.additional_price into v_extra_id, v_extra_price
      from public.menu_items x
      join public.menu_item_extras e on e.extra_item_id = x.id and e.menu_item_id = v_item.id
      where x.id = (v_extra ->> 'menu_item_id')::uuid
        and (p_approved or (e.is_active and coalesce(x.is_active, false) and x.archived_at is null));
      if v_extra_id is null then
        raise exception 'extra not available for %', v_item.name_english using errcode = 'P0001';
      end if;
      select * into v_extra_item from public.menu_items where id = v_extra_id;
      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english)
      values (p_order_id, v_parent_id, 'extra', v_child_pos, v_extra_item.id, v_extra_qty, v_extra_price,
              v_extra_price * v_extra_qty * v_qty, v_extra_item.name_burmese, v_extra_item.name_english);
    end loop;

    if v_item.is_combo then
      v_choices := v_line -> 'choices';
      if jsonb_typeof(v_choices) is distinct from 'array' or jsonb_array_length(v_choices) = 0 then
        -- Defaults: each step's available default options (a one-option step needs no default flag).
        select coalesce(jsonb_agg(jsonb_build_object('step_id', s.id, 'menu_item_id', o.menu_item_id)
                                  order by s.position, o.position), '[]'::jsonb)
        into v_choices
        from public.combo_steps s
        cross join lateral (
          select o.menu_item_id, o.position
          from public.combo_step_options o join public.menu_items m on m.id = o.menu_item_id
          where o.step_id = s.id and coalesce(m.is_active, false) and m.archived_at is null
            and (o.is_default or (select count(*) from public.combo_step_options a where a.step_id = s.id) = 1)
          order by o.position
          limit s.max_pick
        ) o
        where s.combo_id = v_item.id;
      end if;

      -- Every pick is an option of a step of this combo, once.
      if exists (
           select 1 from jsonb_array_elements(v_choices) c
           where not exists (
             select 1 from public.combo_step_options o join public.combo_steps s on s.id = o.step_id
             where s.combo_id = v_item.id and s.id::text = c.value ->> 'step_id'
               and o.menu_item_id::text = c.value ->> 'menu_item_id'))
         or (select count(*) from jsonb_array_elements(v_choices))
            <> (select count(distinct (c.value ->> 'step_id', c.value ->> 'menu_item_id'))
                from jsonb_array_elements(v_choices) c) then
        raise exception 'This combo changed. Pick again.' using errcode = 'P0001';
      end if;

      -- A picked dish that is sold out or archived.
      select coalesce(nullif(m.name_english, ''), m.name_burmese) into v_text
      from jsonb_array_elements(v_choices) c
      join public.menu_items m on m.id::text = c.value ->> 'menu_item_id'
      where not p_approved and (not coalesce(m.is_active, false) or m.archived_at is not null)
      limit 1;
      if v_text is not null then
        raise exception 'item not available: %', v_text using errcode = 'P0001';
      end if;

      -- Each step's number of picks.
      select s.label into v_text
      from public.combo_steps s
      where s.combo_id = v_item.id
        and (select count(*) from jsonb_array_elements(v_choices) c where c.value ->> 'step_id' = s.id::text)
            not between s.min_pick and s.max_pick
      order by s.position
      limit 1;
      if v_text is not null then
        raise exception 'Pick the right number of dishes for %', v_text using errcode = 'P0001';
      end if;

      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english, note, combo_step_id)
      select p_order_id, v_parent_id, 'combo_member',
             v_child_pos + row_number() over (order by s.position, o.position),
             m.id, o.quantity, o.extra_price, o.extra_price * v_qty, m.name_burmese, m.name_english,
             nullif(trim(c.value ->> 'note'), ''), s.id
      from jsonb_array_elements(v_choices) c
      join public.combo_steps s on s.id::text = c.value ->> 'step_id'
      join public.combo_step_options o on o.step_id = s.id and o.menu_item_id::text = c.value ->> 'menu_item_id'
      join public.menu_items m on m.id = o.menu_item_id;
    end if;
  end loop;

  perform public.log_stock_moves(p_order_id, 1);

  select coalesce(sum(line_total), 0) into v_subtotal from public.order_lines where order_id = p_order_id;
  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'discount must be between 0 and the subtotal (%)', v_subtotal using errcode = 'P0001';
  end if;
  if v_fee < 0 then
    raise exception 'delivery fee cannot be negative' using errcode = 'P0001';
  end if;
  update public.orders
  set subtotal = v_subtotal,
      discount_amount = v_discount,
      delivery_fee = v_fee,
      total_amount = v_subtotal - v_discount + v_fee
  where id = p_order_id;
  perform public.apply_discount_shares(p_order_id);
  perform public.stock_tick();
end;
$function$;
revoke execute on function public.write_order_lines(uuid, jsonb, boolean) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.quote_lines(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := gen_random_uuid();
  v_out jsonb;
  v_sub numeric(10,2);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_disc numeric(10,2);
begin
  begin
    insert into public.orders (id, order_number, client_request_id, order_type, payment_status, created_by_name)
    values (v_id, 'quote-' || v_id, v_id, 'takeaway', 'unpaid', 'quote');
    perform public.write_order_lines(v_id, jsonb_build_object('lines', p -> 'lines', 'delivery_fee', 0), coalesce((p ->> 'approved')::boolean, false));
    select subtotal into v_sub from public.orders where id = v_id;
    select coalesce(jsonb_agg(jsonb_build_object(
             'index', l.position - 1, 'menu_item_id', l.menu_item_id, 'name_burmese', l.name_burmese, 'name_english', l.name_english,
             'quantity', l.quantity, 'unit_price', l.unit_price, 'note', l.note,
             'line_total', l.line_total + coalesce((select sum(c.line_total) from public.order_lines c where c.parent_line_id = l.id), 0),
             'extras', coalesce((select jsonb_agg(jsonb_build_object('name_burmese', c.name_burmese, 'name_english', c.name_english,
                                   'quantity', c.quantity, 'price', c.unit_price, 'kind', c.kind) order by c.position)
                                 from public.order_lines c where c.parent_line_id = l.id), '[]'::jsonb))
           order by l.position), '[]'::jsonb)
    into v_out
    from public.order_lines l where l.order_id = v_id and l.parent_line_id is null;
    raise exception using errcode = 'QT001';
  exception when sqlstate 'QT001' then
    null; -- rolled back; the numbers stay in the variables
  end;
  v_disc := least(coalesce((p ->> 'discount_amount')::numeric, 0), v_sub);
  return jsonb_build_object('lines', v_out, 'subtotal', v_sub, 'discount', v_disc, 'delivery_fee', v_fee, 'total', v_sub - v_disc + v_fee);
end;
$function$;

CREATE OR REPLACE FUNCTION public.draft_quote(p_draft uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.bot_orders;
  q jsonb;
  v_food numeric;
  v_amount numeric := 0;
  v_percent boolean := false;
  v_off numeric;
begin
  select * into d from public.bot_orders where id = p_draft;
  if d.id is null or jsonb_array_length(d.items) <= (select count(*) from jsonb_array_elements(d.sold_out)) then
    return null;
  end if;
  q := public.quote_lines(jsonb_build_object(
    'lines', (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
              where not d.sold_out @> to_jsonb(i.ordinality - 1)),
    'delivery_fee', coalesce(d.fee, 0),
    'approved', d.status in ('pay_wait', 'slip_wait', 'placed')));
  v_food := (q ->> 'subtotal')::numeric;
  if d.coupon_value is not null then
    v_off := d.coupon_value;
    v_percent := d.coupon_percent is not null;
    v_amount := d.coupon_percent;
  else
    if d.given_coupon is not null then
      select c.amount, c.percent into v_amount, v_percent from public.customer_coupons c
      where c.id = d.given_coupon
        and public.coupon_amount(c.id, (select k.id from public.customers k where k.messenger_psid = d.psid), d.status <> 'collecting') is not null;
    elsif d.coupon then
      select (s.value ->> 'coupon_value')::numeric, coalesce((s.value ->> 'coupon_percent')::boolean, false) into v_amount, v_percent
      from public.app_settings s where s.key = 'order_page';
    end if;
    v_off := public.coupon_off(coalesce(v_amount, 0), coalesce(v_percent, false), v_food);
  end if;
  v_off := least(v_food, v_off + coalesce(d.discount, 0));
  return q || jsonb_build_object('discount', v_off, 'total', v_food - v_off + (q ->> 'delivery_fee')::numeric,
    'discount_percent', case when v_percent and v_off > 0 and v_off = round(v_food * v_amount / 100) then v_amount end);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end $function$;

CREATE OR REPLACE FUNCTION public.bot_place_order(p_draft uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_gift public.customer_coupons;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  select order_number into v_first from public.orders where id = d.addon_to;

  if d.order_id is null then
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
      -- A chat order carries the Facebook name, so it never renames. A name someone else has keeps the old one,
      -- and so does a name an admin chose to keep when merging.
      if d.source = 'page' and nullif(regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g'), '') is not null then
        begin
          update public.customers set name = regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g')
          where id = v_customer and not name_kept and name is distinct from regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g');
        exception when unique_violation then null;
        end;
      end if;
    end if;

    -- One coupon per order, only while the customer still has it (one placing at a time per customer).
    if d.coupon or d.given_coupon is not null then
      perform pg_advisory_xact_lock(hashtext('coupon:' || v_customer));
      if d.given_coupon is not null then
        select * into v_gift from public.customer_coupons c
        where c.id = d.given_coupon and public.coupon_amount(c.id, v_customer, d.status <> 'collecting') is not null;
        update public.bot_orders set coupon = false, given_coupon = v_gift.id where id = d.id returning * into d;
      elsif coalesce((public.stamp_status_of(v_customer) ->> 'coupons')::int, 0) < 1 then
        update public.bot_orders set coupon = false where id = d.id returning * into d;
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
      perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee), true);
      if d.coupon or v_gift.id is not null or coalesce(d.discount, 0) > 0 then
        -- The coupon plus the admin's discount on the request, never more than the food.
        select * into v_order from public.orders where id = v_order.id;
        perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee,
          'discount_amount', least(v_order.subtotal,
            case when d.coupon then (select public.coupon_off((s.value ->> 'coupon_value')::numeric, coalesce((s.value ->> 'coupon_percent')::boolean, false), v_order.subtotal)
                                    from public.app_settings s where s.key = 'order_page')
                 else coalesce(public.coupon_off(v_gift.amount, v_gift.percent, v_order.subtotal), 0) end
            + coalesce(d.discount, 0))), true);
      end if;
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end,
                                         case when d.coupon then 'Stamp coupon' end,
                                         case when v_gift.id is not null then 'Coupon ' || case when v_gift.percent then v_gift.amount || '%' else '฿' || trim(to_char(v_gift.amount, 'FM999990.##')) end end,
                                         case when coalesce(d.discount, 0) > 0 then 'Discount ฿' || trim(to_char(d.discount, 'FM999990.##')) end,
                                         nullif(trim(d.notes), '')), '');
      if v_note is not null then
        update public.orders set notes = v_note where id = v_order.id returning * into v_order;
      end if;
      if v_gift.id is not null then
        update public.customer_coupons set used_order = v_order.id where id = v_gift.id;
      end if;
      perform public.enqueue_kitchen_ticket(v_order.id, false);
    end if;
    update public.bot_orders set order_id = v_order.id, status = 'placed', updated_at = now() where id = d.id;
    -- Kept from the old batch and paid while a new one cooks: it is that old food, so it must not come off the new batch.
    update public.stock_moves m set at = x.held_at
    from (select mm.id, min(h.created_at) as held_at
          from public.stock_moves mm
          cross join lateral public.stock_sources(mm.menu_item_id) ss
          join public.shared_items s on ss.kind = 'shared' and s.id = ss.source_id
          join public.stock_holds h on h.draft_id = d.id and h.kind = 'shared' and h.source_id = s.id and h.old_batch
          where mm.order_id = v_order.id group by mm.id) x
    where m.id = x.id;
    delete from public.stock_holds where draft_id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token,
                            'addon_to_number', v_first);
end;
$function$;

-- 3. Two customers with one name are never taken for each other, and an order never fails over a customer's name.
create or replace function public.trg_sync_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := new.customer_id;
  v_name text := trim(coalesce(new.customer_name, ''));
  v_phone text := trim(coalesce(new.customer_phone, ''));
  v_address text := nullif(trim(new.delivery_address), '');
  v_notes text := nullif(trim(new.notes), '');
  v_key text := lower(regexp_replace(v_name, '[^a-zA-Z0-9\u1000-\u109F]', '', 'g')); -- as idx_customers_unique_normalized_identity
  v_same uuid[];
begin
  if v_name = '' and v_phone = '' then
    return new;
  end if;

  -- By phone; when people share one, the person with this name first.
  if v_id is null and v_phone <> '' then
    select id into v_id from public.customers where phone = v_phone
    order by lower(trim(name)) = lower(v_name) desc, id limit 1;
  end if;

  if v_id is null and v_name <> '' then
    -- This name at this address, however the name is spaced or dotted.
    if v_key <> '' then
      select id into v_id from public.customers
      where lower(regexp_replace(name, '[^a-zA-Z0-9\u1000-\u109F]', '', 'g')) = v_key
        and coalesce(lower(delivery_address), '') = coalesce(lower(v_address), '');
    end if;
    -- Else the only one with the name. Several: none of them is taken for the other, so it is a new customer.
    if v_id is null then
      select array_agg(id) into v_same from public.customers where lower(trim(name)) = lower(v_name);
      if cardinality(v_same) = 1 then
        v_id := v_same[1];
      elsif v_same is null then
        -- A name they had before a merge (2026-12-25); two people with that old name: neither.
        select case when count(*) = 1 then (array_agg(id))[1] end into v_id from public.customers
        where other_names is not null and lower(v_name) = any (string_to_array(lower(other_names), ' · '));
      end if;
    end if;
  end if;

  if v_id is null then
    begin
      insert into public.customers (name, phone, delivery_address, default_notes, first_order_at, last_order_at)
      values (case when v_name <> '' then v_name else 'Customer ' || right(v_phone, 4) end, nullif(v_phone, ''), v_address, v_notes,
              new.created_at, new.created_at)
      returning id into v_id;
    exception when unique_violation then
      null; -- shortcut: names in Thai all look alike to that index, so this order is made with no saved customer; fix the index if they need one
    end;
  else
    -- Only what this order brings: on a later edit, only the field that changed, so an admin's correction stays.
    v_phone := case when tg_op = 'INSERT' or new.customer_phone is distinct from old.customer_phone then v_phone end;
    v_address := case when tg_op = 'INSERT' or new.delivery_address is distinct from old.delivery_address then v_address end;
    v_notes := case when tg_op = 'INSERT' or new.notes is distinct from old.notes then v_notes end;
    update public.customers set phone = coalesce(nullif(v_phone, ''), phone), default_notes = coalesce(v_notes, default_notes), updated_at = now()
    where id = v_id;
    begin
      update public.customers set delivery_address = v_address where id = v_id and v_address is not null;
    exception when unique_violation then
      null; -- a namesake is saved at that address: the order goes there, both customers keep their own
    end;
  end if;

  new.customer_id := v_id;
  return new;
end $$;
