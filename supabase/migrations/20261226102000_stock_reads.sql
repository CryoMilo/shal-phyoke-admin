-- What the screens read about stock (design docs/overhaul/2026-12-25-stock-check-design.md).

-- The Stock Check card, the same for staff and admins: counts app orders wait for, and items that ran out or are cooking.
-- No customer, place or price.
CREATE OR REPLACE FUNCTION public.stock_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'pos only' using errcode = '42501';
  end if;
  return jsonb_build_object('asks', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'count_at', d.count_at, 'asks', (
      select jsonb_agg(jsonb_build_object(
        'index', a.ordinality - 1, 'kind', a.value ->> 'kind', 'source_id', a.value ->> 'source_id',
        'name', a.value ->> 'name', 'need', (a.value ->> 'need')::int,
        'used', coalesce(a.value -> 'used', '[]'::jsonb),
        'dishes', case when a.value ->> 'kind' = 'shared' then coalesce((
          select jsonb_agg(distinct jsonb_build_object('name', m.name_burmese, 'uses', l.uses))
          from jsonb_array_elements(d.items) it
          cross join lateral (
            select (it.value ->> 'menu_item_id')::uuid as id
            union select (e.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'extras', '[]')) e
            union select (c.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'choices', '[]')) c) u
          join public.menu_item_shared_items l on l.menu_item_id = u.id and l.shared_item_id = (a.value ->> 'source_id')::uuid
          join public.menu_items m on m.id = u.id), '[]') else '[]' end)
        order by a.ordinality)
      from jsonb_array_elements(d.asks) with ordinality a
      where a.value -> 'answer' = 'null'::jsonb))
      order by d.count_at)
    from public.bot_orders d
    where d.source = 'page' and d.status = 'approval_wait'
      and exists (select 1 from jsonb_array_elements(d.asks) a where a.value -> 'answer' = 'null'::jsonb)), '[]'),
    -- Items that ran out or are cooking. since: when the shop was asked; ordered: already sold or kept from the batch to come.
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name_burmese, 'state', l.state, 'since', s.asked_at, 'until', s.cook_until,
          'ordered', case when s.cook_at is null then 0 else public.stock_sold('shared', s.id, s.cook_at) + l.kept end) order by s.asked_at nulls last, s.cook_until)
      from public.stock_left(null) l join public.shared_items s on l.kind = 'shared' and s.id = l.source_id
      where l.state in ('out', 'cooking')), '[]'));
end;
$function$
;
revoke execute on function public.stock_board() from public, anon;
grant execute on function public.stock_board() to authenticated;

