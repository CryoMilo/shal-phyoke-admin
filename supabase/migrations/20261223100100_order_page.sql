-- The order page in Messenger (design: docs/overhaul/2026-12-21-order-page-design.md).
-- A page draft is Pillow's bot_orders row with source 'page'; the page reads through these token-locked functions
-- and acts through the messenger function's /page routes. Stamps and coupons are worked out from page orders.

create table public.order_page_links (
  token text primary key check (length(token) = 32),
  psid text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index order_page_links_psid_idx on public.order_page_links (psid, created_at desc);
alter table public.order_page_links enable row level security;
revoke all on public.order_page_links from anon, authenticated;

alter table public.bot_orders
  add column source text not null default 'chat' check (source in ('chat', 'page')),
  add column stock_done boolean,
  add column fee_done boolean,
  add column wait_started_at timestamptz,
  add column slip_at timestamptz,      -- slip uploaded on the page
  add column reminded_at timestamptz,  -- the customer last asked the shop to check the payment
  add column notes text check (length(notes) <= 600),
  add column sold_out jsonb not null default '[]',
  add column phone text,
  add column coupon boolean not null default false,
  add column asks jsonb not null default '[]'; -- the stock questions sent for this page draft, buttons point at their index

-- Shop settings for the page: in-house delivery places (seeded from Pillow's list), the special-request ticks,
-- 1 stamp per ฿100 of food, 10 stamps = a ฿69 coupon (Damian's paper card).
insert into public.app_settings (key, value) values ('order_page', jsonb_build_object(
  'places', '[{"place":"Rich Park","fee":20},{"place":"Lumpini A","fee":20},{"place":"Lumpini B","fee":20},{"place":"Lumpini Huamak","fee":20},{"place":"The Rich","fee":20},{"place":"Blitz A","fee":20},{"place":"Blitz B","fee":20},{"place":"Blitz C","fee":20},{"place":"Rye A","fee":10},{"place":"Rye B","fee":10}]'::jsonb,
  'ticks', '[{"key":"cutlery","my":"ဇွန်း ခက်ရင်း ထည့်ပေးပါ","en":"Add cutlery"}]'::jsonb,
  'stamp_per', 100, 'coupon_stamps', 10, 'coupon_value', 69))
on conflict (key) do nothing;
update public.app_settings set value = value || '{"mode":"gemini"}'::jsonb where key = 'pillow' and not value ? 'mode';

-- Page mode logs each button it sends; buttonPlan reads them.
alter table public.bot_events drop constraint bot_events_kind_check;
alter table public.bot_events add constraint bot_events_kind_check
  check (kind in ('reply', 'handover', 'placed', 'feedback', 'gemini', 'off', 'error', 'page_button'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-slips', 'order-slips', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- Damian's pictures for the page's home cards (popular.webp, cat-<category>.webp). Public: they are the menu.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-page', 'order-page', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Prices exactly as the POS: write the lines on a scratch order, read the numbers, roll it back.
create function public.quote_lines(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_out jsonb;
  v_sub numeric(10,2);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_disc numeric(10,2);
begin
  begin
    insert into public.orders (id, order_number, client_request_id, order_type, payment_status, created_by_name)
    values (v_id, 'quote', v_id, 'takeaway', 'unpaid', 'quote');
    perform public.write_order_lines(v_id, jsonb_build_object('lines', p -> 'lines', 'delivery_fee', 0));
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
$$;

-- Stamps of one chat: placed page orders that were not cancelled. 10 stamps make a coupon; used coupons come off.
create function public.stamp_status(p_psid text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (select value from public.app_settings where key = 'order_page'),
  placed as (
    select d.coupon, o.subtotal from public.bot_orders d join public.orders o on o.id = d.order_id
    where d.psid = p_psid and d.source = 'page' and o.pos_order_status <> 'cancelled'
  ),
  n as (
    select coalesce(sum(floor(p.subtotal / ((select value from s) ->> 'stamp_per')::numeric)), 0)::int as stamps,
           count(*) filter (where p.coupon)::int as used
    from placed p
  )
  select jsonb_build_object(
    'stamps', n.stamps,
    'card', n.stamps % ((select value from s) ->> 'coupon_stamps')::int,
    'coupons', n.stamps / ((select value from s) ->> 'coupon_stamps')::int - n.used,
    'used', n.used,
    'per', ((select value from s) ->> 'coupon_stamps')::int,
    'value', ((select value from s) ->> 'coupon_value')::numeric)
  from n;
$$;

create function public.order_page_psid(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select psid from public.order_page_links where token = p_token and expires_at > now();
$$;

-- The menu for a link: dishes with add-ons, combo steps, what is left, the popular ones, places and hours.
create function public.order_page_menu(p_token text) returns jsonb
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
                  and d.status in ('collecting', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait') order by d.created_at desc limit 1))),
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

-- The customer's newest page draft, its quote and hold, their saved place, notes from their past orders, and stamps.
create function public.order_page_state(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_psid text := public.order_page_psid(p_token);
  d public.bot_orders;
  v_quote jsonb;
  v_cust public.customers;
  v_order public.orders;
  v_track text;
begin
  if v_psid is null then
    return null;
  end if;
  select * into d from public.bot_orders where psid = v_psid order by created_at desc limit 1;
  select * into v_cust from public.customers where messenger_psid = v_psid;
  if d.id is not null and jsonb_array_length(d.items) > (select count(*) from jsonb_array_elements(d.sold_out)) then
    begin
      v_quote := public.quote_lines(jsonb_build_object(
        'lines', (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
                  where not d.sold_out @> to_jsonb(i.ordinality - 1)),
        'delivery_fee', coalesce(d.fee, 0),
        'discount_amount', case when d.coupon then (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page') else 0 end));
    exception when others then
      v_quote := jsonb_build_object('error', sqlerrm);
    end;
  end if;
  if d.order_id is not null then
    select * into v_order from public.orders where id = d.order_id;
    select token into v_track from public.order_links where order_id = d.order_id;
  end if;
  return jsonb_build_object(
    'draft', case when d.id is null then null else jsonb_build_object(
      'id', d.id, 'status', d.status, 'source', d.source, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'pay', d.pay, 'coupon', d.coupon,
      'stock_done', d.stock_done, 'fee_done', d.fee_done, 'wait_started_at', d.wait_started_at, 'slip_at', d.slip_at, 'reminded_at', d.reminded_at, 'notes', d.notes,
      'slip', d.slip_url is not null, 'created_at', d.created_at,
      'hold_until', (select max(h.until) from public.stock_holds h where h.draft_id = d.id and h.until > now()),
      'held', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(s.name_burmese, m.name_burmese), 'qty', h.qty, 'until', h.until)), '[]')
               from public.stock_holds h left join public.shared_items s on h.kind = 'shared' and s.id = h.source_id
               left join public.menu_items m on h.kind = 'dish' and m.id = h.source_id
               where h.draft_id = d.id and h.until > now()),
      'order_number', v_order.order_number, 'track_token', v_track) end,
    'id', d.id,
    'quote', v_quote,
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

-- What each menu item counts against (shared items, else the dish itself), for Pillow's stock questions.
create function public.order_page_sources(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(id, srcs), '{}') from (
    select m.id, coalesce((
      select jsonb_agg(jsonb_build_object('kind', ss.kind, 'source_id', ss.source_id, 'uses', ss.uses,
               'name', coalesce(si.name_burmese, sm.name_burmese)))
      from public.stock_sources(m.id) ss
      left join public.shared_items si on ss.kind = 'shared' and si.id = ss.source_id
      left join public.menu_items sm on ss.kind = 'dish' and sm.id = ss.source_id), '[]') as srcs
    from public.menu_items m where m.id = any(p_ids)) x;
$$;

-- Page drafts still waiting on a check 2 minutes after the waiting screen showed.
create function public.order_page_late() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.bot_orders
  where source = 'page' and status in ('stock_wait', 'fee_wait') and wait_started_at < now() - interval '2 minutes';
$$;

create function public.order_page_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
  v_id uuid;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  for v_id in select public.order_page_late() loop
    perform net.http_post(
      url := v_url || '/functions/v1/messenger/event',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
      body := jsonb_build_object('kind', 'page_timeout', 'draft_id', v_id),
      timeout_milliseconds := 30000);
  end loop;
end;
$$;
select cron.schedule('order-page-timeouts', '* * * * *', $$select public.order_page_timeouts()$$);

-- Pillow's order placing, now also carrying the page's notes, phone and coupon (the rest as 20261222100000).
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
    elsif nullif(trim(d.phone), '') is not null then
      update public.customers set phone = trim(d.phone) where id = v_customer and coalesce(phone, '') = '';
    end if;

    insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method, created_by_name)
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'takeaway' end::public.order_type,
            case when d.pay = 'cod' then 'unpaid' else 'paid' end::public.payment_status,
            case when d.pay = 'cod' then null else 'qr' end::public.payment_method,
            case when d.source = 'page' then 'Order page' else 'Messenger bot' end)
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
      if d.coupon then
        -- One coupon, never more than the food.
        select * into v_order from public.orders where id = v_order.id;
        perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee,
          'discount_amount', least(v_order.subtotal, (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page'))));
      end if;
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end,
                                         case when d.coupon then 'Stamp coupon' end,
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

revoke execute on function public.quote_lines(jsonb), public.stamp_status(text), public.order_page_psid(text),
  public.order_page_menu(text), public.order_page_state(text), public.order_page_late(), public.order_page_timeouts(), public.order_page_sources(uuid[]) from public, anon, authenticated;
grant execute on function public.order_page_menu(text), public.order_page_state(text) to anon, authenticated, service_role;
grant execute on function public.quote_lines(jsonb), public.stamp_status(text), public.order_page_psid(text), public.order_page_late(), public.order_page_sources(uuid[]) to service_role;
