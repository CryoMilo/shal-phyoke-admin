-- Arrivals (docs/overhaul/2026-12-29-buying-system-design.md): the arrival time only tells staff what is due.
-- An admin says "It's here": that picks who checks it and plays the vendor's sound on the shop speaker.

alter table public.buy_vendors add column sound text not null default 'any_delivery' check (sound ~ '^[a-z_]{1,30}$'); -- a sound print-bridge has
update public.buy_vendors set sound = lower(replace(name, ' ', '_')) where name in ('Makro', 'Myanmar Zayy', 'Veg', 'Packaging', 'Rice noodles');
grant insert (sound), update (sound) on public.buy_vendors to authenticated;

alter table public.buy_rounds add column here_at timestamptz; -- when an admin said it is here
update public.buy_rounds set checker = null, checker_at = null where state = 'ordered'; -- picked by the clock: that turn was not used

-- Whose turn it is among those here that day.
create function public.buy_next_checker(p_day date) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.buy_checker_turns() t where t.id not in (select public.buy_off(p_day)) order by t.turn nulls first, t.place limit 1
$$;

-- Only deliveries that are here. Still runs every minute, for a checker who is off or gone after being picked.
CREATE OR REPLACE FUNCTION public.buy_pick_checkers(p_day date DEFAULT ((now() AT TIME ZONE 'Asia/Bangkok'::text))::date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_next uuid;
begin
  perform pg_advisory_xact_lock(hashtext('buy_pick_checkers')); -- two at once would give one person both
  for r in
    select b.id from public.buy_rounds b
    where b.state = 'ordered' and b.here_at is not null
      and not exists (select 1 from public.buy_checker_turns() t where t.id = b.checker and t.id not in (select public.buy_off(p_day)))
    order by b.here_at for update of b skip locked
  loop
    v_next := public.buy_next_checker(p_day);
    update public.buy_rounds set checker = v_next, checker_at = case when v_next is not null then clock_timestamp() end
    where id = r.id and checker is distinct from v_next;
  end loop;
end $function$
;

create function public.buy_here(p_round uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(true);
  r := public.buy_lock(p_round);
  if r.state <> 'ordered' or r.here_at is not null then
    raise exception 'Already here' using errcode = 'P0001';
  end if;
  update public.buy_rounds set here_at = now() where id = p_round;
  perform public.buy_pick_checkers();
  perform public.shop_sound(sound, name) from public.buy_vendors where id = r.vendor_id;
end $$;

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
    'coming', coalesce((select jsonb_agg(jsonb_build_object('vendor', v.name, 'count_on', public.buy_count_day(o.d, v.days_before), 'count_by', to_char(v.count_by, 'HH24:MI')) order by o.d, v.position)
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
end $function$
;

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
    'vendors', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'next_order', o.d, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_on', case when o.d is not null then public.buy_count_day(o.d, v.days_before) end) order by o.d nulls last, v.position)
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
            'person', l.person, 'from_name', (select e.name from public.employees e where e.id = l.person), 'counted', l.counted_at is not null, 'buy_name', l.buy_name, 'low', public.buy_low(i, l), 'left_parts', l.left_parts, 'need', l.need, 'order_qty', l.order_qty, 'bought', l.bought, 'came_qty', l.came_qty, 'added_name', l.added_name,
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
end $function$
;

revoke execute on function public.buy_next_checker(date), public.buy_here(uuid) from public, anon, authenticated;
grant execute on function public.buy_here(uuid) to authenticated;