-- The Order App's menu: each dish gains cook_until and out.
CREATE OR REPLACE FUNCTION public.order_page_menu(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_psid text := public.order_page_psid(p_token);
begin
  if v_psid is null then
    return null;
  end if;
  return (
    -- The customer's own hold counts as theirs, not as gone.
    with st as (select * from public.stock_left((select d.id from public.bot_orders d where d.psid = v_psid
                  and d.status in ('collecting', 'approval_wait', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait') order by d.created_at desc limit 1))),
    item_left as (
      select m.id,
             min(floor(st."left"::numeric / ss.uses)) filter (where st.state <> 'cooking')::int as "left",
             bool_or(st.state <> 'cooking' and st.held_until is not null and st."left" < ss.uses) as held,
             -- While it cooks a dish can still be ordered: ready when the slowest of its items is.
             max(st.cook_until) as cook_until,
             -- Too few and not cooking: back soon when it is cooked again (no time picked yet), else gone for the day.
             case when bool_or(st.state <> 'cooking' and st."left" < ss.uses and not coalesce(si.refill and not si.no_more, false)) then 'today'
                  when bool_or(st.state <> 'cooking' and st."left" < ss.uses) then 'soon' end as out
      from public.menu_items m
      cross join lateral public.stock_sources(m.id) ss
      join st on st.kind = ss.kind and st.source_id = ss.source_id
      left join public.shared_items si on ss.kind = 'shared' and si.id = ss.source_id
      where m.archived_at is null
      group by m.id
    ),
    popular as (
      select l.menu_item_id from public.order_lines l join public.orders o on o.id = l.order_id
      where l.kind = 'item' and o.created_at > now() - interval '30 days' and o.pos_order_status <> 'cancelled'
      group by 1 order by sum(l.quantity) desc limit 8
    ),
    picks as (
      select l.menu_item_id, count(distinct o.id) as n, max(o.created_at) as last_at
      from public.customers c
      join public.orders o on o.customer_id = c.id and o.pos_order_status <> 'cancelled'
      join public.order_lines l on l.order_id = o.id and l.kind = 'item'
      join public.menu_items m on m.id = l.menu_item_id and m.archived_at is null and m.category <> 'Extra'
      where c.messenger_psid = v_psid
      group by 1 having count(distinct o.id) >= 2
    )
    select jsonb_build_object(
      'now_bkk', to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'hours', (select value -> 'hours' from public.app_settings where key = 'pillow'),
      'pillow_on', coalesce((select (value ->> 'enabled')::boolean from public.app_settings where key = 'pillow'), true),
      'places', coalesce((select value -> 'places' from public.app_settings where key = 'order_page'), '[]'),
      -- Pause app orders (Settings › Pillow): {"until": iso or null}, or none.
      'pause', (select value -> 'pause' from public.app_settings where key = 'order_page'),
      -- App home: only what the page draws. Banners that are on, with a picture, as id and path (their names are for admins only);
      -- cards as cat (a category, or tag:<tag>), on, titles, colour, text colour, picture, width (full or half) and where the dish sits (pos). None set: the page shows the built-in cards.
      'home', (select jsonb_build_object(
          'banners', coalesce((select jsonb_agg(jsonb_build_object('id', b ->> 'id', 'path', b ->> 'path') order by n)
                               from jsonb_array_elements(coalesce(s.value #> '{home,banners}', '[]')) with ordinality as x(b, n)
                               where coalesce((b ->> 'on')::boolean, true) and coalesce(b ->> 'path', '') <> ''), '[]'),
          'cards', coalesce((select jsonb_agg(jsonb_build_object('cat', c ->> 'cat', 'on', coalesce((c ->> 'on')::boolean, true),
                                 'my', c ->> 'my', 'en', c ->> 'en', 'color', c ->> 'color', 'text', c ->> 'text', 'path', c ->> 'path', 'width', c ->> 'width', 'pos', c -> 'pos') order by n)
                             from jsonb_array_elements(coalesce(s.value #> '{home,cards}', '[]')) with ordinality as x(c, n)), '[]'))
        from public.app_settings s where s.key = 'order_page'),
      'popular', coalesce((select jsonb_agg(menu_item_id) from popular), '[]'),
      -- Your Picks: dishes the chat's customer had in 2 or more orders, most ordered first. None for a new or unlinked chat.
      'picks', coalesce((select jsonb_agg(menu_item_id order by n desc, last_at desc) from picks), '[]'),
      -- The shop's fixed extras for the cart (Order requests › App home), as menu item ids in their order.
      'cart_extras', coalesce((select value -> 'cart_extras' from public.app_settings where key = 'order_page'), '[]'),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'category', m.category, 'name_burmese', m.name_burmese, 'name_english', m.name_english, 'group_name', m.group_name,
          'price', m.price, 'tags', coalesce(to_jsonb(m.tags), '[]'), 'is_active', coalesce(m.is_active, false),
          'is_combo', coalesce(m.is_combo, false), 'requires_addon', m.requires_addon,
          'requires_stock_check', coalesce(m.requires_stock_check, false),
          'left', il."left", 'held', coalesce(il.held, false), 'cook_until', il.cook_until, 'out', il.out,
          'extras', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name_burmese', x.name_burmese, 'name_english', x.name_english,
                                 'price', e.additional_price) order by e.sort_order)
                              from public.menu_item_extras e join public.menu_items x on x.id = e.extra_item_id
                              where e.menu_item_id = m.id and e.is_active and coalesce(x.is_active, false) and x.archived_at is null), '[]'),
          'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'label', s.label,
                                 'min', s.min_pick, 'max', s.max_pick,
                                 'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.menu_item_id, 'name_burmese', om.name_burmese,
                                                'name_english', om.name_english, 'price', o.extra_price, 'default', o.is_default,
                                                'available', coalesce(om.is_active, false) and om.archived_at is null) order by o.position), '[]')
                                             from public.combo_step_options o join public.menu_items om on om.id = o.menu_item_id
                                             where o.step_id = s.id)) order by s.position)
                             from public.combo_steps s where s.combo_id = m.id), '[]'))
        order by m.category, m.name_burmese)
        from public.menu_items m left join item_left il on il.id = m.id
        where m.archived_at is null), '[]')));
end;
$function$
;

-- The status page: what the order waits for.
CREATE OR REPLACE FUNCTION public.get_order_status(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- What this order waits for: items cooking now that it was ordered from after the cooking started.
    'cooking', case when o.pos_order_status = 'pending' then
      (select coalesce(jsonb_agg(jsonb_build_object('name', s.name_burmese, 'name_english', s.name_english, 'until', s.cook_until) order by s.cook_until), '[]')
       from public.shared_items s
       where s.counted and s.cook_until is not null
         and (select sum(m.qty) from public.stock_moves m
              join public.orders mo on mo.id = m.order_id and (mo.id = o.id or mo.combined_into = o.id)
              join public.menu_item_shared_items l on l.menu_item_id = m.menu_item_id and l.shared_item_id = s.id
              where m.at >= s.cook_at) > 0)
      else '[]'::jsonb end,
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
$function$
;

-- Order requests: what the request waits for.
CREATE OR REPLACE FUNCTION public.order_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      -- Items cooking now that this request needs, for the sheet's "Waits for the new batch".
      'cooking', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'qty', c.qty, 'until', c.until) order by c.until), '[]')
        from (select s.name_burmese as name, s.cook_until as until, sum(u.qty * ss.uses)::int as qty
              from jsonb_array_elements(d.items) with ordinality i(it, n)
              cross join lateral (
                select (it ->> 'menu_item_id')::uuid as id, (it ->> 'quantity')::int as qty
                union all select (e ->> 'menu_item_id')::uuid, (it ->> 'quantity')::int * (e ->> 'quantity')::int from jsonb_array_elements(coalesce(it -> 'extras', '[]')) e
                union all select (c ->> 'menu_item_id')::uuid, (it ->> 'quantity')::int from jsonb_array_elements(coalesce(it -> 'choices', '[]')) c) u
              cross join lateral public.stock_sources(u.id) ss
              join public.shared_items s on ss.kind = 'shared' and s.id = ss.source_id and s.cook_until is not null
              where not d.sold_out @> to_jsonb(i.n - 1)
              group by s.id) c),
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
$function$
;
