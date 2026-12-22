-- Order requests in the POS (design: docs/overhaul/2026-12-22-order-requests-design.md).
-- A page draft sent with Request order waits in one stage, approval_wait, while staff count stock and an admin sets the
-- fee and approves; then pay_wait (30 minutes to pay) and slip_wait until an admin confirms the payment.
-- The POS reads drafts through two role-checked functions and a private realtime topic; a once-a-minute job wakes
-- Pillow's request clock. stock_wait / fee_wait stay allowed so the push can't fail on an old row.

alter table public.bot_orders drop constraint bot_orders_status_check;
alter table public.bot_orders add constraint bot_orders_status_check
  check (status in ('collecting', 'approval_wait', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait', 'placed', 'delivered', 'handover', 'expired', 'cancelled'));

alter table public.bot_orders
  add column stage_at timestamptz,                                         -- entered the current stage
  add column count_with text check (count_with in ('staff', 'admin')),     -- who has the stock count
  add column count_at timestamptz,                                         -- the count started
  add column sounded int not null default 0,                               -- shop speaker announcements made
  add column nudged_at timestamptz,                                        -- last admin reminder in this stage
  add column extended boolean not null default false,                      -- the customer chose to wait 5 more minutes
  add column ask_cancel boolean not null default false,                    -- the customer was asked whether to cancel
  add column approved_by text,
  add column cancelled_by text;                                            -- an admin's name, 'customer' or 'Pillow'

-- Page orders already waiting to pay or for a slip check get a clock from when they got there (final review, 2026-12-22).
update public.bot_orders set stage_at = coalesce(slip_at, wait_started_at, updated_at)
  where source = 'page' and status in ('pay_wait', 'slip_wait') and stage_at is null;

alter table public.bot_events drop constraint bot_events_kind_check;
alter table public.bot_events add constraint bot_events_kind_check
  check (kind in ('reply', 'handover', 'placed', 'feedback', 'gemini', 'off', 'error', 'page_button', 'cancelled',
                  'request', 'approved', 'withdrawn', 'expired', 'timed_out'));

-- A draft's prices as the POS would write them: lines minus sold out, its fee, its coupon.
create function public.draft_quote(p_draft uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.bot_orders;
begin
  select * into d from public.bot_orders where id = p_draft;
  if d.id is null or jsonb_array_length(d.items) <= (select count(*) from jsonb_array_elements(d.sold_out)) then
    return null;
  end if;
  return public.quote_lines(jsonb_build_object(
    'lines', (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
              where not d.sold_out @> to_jsonb(i.ordinality - 1)),
    'delivery_fee', coalesce(d.fee, 0),
    'discount_amount', case when d.coupon then (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page') else 0 end));
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

-- The Order requests page (admins only): page requests in a shop stage, plus ones that just ended.
-- Not stable: the API would run it read-only, and draft_quote needs its rolled-back insert.
create function public.order_requests() returns jsonb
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
      'slip_url', d.slip_url, 'coupon', d.coupon, 'notes', d.notes, 'cancel_reason', d.cancel_reason, 'cancelled_by', d.cancelled_by,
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

-- Counts to answer, for whoever holds them: staff (Stock Check Request) or admins once handed over.
-- Only the dishes to count, never the customer, place or prices.
create function public.stock_checks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'pos only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'count_at', d.count_at, 'asks', (
      select jsonb_agg(jsonb_build_object(
        'index', a.ordinality - 1, 'kind', a.value ->> 'kind', 'source_id', a.value ->> 'source_id',
        'name', a.value ->> 'name', 'need', (a.value ->> 'need')::int,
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
    where d.source = 'page' and d.status = 'approval_wait' and d.count_with = public.jwt_role()
      and exists (select 1 from jsonb_array_elements(d.asks) a where a.value -> 'answer' = 'null'::jsonb)), '[]');
end;
$$;

-- Hold a request's counted stock for it: from the count, from approval (stock counted earlier) and from the slip.
create function public.keep_holds(p_draft uuid, p_needs jsonb, p_minutes int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb;
begin
  for n in select value from jsonb_array_elements(coalesce(p_needs, '[]')) loop
    if (n ->> 'qty')::int > 0 and exists (
      select 1 from public.shared_items s where n ->> 'kind' = 'shared' and s.id = (n ->> 'source_id')::uuid and s.stock_count is not null
      union all
      select 1 from public.menu_items m where n ->> 'kind' = 'dish' and m.id = (n ->> 'source_id')::uuid and m.stock_count is not null) then
      delete from public.stock_holds where draft_id = p_draft and kind = n ->> 'kind' and source_id = (n ->> 'source_id')::uuid;
      insert into public.stock_holds (kind, source_id, draft_id, qty, until)
      values (n ->> 'kind', (n ->> 'source_id')::uuid, p_draft, (n ->> 'qty')::int, now() + make_interval(mins => p_minutes));
    end if;
  end loop;
end;
$$;

-- The shop speaker (print-bridge listens on this public channel, as the POS's own sound buttons send).
create function public.shop_sound(p_sound text, p_title text) returns void
language sql security definer set search_path = '' as $$
  select realtime.send(jsonb_build_object('sound', p_sound, 'title', p_title), 'play_sound', 'shop-sound-alerts', false);
$$;

-- Every change to a page request tells POS screens to look again (no customer data in the message).
create function public.bot_orders_broadcast_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'page' then
    perform realtime.send(jsonb_build_object('id', new.id, 'status', new.status, 'op', tg_op), tg_op, 'shop:requests', true);
  end if;
  return null;
end;
$$;
create trigger bot_orders_broadcast_requests after insert or update on public.bot_orders
  for each row execute function public.bot_orders_broadcast_requests();
create policy "shop requests: pos receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:requests' and (select public.can_use('pos')));

-- The once-a-minute job now only wakes Pillow's request clock, and only while a request is in a timed stage.
drop function public.order_page_late();
create or replace function public.order_page_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.bot_orders where source = 'page' and status in ('approval_wait', 'pay_wait', 'slip_wait')) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/messenger/event',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
    body := '{"kind":"request_clock"}'::jsonb,
    timeout_milliseconds := 30000);
end;
$$;

-- The page's menu: the customer's own hold counts as theirs while a request is being approved too.
create or replace function public.order_page_menu(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
             min(floor(st."left"::numeric / ss.uses))::int as "left",
             bool_or(st.held_until is not null and st."left" < ss.uses) as held
      from public.menu_items m
      cross join lateral public.stock_sources(m.id) ss
      join st on st.kind = ss.kind and st.source_id = ss.source_id
      where m.archived_at is null
      group by m.id
    ),
    popular as (
      select l.menu_item_id from public.order_lines l join public.orders o on o.id = l.order_id
      where l.kind = 'item' and o.created_at > now() - interval '30 days' and o.pos_order_status <> 'cancelled'
      group by 1 order by sum(l.quantity) desc limit 8
    )
    select jsonb_build_object(
      'now_bkk', to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'hours', (select value -> 'hours' from public.app_settings where key = 'pillow'),
      'pillow_on', coalesce((select (value ->> 'enabled')::boolean from public.app_settings where key = 'pillow'), true),
      'places', coalesce((select value -> 'places' from public.app_settings where key = 'order_page'), '[]'),
      'popular', coalesce((select jsonb_agg(menu_item_id) from popular), '[]'),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'category', m.category, 'name_burmese', m.name_burmese, 'name_english', m.name_english,
          'price', m.price, 'tags', coalesce(to_jsonb(m.tags), '[]'), 'is_active', coalesce(m.is_active, false),
          'is_combo', coalesce(m.is_combo, false), 'requires_addon', m.requires_addon,
          'requires_stock_check', coalesce(m.requires_stock_check, false),
          'left', il."left", 'held', coalesce(il.held, false),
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
$$;

-- The page's state, now with the request clock (stage_at, ask_cancel, extended) and the quote from draft_quote.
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

revoke execute on function public.draft_quote(uuid), public.order_requests(), public.stock_checks(), public.keep_holds(uuid, jsonb, int),
  public.shop_sound(text, text), public.bot_orders_broadcast_requests() from public, anon, authenticated;
grant execute on function public.order_requests(), public.stock_checks() to authenticated;
grant execute on function public.draft_quote(uuid), public.keep_holds(uuid, jsonb, int), public.shop_sound(text, text) to service_role;
