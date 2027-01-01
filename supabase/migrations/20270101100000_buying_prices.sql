-- What each item costs, for one of what is bought (buy_unit). Admins only: staff never read buy_items, and buy_mine leaves it out.
alter table public.buy_items add column price numeric(10,2) check (price > 0);
alter table public.buy_lines add column price numeric(10,2); -- what it cost on this order, kept when the item's price changes later

-- The app before this one calls it without p_prices, which still works.
drop function public.buy_pay(uuid, numeric, text, date);
create function public.buy_pay(p_round uuid, p_amount numeric, p_how text, p_due date default null, p_prices jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_month date;
  v_category text;
  v_line uuid;
  v_record uuid;
begin
  perform public.buy_guard(true);
  r := public.buy_lock(p_round);
  if r.state = 'done' then
    raise exception 'Already paid' using errcode = 'P0001';
  elsif r.state <> 'arrived' then
    raise exception 'Check what arrived first' using errcode = 'P0001';
  end if;
  if p_how is null or p_how not in ('paid', 'later', 'drawer') then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  -- p_prices: { item id: price }, only what was different on the bill.
  if p_prices is not null then
    if jsonb_typeof(p_prices) <> 'object'
      or exists (select 1 from jsonb_each_text(p_prices) p where coalesce(p.value, '') !~ '^\d{1,7}(\.\d{1,2})?$' or p.value::numeric = 0
        or not exists (select 1 from public.buy_lines b where b.round_id = p_round and b.item_id::text = p.key and b.order_qty > 0)) then
      raise exception 'Bad request' using errcode = 'P0001';
    end if;
    update public.buy_items i set price = p.value::numeric from jsonb_each_text(p_prices) p where i.id::text = p.key;
  end if;
  if p_how <> 'drawer' then
    if p_amount is null or p_amount <= 0 or p_amount >= 10000000 then
      raise exception 'Type the amount' using errcode = 'P0001';
    end if;
    if p_how = 'later' and p_due is null then
      raise exception 'Choose a due date' using errcode = 'P0001';
    end if;
    v_month := date_trunc('month', case when p_how = 'later' then p_due else v_today end)::date;
    select coalesce(nullif(trim(category), ''), trim(name)) into v_category from public.buy_vendors where id = r.vendor_id;
    perform public.ensure_overhead_month(v_month);
    insert into public.overhead_lines (month, sector, name, position)
    values (v_month, 'groceries', v_category, (select coalesce(max(position), 0) + 1 from public.overhead_lines where month = v_month and sector = 'groceries'))
    on conflict (month, sector, name) do nothing;
    select id into v_line from public.overhead_lines where month = v_month and sector = 'groceries' and name = v_category;
    insert into public.overhead_records (line_id, amount, note, paid_date, due_date)
    values (v_line, round(p_amount, 2), 'Order ' || to_char(r.ordered_at at time zone 'Asia/Bangkok', 'FMDD Mon'),
      case when p_how = 'paid' then v_today end, case when p_how = 'later' then p_due end)
    returning id into v_record;
  end if;
  update public.buy_lines l set price = i.price from public.buy_items i where i.id = l.item_id and l.round_id = p_round and l.came_qty > 0;
  update public.buy_rounds set state = 'done', paid_how = p_how, record_id = v_record where id = p_round;
end $$;
revoke execute on function public.buy_pay(uuid, numeric, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.buy_pay(uuid, numeric, text, date, jsonb) to authenticated;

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
