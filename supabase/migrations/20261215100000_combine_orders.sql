-- Combine a customer's second takeaway/delivery order into the first, so they keep one status link.
-- The source's dishes, money and note move to the target; the source closes at zero ("Combined into #…"),
-- so cash and QR totals don't move and nothing counts twice. Nothing prints. Undo within 5 minutes.
-- Mockup: docs/overhaul/mockups/2026-12-15-combine-orders.html. Damian: orders paid differently can't combine;
-- admins only (not staff or devices).

alter table public.orders add column combined_into uuid references public.orders (id);

-- What undo needs: the source as it was, the target's note before, and where the moved dishes came from.
create table public.order_combines (
  source_id uuid primary key references public.orders (id) on delete cascade,
  target_id uuid not null references public.orders (id) on delete cascade,
  source_before jsonb not null,
  target_notes_before text,
  target_total_before numeric(10,2) not null,
  line_ids uuid[] not null,
  position_offset int not null,
  combined_by_name text,
  created_at timestamptz not null default now()
);
create index order_combines_target_idx on public.order_combines (target_id);
alter table public.order_combines enable row level security;
revoke all on public.order_combines from anon, authenticated;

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

  if s.order_type not in ('takeaway', 'delivery') or t.order_type not in ('takeaway', 'delivery') then
    raise exception 'only takeaway and delivery orders can be combined' using errcode = 'P0001';
  end if;
  if s.order_type <> t.order_type then
    raise exception 'a takeaway order and a delivery order cannot be combined' using errcode = 'P0001';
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

create or replace function public.uncombine_order(p_source uuid)
returns public.orders
language plpgsql
security definer
set search_path to ''
as $$
declare
  c public.order_combines;
  s public.orders;
  t public.orders;
  b public.orders;
begin
  if not (select public.is_admin()) then
    raise exception 'only admins can combine orders' using errcode = '42501';
  end if;
  -- Claim the record first: a second undo racing this one finds nothing (an error below puts it back).
  delete from public.order_combines where source_id = p_source returning * into c;
  if c.source_id is null then
    raise exception 'nothing to undo' using errcode = 'P0001';
  end if;
  if p_source < c.target_id then
    s := public.lock_order_for_pos(p_source);
    t := public.lock_order_for_pos(c.target_id);
  else
    t := public.lock_order_for_pos(c.target_id);
    s := public.lock_order_for_pos(p_source);
  end if;
  if c.created_at < now() - interval '5 minutes' then
    raise exception 'too late to undo: combined over 5 minutes ago' using errcode = 'P0001';
  end if;
  b := jsonb_populate_record(null::public.orders, c.source_before);
  -- Undo only what combine did: the target still holds exactly both totals and every moved dish.
  if s.combined_into is distinct from c.target_id or s.pos_order_status <> 'cancelled'
     or t.pos_order_status not in ('pending', 'ready', 'out_for_delivery') or t.combined_into is not null
     or t.payment_status <> b.payment_status or t.payment_method is distinct from b.payment_method
     or t.total_amount <> c.target_total_before + b.total_amount
     or (select count(*) from public.order_lines where id = any (c.line_ids) and order_id = t.id) <> cardinality(c.line_ids) then
    raise exception 'the combined order has changed since: undo it by hand' using errcode = 'P0001';
  end if;

  update public.order_lines set order_id = s.id, position = position - c.position_offset
  where id = any (c.line_ids) and order_id = t.id;

  update public.orders
  set subtotal = subtotal - b.subtotal,
      discount_amount = discount_amount - b.discount_amount,
      delivery_fee = delivery_fee - b.delivery_fee,
      total_amount = total_amount - b.total_amount,
      notes = c.target_notes_before
  where id = t.id;

  update public.orders
  set subtotal = b.subtotal, discount_amount = b.discount_amount, delivery_fee = b.delivery_fee,
      total_amount = b.total_amount, pos_order_status = b.pos_order_status, combined_into = null,
      cancelled_by_name = b.cancelled_by_name, delivery_trip_id = b.delivery_trip_id
  where id = s.id;
  -- The status trigger stamps closed_at on cancel; reopening puts it back.
  update public.orders set closed_at = b.closed_at where id = s.id returning * into s;

  if b.delivery_trip_id is not null then
    update public.delivery_trips set order_count = order_count + 1 where id = b.delivery_trip_id;
  end if;
  return s;
end;
$$;

revoke execute on function public.combine_orders(uuid, uuid), public.uncombine_order(uuid) from public, anon;
grant execute on function public.combine_orders(uuid, uuid), public.uncombine_order(uuid) to authenticated;

-- The status link of a combined order shows the order it joined.
create or replace function public.get_order_status(p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_order uuid;
  o public.orders;
  v_rider text;
  v_building text;
begin
  if p_token is null or length(p_token) <> 32 then
    return null;
  end if;
  select order_id into v_order from public.order_links where token = p_token;
  if v_order is null then
    return null;
  end if;
  select * into o from public.orders where id = v_order;
  for i in 1..5 loop
    exit when o.combined_into is null;
    select * into o from public.orders where id = o.combined_into;
  end loop;
  -- A cancelled (or refunded) order's link ends at once; a done order's 2 hours later; any link after 24 hours.
  if o.pos_order_status = 'cancelled'
     or (o.closed_at is not null and o.closed_at < now() - interval '2 hours')
     or (o.closed_at is null and o.created_at < now() - interval '24 hours') then
    return jsonb_build_object('state', 'expired');
  end if;
  select e.name into v_rider from public.delivery_trips t join public.employees e on e.id = t.employee_id
  where t.id = o.delivery_trip_id;
  select building_info into v_building from public.customers where id = o.customer_id;
  return jsonb_build_object(
    'state', 'open',
    'order_number', o.order_number, 'order_type', o.order_type, 'status', o.pos_order_status,
    'payment_status', o.payment_status, 'payment_method', o.payment_method,
    'subtotal', o.subtotal, 'discount_amount', o.discount_amount, 'delivery_fee', o.delivery_fee,
    'total_amount', o.total_amount, 'delivery_address', o.delivery_address,
    'building_info', v_building, 'provider', o.delivery_provider, 'ride_link', o.ride_link,
    'proof_path', o.proof_path, 'rider', v_rider, 'created_at', o.created_at, 'ready_at', o.ready_at,
    'out_for_delivery_at', o.out_for_delivery_at, 'closed_at', o.closed_at, 'delivered_at', o.delivered_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'parent_line_id', l.parent_line_id, 'kind', l.kind,
                'position', l.position, 'quantity', l.quantity, 'line_total', l.line_total,
                'name_burmese', l.name_burmese, 'name_english', l.name_english, 'note', l.note) order by l.position), '[]')
              from public.order_lines l where l.order_id = o.id),
    -- The kitchen queue for the cooking estimate, in the shape the POS's waiting-time maths reads. No customer data.
    'kitchen', case when o.pos_order_status = 'pending' then
      (select coalesce(jsonb_agg(jsonb_build_object('pos_order_status', k.pos_order_status, 'created_at', k.created_at,
          'order_lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kl.kind, 'quantity', kl.quantity,
              'name_burmese', kl.name_burmese, 'name_english', kl.name_english,
              'menu_items', jsonb_build_object('category', m.category))), '[]')
            from public.order_lines kl left join public.menu_items m on m.id = kl.menu_item_id where kl.order_id = k.id))), '[]')
       from public.orders k where k.pos_order_status = 'pending' and k.created_at > now() - interval '25 minutes')
    end);
end;
$function$;
