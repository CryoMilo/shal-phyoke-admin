-- An admin can cancel a count that is still open. buy_tick doesn't open it again: the order already has a round.
CREATE OR REPLACE FUNCTION public.buy_close(p_round uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(true);
  r := public.buy_lock(p_round);
  if r.state not in ('counting', 'ready') then
    raise exception 'Reload the page' using errcode = 'P0001';
  end if;
  update public.buy_rounds set state = 'skipped' where id = p_round;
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
    'vendors', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'next_order', o.d, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_on', case when o.d is not null then public.buy_count_on(o.d, v.days_before) end,
        -- Closed days: the usual count day when it moved, and an order day left out before the next one.
        'count_usual', case when o.d is not null then public.buy_count_day(o.d, v.days_before) end,
        'skipped', (select min(d)::date from generate_series((now() at time zone 'Asia/Bangkok')::date, o.d, interval '1 day') d where extract(dow from d)::smallint = any (v.days) and public.is_closed_day(d::date)),
        -- Its count was cancelled or closed: it does not open again by itself.
        'count_closed', coalesce((select bool_and(r.state = 'skipped') from public.buy_rounds r where r.vendor_id = v.id and r.order_on = o.d), false)) order by o.d nulls last, v.position)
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
end $function$
;
