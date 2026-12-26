-- The shared item's In stock switch now also closes its dishes in the Order App (Damian, 2026-12-27): as a dish, an add-on
-- and a set's choice. The page's cart is checked against this same menu, so the server refuses them too.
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
    -- Dishes whose shared item is switched off in the admin panel: off here too, as in the POS.
    switched_off as (
      select l.menu_item_id from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id where not s.in_stock
    ),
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
          'price', m.price, 'tags', coalesce(to_jsonb(m.tags), '[]'), 'is_active', coalesce(m.is_active, false) and m.id not in (select menu_item_id from switched_off),
          'is_combo', coalesce(m.is_combo, false), 'requires_addon', m.requires_addon,
          'requires_stock_check', coalesce(m.requires_stock_check, false),
          'left', il."left", 'held', coalesce(il.held, false), 'cook_until', il.cook_until, 'out', il.out,
          'extras', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name_burmese', x.name_burmese, 'name_english', x.name_english,
                                 'price', e.additional_price) order by e.sort_order)
                              from public.menu_item_extras e join public.menu_items x on x.id = e.extra_item_id
                              where e.menu_item_id = m.id and e.is_active and coalesce(x.is_active, false) and x.archived_at is null
                                and x.id not in (select menu_item_id from switched_off)), '[]'),
          'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'label', s.label,
                                 'min', s.min_pick, 'max', s.max_pick,
                                 'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.menu_item_id, 'name_burmese', om.name_burmese,
                                                'name_english', om.name_english, 'price', o.extra_price, 'default', o.is_default,
                                                'available', coalesce(om.is_active, false) and om.archived_at is null
                                                  and om.id not in (select menu_item_id from switched_off)) order by o.position), '[]')
                                             from public.combo_step_options o join public.menu_items om on om.id = o.menu_item_id
                                             where o.step_id = s.id)) order by s.position)
                             from public.combo_steps s where s.combo_id = m.id), '[]'))
        order by m.category, m.name_burmese)
        from public.menu_items m left join item_left il on il.id = m.id
        where m.archived_at is null), '[]')));
end;
$function$;
