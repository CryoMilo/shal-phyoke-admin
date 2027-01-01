-- Closed days: holidays an admin sets in Settings > Closed days (approved mockup, 2027-01-01-closed-days).
-- Counts move, orders on them are skipped, Pillow and the Order App say closed. Staff pay does not look here: that is is_shop_day.
create table public.closed_days (
  id uuid primary key default gen_random_uuid(),
  from_day date not null,
  to_day date not null check (to_day between from_day and from_day + 90),
  why text not null default '' check (char_length(why) <= 40),
  told_at timestamptz, -- when Mint told admins which orders it skips
  created_at timestamptz not null default now(),
  exclude using gist (daterange(from_day, to_day, '[]') with &&)
);
alter table public.closed_days enable row level security;
revoke all on public.closed_days from anon, authenticated;
grant select, delete, insert (from_day, to_day, why) on public.closed_days to authenticated;
create policy "closed_days: admin select" on public.closed_days for select to authenticated using ((select public.is_admin()));
create policy "closed_days: admin insert" on public.closed_days for insert to authenticated with check ((select public.is_admin()));
create policy "closed_days: admin delete" on public.closed_days for delete to authenticated using ((select public.is_admin()));

-- moved_from: when this count was due before a closed day moved it. shut: skipped because its order day is closed.
alter table public.buy_rounds add column moved_from timestamptz, add column shut boolean not null default false;

create function public.is_closed_day(p_day date) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.closed_days where p_day between from_day and to_day)
$$;

-- The nearest day the shop is open: after p_day (p_step 1) or before it (-1).
create function public.shop_open_day(p_day date, p_step int) returns date language sql stable security definer set search_path to '' as $$
  select d from (select p_day + n * p_step as d from generate_series(1, 400) n) x
  where public.is_shop_day(d) and not public.is_closed_day(d) limit 1
$$;

-- When the shop opens again, or null when that day is not a closed day.
create function public.shop_reopens(p_day date) returns date language sql stable security definer set search_path to '' as $$
  select case when public.is_closed_day(p_day) then public.shop_open_day(p_day, 1) end
$$;

-- The day to count for an order: its usual day, or the last open day before when that is closed.
-- Closed too late for that: the morning the shop opens again.
create function public.buy_count_on(p_order date, p_before int, p_today date default (now() at time zone 'Asia/Bangkok')::date) returns date
language plpgsql stable security definer set search_path to '' as $$
declare
  v_usual date := public.buy_count_day(p_order, p_before);
  v_day date;
begin
  if not public.is_closed_day(v_usual) then
    return v_usual;
  end if;
  v_day := public.shop_open_day(v_usual, -1);
  return case when v_day >= p_today then v_day else public.shop_open_day(v_usual, 1) end;
end $$;

-- Before the next count or order: what closed days change for the orders already open, and Mint's message.
create function public.buy_closed_days(p_now timestamptz) returns void language plpgsql security definer set search_path to '' as $$
declare
  v_day date := (p_now at time zone 'Asia/Bangkok')::date;
  c record;
  v_lines jsonb;
begin
  -- No longer closed: back as it was. One due soon gets no sound for the reminders it missed.
  update public.buy_rounds set shut = false, state = case when ready_at is null then 'counting' else 'ready' end
  where shut and state = 'skipped' and order_on = public.buy_next_order(vendor_id, p_now)
    and not exists (select 1 from public.buy_rounds o where o.vendor_id = buy_rounds.vendor_id and o.state in ('counting', 'ready'));
  update public.buy_rounds set count_by = moved_from, moved_from = null,
    sounded = case when p_now >= moved_from - interval '30 minutes' then 2 when p_now >= moved_from - interval '2 hours' then 1 else 0 end
  where state = 'counting' and moved_from is not null and not public.is_closed_day((moved_from at time zone 'Asia/Bangkok')::date);
  -- Started by hand (no count_by): left alone.
  update public.buy_rounds set state = 'skipped', shut = true
  where state in ('counting', 'ready') and count_by is not null and order_on >= v_day and public.is_closed_day(order_on);
  update public.buy_rounds set moved_from = coalesce(moved_from, count_by), sounded = 0,
    count_by = (public.shop_open_day((count_by at time zone 'Asia/Bangkok')::date, 1) + time '10:30') at time zone 'Asia/Bangkok'
  where state = 'counting' and count_by is not null and public.is_closed_day((count_by at time zone 'Asia/Bangkok')::date);

  -- On the last open morning before, while a count can still be started by hand. Added later than that: at once.
  for c in select * from public.closed_days where told_at is null and to_day >= v_day order by from_day for update loop
    continue when p_now < (public.shop_open_day(c.from_day, -1) + time '09:00') at time zone 'Asia/Bangkok';
    select jsonb_agg(jsonb_build_object('vendor', v.name, 'on', d::date) order by d, v.position) into v_lines
    from public.buy_vendors v, generate_series(greatest(c.from_day, v_day), c.to_day, interval '1 day') d
    where v.removed_at is null and not v.emergency and extract(dow from d)::smallint = any (v.days);
    update public.closed_days set told_at = p_now where id = c.id;
    if v_lines is not null then
      perform public.telegram_post('buy_closed', null, jsonb_build_object('lines', v_lines));
    end if;
  end loop;
