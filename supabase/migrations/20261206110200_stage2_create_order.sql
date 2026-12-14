-- Phase 3 stage 2: create_order and the helpers it shares with editing and reprinting (design 5.2–5.5).
-- The server is the only source of prices; the tablet sends menu item ids, quantities and notes.

-- Ticket table label, same rules as printerService today.
create function public.table_label(p_type public.order_type, p_table int) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_type = 'dine_in' then 'T-' || coalesce(p_table::text, 'null')  -- old ticket printed T-null
    when p_type = 'takeaway' and p_table is not null then 'TA-T' || p_table
    when p_type = 'takeaway' then 'Takeaway'
    else 'Delivery'
  end
$$;

-- Discount split in proportion to line totals, rounded to 0.01; the remainder goes to the largest
-- line (ties: the earliest line), so the shares add up exactly.
create function public.apply_discount_shares(p_order_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_discount numeric(10,2);
  v_subtotal numeric(10,2);
  v_remainder numeric(10,2);
begin
  select discount_amount, subtotal into v_discount, v_subtotal from public.orders where id = p_order_id;
  -- A negative discount (one 2026-07-31 order used it as a surcharge) splits as none.
  if v_subtotal is null or v_subtotal = 0 or coalesce(v_discount, 0) <= 0 then
    update public.order_lines set discount_share = 0 where order_id = p_order_id and discount_share <> 0;
    return;
  end if;
  update public.order_lines
  set discount_share = round(v_discount * line_total / v_subtotal, 2)
  where order_id = p_order_id;
  select v_discount - sum(discount_share) into v_remainder from public.order_lines where order_id = p_order_id;
  if v_remainder <> 0 then
    update public.order_lines set discount_share = discount_share + v_remainder
    where id = (
      select l.id from public.order_lines l
      left join public.order_lines p on p.id = l.parent_line_id
      where l.order_id = p_order_id
      order by l.line_total desc, coalesce(p.position, l.position), (l.parent_line_id is not null), l.position
      limit 1);
  end if;
end;
$$;

-- Replaces an order's lines from the tablet's payload and sets its money in one update, so the row
-- never breaks the total and discount rules (stage 3 CHECKs) half-way through.
-- p: {lines: [{menu_item_id, quantity, note, extras: [{menu_item_id, quantity}]}], discount_amount, delivery_fee}
create function public.write_order_lines(p_order_id uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  p_lines jsonb := p -> 'lines';
  v_discount numeric(10,2) := coalesce((p ->> 'discount_amount')::numeric, 0);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_line jsonb;
  v_extra jsonb;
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
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'an order needs at least one line' using errcode = 'P0001';
  end if;

  delete from public.order_lines where order_id = p_order_id;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_pos := v_pos + 1;
    v_qty := (v_line ->> 'quantity')::int;
    if v_qty is null or v_qty <= 0 then
      raise exception 'quantity must be at least 1' using errcode = 'P0001';
    end if;
    select * into v_item from public.menu_items where id = (v_line ->> 'menu_item_id')::uuid;
    if v_item.id is null or not coalesce(v_item.is_active, false) or v_item.archived_at is not null then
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
      join public.menu_item_extras e on e.extra_item_id = x.id and e.menu_item_id = v_item.id and e.is_active
      where x.id = (v_extra ->> 'menu_item_id')::uuid and coalesce(x.is_active, false) and x.archived_at is null;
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
      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english)
      select p_order_id, v_parent_id, 'combo_member', v_child_pos + cm.position, m.id, cm.quantity, 0, 0,
             m.name_burmese, m.name_english
      from public.combo_members cm join public.menu_items m on m.id = cm.member_item_id
      where cm.combo_id = v_item.id;
    end if;
  end loop;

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
end;
$$;

-- The print_jobs.items array, in the shape printerService.sendToKitchenPrinter writes today.
-- Extras come first in the note, then the free text (design 5.5). A combo's members go in its note.
create function public.kitchen_ticket_items(p_order_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(nullif(l.name_burmese, ''), l.name_english, 'Unknown Item'),
           'qty', l.quantity,
           'price', l.unit_price + coalesce(x.extra_per_unit, 0),
           'extra_price', coalesce(x.extra_per_unit, 0),
           'final_price', l.unit_price + coalesce(x.extra_per_unit, 0),
           'note', nullif(concat_ws(', ', x.extra_names, m.member_names, l.note), ''))
         order by l.position), '[]'::jsonb)
  from public.order_lines l
  left join lateral (
    select sum(c.unit_price * c.quantity) as extra_per_unit,
           string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english), ', ' order by c.position) as extra_names
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'extra'
  ) x on true
  left join lateral (
    select string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english), ' + ' order by c.position) as member_names
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'combo_member'
  ) m on true
  where l.order_id = p_order_id and l.kind = 'item'