end $$;

revoke all on function public.is_closed_day(date), public.shop_open_day(date, int), public.shop_reopens(date), public.buy_count_on(date, int, date), public.buy_closed_days(timestamptz) from public, anon, authenticated;
grant execute on function public.is_closed_day(date), public.shop_open_day(date, int), public.shop_reopens(date), public.buy_count_on(date, int, date), public.buy_closed_days(timestamptz) to service_role;

alter table public.bot_events drop constraint bot_events_kind_check;
alter table public.bot_events add constraint bot_events_kind_check
  check (kind in ('reply', 'handover', 'placed', 'feedback', 'gemini', 'off', 'error', 'page_button', 'page_closed', 'cancelled',
                  'request', 'approved', 'withdrawn', 'expired', 'timed_out'));

CREATE OR REPLACE FUNCTION public.buy_next_order(p_vendor uuid, p_now timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d::date from public.buy_vendors v,
    generate_series((p_now at time zone 'Asia/Bangkok')::date, (p_now at time zone 'Asia/Bangkok')::date + 120, interval '1 day') d
  where v.id = p_vendor and extract(dow from d)::smallint = any (v.days) and (d::date + v.order_at) at time zone 'Asia/Bangkok' > p_now
    and not public.is_closed_day(d::date)
  order by d limit 1
$function$;

CREATE OR REPLACE FUNCTION public.buy_tick(p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_day date := (p_now at time zone 'Asia/Bangkok')::date;
  v record;
  r record;
  v_order date;
  v_count date;
  v_by timestamptz;
  v_stage int;
  v_play boolean := false;
begin
  if not pg_try_advisory_xact_lock(hashtext('buy_tick')) then
    return;
  end if;

  begin
    perform public.buy_closed_days(p_now);
  exception when others then
    raise warning 'buy_tick: closed days %', sqlerrm;
  end;

  for v in select * from public.buy_vendors where removed_at is null and not emergency and days <> '{}' order by position loop
    begin
      v_order := public.buy_next_order(v.id, p_now);
      v_count := public.buy_count_on(v_order, v.days_before, v_day);
      -- Later than its usual day: the morning the shop opens again.
      v_by := (v_count + case when v_count > public.buy_count_day(v_order, v.days_before) then time '10:30' else v.count_by end) at time zone 'Asia/Bangkok';
      if p_now >= least((v_count + time '07:00') at time zone 'Asia/Bangkok', v_by - interval '2 hours')
        and not exists (select 1 from public.buy_rounds where vendor_id = v.id and order_on = v_order)
        -- Still being shared out in Assign: the first person given an item would get the whole list.
        and not exists (select 1 from public.buy_items where vendor_id = v.id and removed_at is null and employee_id is null) then
        update public.buy_rounds set state = 'skipped' where vendor_id = v.id and state in ('counting', 'ready') and order_on < v_order;
        perform public.buy_open(v.id, v_order, v_by, v_day);
      end if;
    exception when others then
      raise warning 'buy_tick: vendor % %', v.id, sqlerrm;
    end;
  end loop;

  for r in
    select b.id, b.count_by, b.sounded, x.emergency from public.buy_rounds b join public.buy_vendors x on x.id = b.vendor_id
    where b.state = 'counting'
    order by b.created_at for update of b
  loop
    begin
      if r.emergency then
        perform public.buy_settle(r.id, v_day);
        continue;
      end if;
      continue when r.count_by is null;
      v_stage := case when p_now >= r.count_by - interval '30 minutes' then 2 when p_now >= r.count_by - interval '2 hours' then 1 else 0 end;
      if v_stage > r.sounded then
        update public.buy_rounds set sounded = v_stage where id = r.id;
        v_play := true;
      end if;
    exception when others then
      raise warning 'buy_tick: round % %', r.id, sqlerrm;
    end;
  end loop;
  if v_play and not public.is_closed_day(v_day) then
    perform public.shop_sound('stock_check', 'Stock check');
  end if;
  begin
    perform public.buy_pick_checkers(v_day);
  exception when others then
    raise warning 'buy_tick: checkers %', sqlerrm;
  end;
end $function$;

CREATE OR REPLACE FUNCTION public.buy_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.buy_guard(true);
  return jsonb_build_object(
    'checkers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.turn nulls first, t.place) from public.buy_checker_turns() t), '[]'), -- whose turn is next first
    'next_checker', (select e.name from public.employees e where e.id = public.buy_next_checker((now() at time zone 'Asia/Bangkok')::date)), -- the first of them who is here today
    'vendors', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'next_order', o.d, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_on', case when o.d is not null then public.buy_count_on(o.d, v.days_before) end,
        -- Closed days: the usual count day when it moved, and an order day left out before the next one.
        'count_usual', case when o.d is not null then public.buy_count_day(o.d, v.days_before) end,
        'skipped', (select min(d)::date from generate_series((now() at time zone 'Asia/Bangkok')::date, o.d, interval '1 day') d where extract(dow from d)::smallint = any (v.days) and public.is_closed_day(d::date))) order by o.d nulls last, v.position)
      from public.buy_vendors v cross join lateral (select public.buy_next_order(v.id, now()) as d) o where v.removed_at is null and not v.emergency), '[]'),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'vendor_id', v.id, 'vendor', v.name, 'emergency', v.emergency, 'by_message', v.by_message, 'lang', v.lang, 'intro', v.intro, 'category', coalesce(nullif(trim(v.category), ''), v.name),
        'state', r.state, 'order_on', r.order_on, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_by', r.count_by, 'ready_at', r.ready_at, 'ordered_at', r.ordered_at, 'arrives_at', r.arrives_at, 'here_at', r.here_at, 'sound', v.sound, 'arrived_at', r.arrived_at, 'checker', (select e.name from public.employees e where e.id = r.checker),
        'missing', (select count(*) from public.buy_lines l where l.round_id = r.id and l.came_qty < l.order_qty),
        -- An emergency order: who answered.
        'people', case when v.emergency and r.state in ('counting', 'ready') then
            (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'items', 0, 'done', a.answer is not null) order by e.name)
             from public.employees e left join public.buy_answers a on a.round_id = r.id and a.employee_id = e.id
             where e.id in (select public.buy_emergency_team()) and (a.answer is not null or e.id not in (select public.buy_off((now() at time zone 'Asia/Bangkok')::date))))
          when r.state in ('counting', 'ready') then public.buy_people(r) end,
        'lines', (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'en', i.name_en, 'th', i.name_th, 'unit', i.unit, 'buy_unit', coalesce(i.buy_unit, i.unit), 'kind', i.kind, 'target', i.target, 'parts', i.parts, 'place', i.place,
            'person', l.person, 'from_name', (select e.name from public.employees e where e.id = l.person), 'counted', l.counted_at is not null, 'buy_name', l.buy_name, 'low', public.buy_low(i, l), 'left_parts', l.left_parts, 'need', l.need, 'order_qty', l.order_qty, 'bought', l.bought, 'came_qty', l.came_qty, 'price', i.price, 'added_name', l.added_name,
            'missed', coalesce((select b.bought is false or b.came_qty < b.order_qty from public.buy_rounds q join public.buy_lines b on b.round_id = q.id and b.item_id = i.id
              where q.vendor_id = r.vendor_id and q.id <> r.id and q.ordered_at is not null order by q.ordered_at desc limit 1), false)) order by i.position, i.name_my)
          from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id)) order by v.emergency desc, r.order_on, v.position)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where r.state not in ('done', 'skipped')), '[]'),
    -- What the last count of each item said.
    'counts', coalesce((select jsonb_object_agg(c.item_id, c.left_parts) from (select distinct on (l.item_id) l.item_id, l.left_parts from public.buy_lines l where l.counted_at is not null order by l.item_id, l.counted_at desc) c), '{}'),
    -- Below what is kept at the last count, until more of it arrives.
    'low', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'left_parts', l.left_parts)) from public.buy_items i
      cross join lateral (select c from public.buy_lines c where c.item_id = i.id and c.counted_at is not null order by c.counted_at desc limit 1) z
      cross join lateral (select (z.c).*) l
      where i.removed_at is null and public.buy_low(i, z.c)
        and not exists (select 1 from public.buy_lines a where a.item_id = i.id and a.came_at >= l.counted_at and a.came_qty > 0)), '[]'));
end $function$;

CREATE OR REPLACE FUNCTION public.buy_mine()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := public.my_employee_id();
  v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.buy_guard(false);
  return jsonb_build_object('me', v_me,
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'vendor', v.name, 'count_by', r.count_by, 'lines', x.lines) order by r.count_by nulls first, v.position)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'en', i.name_en, 'unit', i.unit, 'kind', i.kind, 'target', i.target, 'parts', i.parts,
          'place', i.place, 'left_parts', l.left_parts, 'counted', l.counted_at is not null, 'buy', l.buy_name is not null, 'helping', l.helper is not null, 'person', l.person, 'from_name', e.name) order by i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id left join public.employees e on e.id = l.person where l.round_id = r.id and coalesce(l.helper, l.person) = v_me) x
      where r.state in ('counting', 'ready') and not v.emergency and x.lines is not null), '[]'),
    -- Ordered and not here yet: only to know, nothing to do.
    'on_way', coalesce((select jsonb_agg(jsonb_build_object('round', r.id, 'vendor', v.name, 'arrives_at', r.arrives_at, 'lines', x.lines) order by r.arrives_at)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', coalesce(i.buy_unit, i.unit), 'ordered', l.order_qty) order by i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id and l.order_qty > 0) x
      where r.state = 'ordered' and r.here_at is null and x.lines is not null), '[]'),
    -- Deliveries that are my turn: every item, by whose it is.
    'arrivals', coalesce((select jsonb_agg(jsonb_build_object('round', r.id, 'vendor', v.name, 'arrives_at', r.arrives_at, 'lines', x.lines) order by r.arrives_at)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', coalesce(i.buy_unit, i.unit), 'ordered', l.order_qty, 'person', l.person, 'from_name', e.name) order by e.name nulls last, l.person, i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id left join public.employees e on e.id = l.person where l.round_id = r.id and l.order_qty > 0 and l.came_at is null) x
      where r.state = 'ordered' and r.here_at is not null and r.checker = v_me and x.lines is not null), '[]'),
    'emergency', (select jsonb_build_object('id', r.id, 'names', (select jsonb_agg(i.name_my order by i.position, i.name_my) from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id),
        'open', r.state = 'counting' and v_me in (select public.buy_emergency_team()) and v_me not in (select public.buy_off(v_day)) and not exists (select 1 from public.buy_answers a where a.round_id = r.id and a.employee_id = v_me))
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.emergency and r.state in ('counting', 'ready')),
    'coming', coalesce((select jsonb_agg(jsonb_build_object('vendor', v.name, 'count_on', public.buy_count_on(o.d, v.days_before),
        'count_by', to_char(case when public.buy_count_on(o.d, v.days_before) > public.buy_count_day(o.d, v.days_before) then time '10:30' else v.count_by end, 'HH24:MI')) order by o.d, v.position)
      from public.buy_vendors v cross join lateral (select public.buy_next_order(v.id, now()) as d) o
      where v.removed_at is null and o.d is not null and not exists (select 1 from public.buy_rounds r where r.vendor_id = v.id and r.order_on >= o.d)), '[]'),
    -- My own items, with what the last count said.
    'items', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', i.unit, 'kind', i.kind, 'parts', i.parts, 'emergency', i.emergency, 'vendor', v.name,
        'left_parts', (select l.left_parts from public.buy_lines l where l.item_id = i.id and l.counted_at is not null order by l.counted_at desc limit 1)) order by v.position nulls last, i.position, i.name_my)
      from public.buy_items i left join public.buy_vendors v on v.id = i.vendor_id where i.employee_id = v_me and i.removed_at is null), '[]'),
    -- What anyone can volunteer for.
    'help', coalesce((select jsonb_agg(jsonb_build_object('round', r.id, 'vendor', v.name, 'people', public.buy_people(r, v_me)) order by r.order_on, v.position)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      where r.state = 'counting' and not v.emergency), '[]'));
end $function$;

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
      -- A closed day, and when the shop opens again. Not why: that is for admins.
      'closed', (select jsonb_build_object('from', d, 'reopen', public.shop_reopens(d)) from (select (now() at time zone 'Asia/Bangkok')::date as d) x where public.is_closed_day(d)),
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