$$;

-- Inserts the kitchen ticket. Columns and values exactly as the bridge reads them today;
-- an unpaid order prints the word "unpaid", as now (the bridge prints payment_method || "Cash").
create function public.enqueue_kitchen_ticket(p_order_id uuid, p_force boolean default false) returns void
language plpgsql set search_path = '' as $$
declare
  o public.orders;
begin
  if not p_force and coalesce((select value ->> 'autoPrintKitchenTicket' from public.app_settings
                               where key = 'sidebar_permissions'), 'false') <> 'true' then
    return;
  end if;
  select * into o from public.orders where id = p_order_id;
  insert into public.print_jobs (order_no, table_no, customer_name, delivery_address, customer_phone, payment_method,
                                 subtotal, discount_amount, delivery_fee, total_amount, items, note, status)
  values (o.order_number, public.table_label(o.order_type, o.table_number), o.customer_name, o.delivery_address,
          o.customer_phone, coalesce(o.payment_method, 'unpaid'), o.subtotal, coalesce(o.discount_amount, 0),
          coalesce(o.delivery_fee, 0), o.total_amount, public.kitchen_ticket_items(o.id), o.notes, 'pending');
end;
$$;

revoke execute on function public.apply_discount_shares(uuid), public.write_order_lines(uuid, jsonb),
  public.kitchen_ticket_items(uuid), public.enqueue_kitchen_ticket(uuid, boolean) from public, anon, authenticated;

create function public.reprint_kitchen_ticket(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  perform public.enqueue_kitchen_ticket(p_order_id, true);
end;
$$;

-- Who is placing the order, from the sign-in only (never user_metadata).
create function public.current_actor_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select e.name from public.shop_accounts a join public.employees e on e.id = a.employee_id where a.id = auth.uid()),
    (select a.username from public.shop_accounts a where a.id = auth.uid()),
    auth.jwt() ->> 'email')
$$;
revoke execute on function public.current_actor_name() from public, anon, authenticated;

-- Sets the order's non-line fields from the payload (shared by create and edit).
create function public.apply_order_fields(p_order_id uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  update public.orders set
    order_type = coalesce((p ->> 'order_type')::public.order_type, order_type),
    table_number = (p ->> 'table_number')::int,
    customer_id = (p -> 'customer' ->> 'id')::uuid,
    customer_name = nullif(trim(p -> 'customer' ->> 'name'), ''),
    customer_phone = nullif(trim(p -> 'customer' ->> 'phone'), ''),
    delivery_address = nullif(trim(p -> 'customer' ->> 'delivery_address'), ''),
    delivery_provider = nullif(p ->> 'delivery_provider', ''),
    notes = nullif(trim(p ->> 'notes'), '')
  where id = p_order_id;
end;
$$;
revoke execute on function public.apply_order_fields(uuid, jsonb) from public, anon, authenticated;

create function public.create_order(p jsonb) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_request uuid := (p ->> 'client_request_id')::uuid;
  v_method public.payment_method := nullif(p ->> 'payment_method', '')::public.payment_method;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_request is null then
    raise exception 'client_request_id is required' using errcode = 'P0001';
  end if;
  if v_method = 'unpaid' then
    v_method := null;
  end if;

  -- A repeat of the same request (double tap, retry after a timeout) returns the first order.
  insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method,
                             created_by, created_by_name)
  values ('pending', v_request, coalesce((p ->> 'order_type')::public.order_type, 'dine_in'),
          case when v_method is null then 'unpaid' else 'paid' end::public.payment_status, v_method,
          auth.uid(), public.current_actor_name())
  on conflict (client_request_id) do nothing
  returning * into v_order;

  if v_order.id is null then
    select * into v_order from public.orders where client_request_id = v_request;
    return v_order;
  end if;

  perform public.apply_order_fields(v_order.id, p);
  perform public.write_order_lines(v_order.id, p);
  perform public.enqueue_kitchen_ticket(v_order.id);

  select * into v_order from public.orders where id = v_order.id;
  return v_order;
end;
$$;

revoke execute on function public.create_order(jsonb), public.reprint_kitchen_ticket(uuid) from public, anon;
grant execute on function public.create_order(jsonb), public.reprint_kitchen_ticket(uuid) to authenticated;
