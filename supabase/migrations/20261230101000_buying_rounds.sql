-- Buying system: every decision about a round (docs/overhaul/2026-12-29-buying-system-design.md).
-- counting -> ready -> ordered -> arrived -> done; skipped: its order day passed and nobody ordered.

-- ── Who and when ──

-- Who takes part: active people with at least one item.
create function public.buy_team() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct e.id from public.employees e join public.buy_items i on i.employee_id = e.id
  where e.is_active and i.removed_at is null
$$;

-- Who an emergency order asks: those of them with at least one item that can be bought in an emergency.
create function public.buy_emergency_team() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct t from public.buy_team() t join public.buy_items i on i.employee_id = t where i.emergency and i.removed_at is null
$$;

-- Away the whole day. A half day (0.5) still counts.
create function public.buy_off(p_day date) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select employee_id from public.employee_absences where absence_date = p_day and status = 'approved' group by employee_id having sum(points) >= 1
$$;

create function public.buy_actor() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(e.name, a.username) from public.shop_accounts a left join public.employees e on e.id = a.employee_id where a.id = auth.uid()), 'Admin')
$$;

-- The day an order is counted: some days before it, moved back to the last day the shop is open.
create function public.buy_count_day(p_order date, p_before int) returns date
language plpgsql stable security definer set search_path = '' as $$
declare
  v_open int[] := coalesce((select array(select jsonb_array_elements_text(value -> 'openingDays')::int) from public.app_settings
                            where key = 'sidebar_permissions' and jsonb_typeof(value -> 'openingDays') = 'array'), '{1,2,3,4,5,6}');
  v_day date := p_order - p_before;
begin
  for i in 1..6 loop
    exit when extract(dow from v_day)::int = any (v_open);
    v_day := v_day - 1;
  end loop;
  return v_day;
end $$;

-- The next order day whose order time has not passed; null when the vendor has no order days.
create function public.buy_next_order(p_vendor uuid, p_now timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select d::date from public.buy_vendors v,
    generate_series((p_now at time zone 'Asia/Bangkok')::date, (p_now at time zone 'Asia/Bangkok')::date + 7, interval '1 day') d
  where v.id = p_vendor and extract(dow from d)::smallint = any (v.days) and (d::date + v.order_at) at time zone 'Asia/Bangkok' > p_now
  order by d limit 1
$$;

-- ── Inside a round ──

-- Deals someone's open lines out to the people who are here, at random and evenly: counts while counting, checks once
-- ordered. p_from null: lines nobody has. Nobody else here: they stay where they are.
create function public.buy_deal(p_round uuid, p_from uuid, p_reason text, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
  v_people uuid[];
  v_from text := (select name from public.employees where id = p_from);
  v_result jsonb;
begin
  select state into v_state from public.buy_rounds where id = p_round;
  select array_agg(t order by random()) into v_people from public.buy_team() t
  where t is distinct from p_from and t not in (select public.buy_off(p_day));
  if v_people is null or v_state not in ('counting', 'ordered') then
    return jsonb_build_object('moved', 0, 'to', '[]'::jsonb);
  end if;
  with open as (
    select item_id, v_people[(row_number() over (order by random()) - 1) % cardinality(v_people) + 1] as who
    from public.buy_lines
    where round_id = p_round and case v_state
      when 'counting' then counter is not distinct from p_from and counted_at is null
      else checker is not distinct from p_from and came_at is null and order_qty > 0 end
  ), moved as (
    update public.buy_lines l set
      counter = case when v_state = 'counting' then o.who else l.counter end,
      checker = case when v_state = 'ordered' then o.who else l.checker end,
      from_name = v_from, from_reason = case when v_from is not null then p_reason end
    from open o where l.round_id = p_round and l.item_id = o.item_id
    returning o.who
  )
  select jsonb_build_object('moved', (select count(*) from moved),
    'to', coalesce((select jsonb_agg(e.name order by e.name) from public.employees e where e.id in (select who from moved)), '[]'))
  into v_result;
  return v_result;
end $$;

-- What an emergency list says in Telegram.
create function public.buy_emergency_list(p_round uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lines', jsonb_agg(jsonb_build_object('name', i.name_my, 'qty', l.need, 'unit', coalesce(i.buy_unit, i.unit)) order by i.position, i.name_my),
    'by', (select string_agg(distinct added_name, ', ') from public.buy_lines where round_id = p_round))
  from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = p_round
$$;

-- counting -> ready once the last count or answer is in. The caller holds the round's lock, so Mint says it once.
create function public.buy_settle(p_round uuid, p_day date default (now() at time zone 'Asia/Bangkok')::date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_vendor public.buy_vendors;
begin
  select v.* into v_vendor from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where r.id = p_round and r.state = 'counting';
  if v_vendor.id is null then
    return;
  end if;
  if v_vendor.emergency then
    if exists (select 1 from public.buy_emergency_team() t where t not in (select public.buy_off(p_day))
               and not exists (select 1 from public.buy_answers a where a.round_id = p_round and a.employee_id = t)) then
      return;
    end if;
    perform public.telegram_post('buy_emergency', null, public.buy_emergency_list(p_round));
  else
    if exists (select 1 from public.buy_lines where round_id = p_round and counted_at is null) then
      return;
    end if;
    perform public.telegram_post('buy_ready', null, (select jsonb_build_object('vendor', v_vendor.name,
      'people', count(distinct counted_name), 'items', count(*) filter (where need > 0)) from public.buy_lines where round_id = p_round));
  end if;
  update public.buy_rounds set state = 'ready', ready_at = now() where id = p_round;
end $$;

-- How many to buy: what is kept, minus what is left, minus what is already on the way, in whole packs.
-- An order nobody checked in stops counting 24 hours after it was due, so it can't hold back buying for ever.
create function public.buy_need(p_item uuid, p_left numeric, p_word text) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, case when i.kind = 'words' then case when p_word in ('out', 'low') then i.usual_qty else 0 end
                     else ceil(greatest(0, i.target - p_left) / i.pack_size)::int end
    - coalesce((select sum(l.order_qty)::int from public.buy_lines l join public.buy_rounds r on r.id = l.round_id
                where l.item_id = i.id and r.state = 'ordered' and l.came_at is null and now() < r.arrives_at + interval '24 hours'), 0))
  from public.buy_items i where i.id = p_item
$$;

create function public.buy_open(p_vendor uuid, p_order date, p_count_by timestamptz, p_day date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_round uuid;
begin
  if not exists (select 1 from public.buy_items i where i.vendor_id = p_vendor and i.removed_at is null and i.employee_id in (select public.buy_team())) then
    return null;
  end if;
  insert into public.buy_rounds (vendor_id, order_on, count_by) values (p_vendor, p_order, p_count_by) returning id into v_round;
  insert into public.buy_lines (round_id, item_id, counter)
  select v_round, i.id, i.employee_id from public.buy_items i where i.vendor_id = p_vendor and i.removed_at is null;
  perform public.buy_hand_out(v_round, p_day);
  perform public.telegram_post('buy_count', null, jsonb_build_object('vendor', (select name from public.buy_vendors where id = p_vendor), 'count_by', p_count_by));
  return v_round;
end $$;

-- Lines of people who are away, have left, or that nobody has go to someone who is here.
create function public.buy_hand_out(p_round uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select distinct x.who from public.buy_rounds b join public.buy_lines l on l.round_id = b.id
    cross join lateral (select case when b.state = 'counting' then l.counter else l.checker end as who) x
    where b.id = p_round and case when b.state = 'counting' then l.counted_at is null else l.came_at is null and l.order_qty > 0 end
      and (x.who is null or x.who in (select public.buy_off(p_day)) or not exists (select 1 from public.employees e where e.id = x.who and e.is_active))
  loop
    perform public.buy_deal(p_round, r.who, 'off', p_day);
  end loop;
end $$;

-- ── Every minute ──
create function public.buy_tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (p_now at time zone 'Asia/Bangkok')::date;
  v record;
  r record;
  v_order date;
  v_count date;
  v_stage int;
  v_play boolean := false;
begin
  if not pg_try_advisory_xact_lock(hashtext('buy_tick')) then
    return;
  end if;

  for v in select * from public.buy_vendors where removed_at is null and not emergency and days <> '{}' order by position loop
    begin
      v_order := public.buy_next_order(v.id, p_now);
      v_count := public.buy_count_day(v_order, v.days_before);
      if p_now >= least((v_count + time '07:00') at time zone 'Asia/Bangkok', (v_count + v.count_by) at time zone 'Asia/Bangkok' - interval '2 hours')
        and not exists (select 1 from public.buy_rounds where vendor_id = v.id and order_on = v_order)
        -- Still being shared out in Assign: the first person given an item would get the whole list.
        and not exists (select 1 from public.buy_items where vendor_id = v.id and removed_at is null and employee_id is null) then
        update public.buy_rounds set state = 'skipped' where vendor_id = v.id and state in ('counting', 'ready') and order_on < v_order;
        perform public.buy_open(v.id, v_order, (v_count + v.count_by) at time zone 'Asia/Bangkok', v_day);
      end if;
    exception when others then
      raise warning 'buy_tick: vendor % %', v.id, sqlerrm;
    end;
  end loop;

  for r in
    select b.id, b.state, b.count_by, b.sounded, x.emergency from public.buy_rounds b join public.buy_vendors x on x.id = b.vendor_id
    where b.state = 'counting' or (b.state = 'ordered' and (b.arrives_at at time zone 'Asia/Bangkok')::date <= v_day)
    order by b.created_at for update of b
  loop
    begin
      if r.emergency and r.state = 'counting' then
        perform public.buy_settle(r.id, v_day);
        continue;
      end if;
      perform public.buy_hand_out(r.id, v_day);
      continue when r.state <> 'counting' or r.count_by is null;
      v_stage := case when p_now >= r.count_by - interval '30 minutes' then 2 when p_now >= r.count_by - interval '2 hours' then 1 else 0 end;
      if v_stage > r.sounded then
        update public.buy_rounds set sounded = v_stage where id = r.id;
        v_play := true;
      end if;
    exception when others then
      raise warning 'buy_tick: round % %', r.id, sqlerrm;
    end;
  end loop;
  if v_play then
    perform public.shop_sound('stock_check', 'Stock check');
  end if;
end $$;

-- ── Staff and admins ──

create function public.buy_guard(p_admin boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.jwt_role() <> 'admin' and (p_admin or public.jwt_role() <> 'staff') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

create function public.buy_lock(p_round uuid) returns public.buy_rounds
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  select * into r from public.buy_rounds where id = p_round for update;
  if r.id is null then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  return r;
end $$;

create function public.buy_start(p_vendor uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.buy_vendors;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_order date;
  v_round uuid;
begin
  perform public.buy_guard(true);
  select * into v from public.buy_vendors where id = p_vendor and removed_at is null and not emergency for update;
  if v.id is null then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.buy_rounds where vendor_id = p_vendor and state in ('counting', 'ready')) then
    raise exception 'Already counting' using errcode = 'P0001';
  end if;
  -- Started on its own count day: this is that order, so the minute job won't open a second one.
  v_order := public.buy_next_order(p_vendor, now());
  if v_order is null or public.buy_count_day(v_order, v.days_before) > v_today then
    v_order := v_today;
  end if;
  v_round := public.buy_open(p_vendor, v_order, null, v_today);
  if v_round is null then
    raise exception 'Give its items to someone first' using errcode = 'P0001';
  end if;
  perform public.shop_sound('stock_check', 'Stock check');
  return v_round;
end $$;

create function public.buy_hand_over(p_round uuid, p_employee uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  perform public.buy_lock(p_round);
  return public.buy_deal(p_round, p_employee, 'handed', (now() at time zone 'Asia/Bangkok')::date);
end $$;

-- p_counts: [{ item, parts: ["5", "0"] }], one value for an item without parts:
-- a number, 1/2, "3+" (that many or more), or out / low / have for items counted in words.
create function public.buy_save_count(p_round uuid, p_counts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  c record;
  v_item public.buy_items;
  v_line public.buy_lines;
  v_part text;
  v_left numeric;
begin
  perform public.buy_guard(false);
  r := public.buy_lock(p_round);
  if r.state not in ('counting', 'ready') then
    raise exception 'Already ordered' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' or jsonb_array_length(p_counts) = 0 then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  for c in select value ->> 'item' as item, value -> 'parts' as parts from jsonb_array_elements(p_counts) loop
    select * into v_line from public.buy_lines where round_id = p_round and item_id::text = c.item;
    if v_line.item_id is null or (public.jwt_role() <> 'admin' and v_line.counter is distinct from public.my_employee_id()) then
      raise exception 'This item was given to someone else. Reload the page' using errcode = '42501';
    end if;
    select * into v_item from public.buy_items where id = v_line.item_id;
    if jsonb_typeof(c.parts) is distinct from 'array' or jsonb_array_length(c.parts) <> coalesce(cardinality(v_item.parts), 1) then
      raise exception 'Bad request' using errcode = 'P0001';
    end if;
    v_left := 0;
    for v_part in select jsonb_array_elements_text(c.parts) loop
      if v_item.kind = 'words' then
        if v_part is null or v_part not in ('out', 'low', 'have') then
          raise exception 'Bad request' using errcode = 'P0001';
        end if;
      elsif v_part ~ '^\d{1,4}\+$' then
        v_left := v_left + greatest(v_item.target, rtrim(v_part, '+')::numeric);
      elsif v_part = '1/2' then
        v_left := v_left + 0.5;
      elsif v_part ~ '^\d{1,4}([.]\d{1,2})?$' then
        v_left := v_left + v_part::numeric;
      else
        raise exception 'Bad request' using errcode = 'P0001';
      end if;
    end loop;
    update public.buy_lines set left_parts = c.parts, need = public.buy_need(item_id, v_left, c.parts ->> 0),
      counted_at = now(), counted_name = public.buy_actor()
    where round_id = p_round and item_id = v_line.item_id;
  end loop;
  perform public.buy_settle(p_round);
end $$;

-- p_lines: [{ item, qty, bought }]. qty 0: not wanted after all. bought false: couldn't get it, so it shows as missed next time.
create function public.buy_order(p_round uuid, p_lines jsonb, p_arrives timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(true);
  r := public.buy_lock(p_round);
  if r.state = 'counting' then
    raise exception 'Not everyone has counted' using errcode = 'P0001';
  elsif r.state <> 'ready' then
    raise exception 'Already ordered' using errcode = 'P0001';
  end if;
  if p_arrives is null or jsonb_typeof(p_lines) is distinct from 'array'
    or exists (select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'qty', '') !~ '^\d{1,3}$' or jsonb_typeof(l -> 'bought') is distinct from 'boolean') then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  update public.buy_lines b set
    bought = case when (l.value ->> 'qty')::int > 0 then (l.value ->> 'bought')::boolean end,
    order_qty = case when (l.value ->> 'bought')::boolean then (l.value ->> 'qty')::int else 0 end,
    checker = b.counter, from_name = null, from_reason = null
  from jsonb_array_elements(p_lines) l where b.round_id = p_round and b.item_id::text = l.value ->> 'item';
  if not exists (select 1 from public.buy_lines where round_id = p_round and order_qty > 0) then
    raise exception 'Nothing to order' using errcode = 'P0001';
  end if;
  update public.buy_rounds set state = 'ordered', ordered_at = now(), arrives_at = p_arrives where id = p_round;
end $$;

-- Everything is still there, or a false alarm: the round ends without an order.
create function public.buy_close(p_round uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(true);
  r := public.buy_lock(p_round);
  if r.state <> 'ready' then
    raise exception 'Reload the page' using errcode = 'P0001';
  end if;
  update public.buy_rounds set state = 'skipped' where id = p_round;
end $$;

-- p_lines: [{ item, came }]; 0: it didn't come. The last one checked ends the arrival; Mint reports only what is missing.
create function public.buy_save_arrival(p_round uuid, p_lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  v_missing jsonb;
begin
  perform public.buy_guard(false);
  r := public.buy_lock(p_round);
  if r.state <> 'ordered' then
    raise exception 'Already checked' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0
    or exists (select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'came', '') !~ '^\d{1,3}$') then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where not exists (select 1 from public.buy_lines b
      where b.round_id = p_round and b.item_id::text = l ->> 'item' and b.order_qty > 0
        and (public.jwt_role() = 'admin' or b.checker = public.my_employee_id()))) then
    raise exception 'This item was given to someone else. Reload the page' using errcode = '42501';
  end if;
  update public.buy_lines b set came_qty = (l.value ->> 'came')::int, came_at = now(), came_name = public.buy_actor()
  from jsonb_array_elements(p_lines) l where b.round_id = p_round and b.item_id::text = l.value ->> 'item';
  if exists (select 1 from public.buy_lines where round_id = p_round and order_qty > 0 and came_at is null) then
    return;
  end if;
  update public.buy_rounds set state = 'arrived', arrived_at = now() where id = p_round;
  select jsonb_agg(jsonb_build_object('name', i.name_my, 'ordered', b.order_qty, 'came', b.came_qty, 'unit', coalesce(i.buy_unit, i.unit)) order by i.position, i.name_my)
    into v_missing
  from public.buy_lines b join public.buy_items i on i.id = b.item_id where b.round_id = p_round and b.came_qty < b.order_qty;
  if v_missing is not null then
    perform public.telegram_post('buy_missing', null, jsonb_build_object('vendor', (select name from public.buy_vendors where id = r.vendor_id), 'lines', v_missing,
      'by', (select string_agg(distinct came_name, ', ') from public.buy_lines where round_id = p_round)));
  end if;
end $$;

-- My arrival list goes to whoever is checking.
create function public.buy_send_arrival(p_round uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.my_employee_id();
begin
  perform public.buy_guard(false);
  perform public.buy_lock(p_round);
  if v_me is null or p_to = v_me or p_to not in (select public.buy_team()) or p_to in (select public.buy_off((now() at time zone 'Asia/Bangkok')::date)) then
    raise exception 'Choose someone who is here' using errcode = 'P0001';
  end if;
  update public.buy_lines set checker = p_to, from_name = public.buy_actor(), from_reason = 'sent'
  where round_id = p_round and checker = v_me and came_at is null and order_qty > 0;
end $$;

-- Paid or later: a record in Overheads › Groceries, in the month of the payment or its due date.
-- From the drawer: nothing, it is already in Daily expenses.
create function public.buy_pay(p_round uuid, p_amount numeric, p_how text, p_due date default null) returns void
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
  update public.buy_rounds set state = 'done', paid_how = p_how, record_id = v_record where id = p_round;
end $$;

-- The items stay, without a vendor, until an admin gives them a new one. Returns how many.
create function public.buy_delete_vendor(p_vendor uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_items int;
begin
  perform public.buy_guard(true);
  perform 1 from public.buy_vendors where id = p_vendor and removed_at is null and not emergency for update;
  if not found then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.buy_rounds where vendor_id = p_vendor and state not in ('done', 'skipped')) then
    raise exception 'Finish its open order first' using errcode = 'P0001';
  end if;
  update public.buy_vendors set removed_at = now() where id = p_vendor;
  update public.buy_items set vendor_id = null where vendor_id = p_vendor and removed_at is null;
  get diagnostics v_items = row_count;
  return v_items;
end $$;

-- p: { item id: employee id }. Dropping items on someone, or Share evenly.
create function public.buy_assign(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  if exists (select 1 from jsonb_each_text(p) x where not exists (select 1 from public.employees e where e.id::text = x.value and e.is_active)) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  update public.buy_items i set employee_id = x.value::uuid from jsonb_each_text(p) x where i.id::text = x.key;
end $$;

-- ── Emergency orders ──

-- The open emergency round, locked, or null.
create function public.buy_emergency_round() returns public.buy_rounds
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform 1 from public.buy_vendors where emergency for update; -- two people starting at once share one round
  select b.* into r from public.buy_rounds b join public.buy_vendors v on v.id = b.vendor_id where v.emergency and b.state in ('counting', 'ready') for update of b;
  return r;
end $$;

-- Adding an item answers for the person who counts it and for whoever added it.
create function public.buy_emergency_add(p_items uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  v_new boolean;
  v_added int;
begin
  perform public.buy_guard(false);
  if coalesce(cardinality(p_items), 0) = 0
    or exists (select 1 from unnest(p_items) x where not exists (select 1 from public.buy_items i where i.id = x and i.emergency and i.removed_at is null)) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  r := public.buy_emergency_round();
  v_new := r.id is null;
  if v_new then
    insert into public.buy_rounds (vendor_id, order_on, sounded) select id, (now() at time zone 'Asia/Bangkok')::date, 2 from public.buy_vendors where emergency returning * into r;
  end if;
  insert into public.buy_lines (round_id, item_id, counter, need, added_name)
  select r.id, i.id, coalesce((select e.id from public.employees e where e.id = i.employee_id and e.is_active), public.my_employee_id()),
    greatest(1, case when i.kind = 'words' then i.usual_qty else ceil(i.target / i.pack_size)::int end), public.buy_actor()
  from public.buy_items i where i.id = any (p_items)
  on conflict do nothing;
  get diagnostics v_added = row_count;
  insert into public.buy_answers (round_id, employee_id, answer, by_name)
  select r.id, t, 'added', public.buy_actor() from public.buy_emergency_team() t
  where t = public.my_employee_id() or t in (select employee_id from public.buy_items where id = any (p_items))
  on conflict (round_id, employee_id) do update set answer = 'added', by_name = excluded.by_name;
  if v_new then
    perform public.shop_sound('stock_check', 'Stock check');
    perform public.telegram_post('buy_emergency_open', null, jsonb_build_object('items', (select string_agg(name_my, ', ' order by position, name_my) from public.buy_items where id = any (p_items))));
  end if;
  if r.state = 'ready' and v_added > 0 then
    perform public.telegram_post('buy_emergency', null, public.buy_emergency_list(r.id)); -- the admins already have the shorter list
  end if;
  perform public.buy_settle(r.id);
  return r.id;
end $$;

create function public.buy_emergency_qty(p_item uuid, p_qty int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(false);
  r := public.buy_emergency_round();
  if r.id is null or p_qty is null or p_qty not between 0 and 999 then
    raise exception 'Reload the page' using errcode = 'P0001';
  end if;
  if p_qty > 0 then
    update public.buy_lines set need = p_qty where round_id = r.id and item_id = p_item;
  elsif (select count(*) from public.buy_lines where round_id = r.id) > 1 then
    delete from public.buy_lines where round_id = r.id and item_id = p_item;
  else
    raise exception 'Keep at least one item' using errcode = 'P0001';
  end if;
end $$;

create function public.buy_emergency_pass(p_people uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(false);
  r := public.buy_emergency_round();
  if r.id is null then
    raise exception 'Reload the page' using errcode = 'P0001';
  end if;
  insert into public.buy_answers (round_id, employee_id, answer, by_name)
  select r.id, t, 'passed', public.buy_actor() from public.buy_emergency_team() t where t = any (p_people)
  on conflict do nothing;
  perform public.buy_settle(r.id);
end $$;

-- What can be bought in an emergency, and the open order with its items and answers.
create function public.buy_emergency() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.buy_guard(false);
  select b.* into r from public.buy_rounds b join public.buy_vendors v on v.id = b.vendor_id where v.emergency and b.state in ('counting', 'ready');
  return jsonb_build_object('id', r.id, 'state', r.state, 'me', public.my_employee_id(),
    'items', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', coalesce(i.buy_unit, i.unit), 'qty', l.need, 'added_name', l.added_name) order by i.position, i.name_my)
      from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'answer', a.answer, 'by_name', a.by_name) order by e.name)
      from public.employees e left join public.buy_answers a on a.round_id = r.id and a.employee_id = e.id
      where r.id is not null and e.id in (select public.buy_emergency_team()) and (a.answer is not null or e.id not in (select public.buy_off(v_day)))), '[]'),
    'choices', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'en', i.name_en, 'th', i.name_th, 'who', e.name) order by i.position, i.name_my)
      from public.buy_items i left join public.employees e on e.id = i.employee_id
      where i.emergency and i.removed_at is null and not exists (select 1 from public.buy_lines l where l.round_id = r.id and l.item_id = i.id)), '[]'));
end $$;

-- ── What the pages read ──

create function public.buy_mine() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := public.my_employee_id();
  v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.buy_guard(false);
  return jsonb_build_object('me', v_me,
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'vendor', v.name, 'count_by', r.count_by, 'lines', x.lines) order by r.count_by nulls first, v.position)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'en', i.name_en, 'unit', i.unit, 'kind', i.kind, 'target', i.target, 'parts', i.parts,
          'place', i.place, 'left_parts', l.left_parts, 'counted', l.counted_at is not null, 'from_name', l.from_name, 'from_reason', l.from_reason) order by i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id and l.counter = v_me) x
      where r.state in ('counting', 'ready') and not v.emergency and x.lines is not null), '[]'),
    'arrivals', coalesce((select jsonb_agg(jsonb_build_object('round', r.id, 'vendor', v.name, 'arrives_at', r.arrives_at, 'lines', x.lines) order by r.arrives_at)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', coalesce(i.buy_unit, i.unit), 'ordered', l.order_qty) order by i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id and l.checker = v_me and l.order_qty > 0 and l.came_at is null) x
      where r.state = 'ordered' and (r.arrives_at at time zone 'Asia/Bangkok')::date <= v_day and x.lines is not null), '[]'),
    'emergency', (select jsonb_build_object('id', r.id, 'names', (select jsonb_agg(i.name_my order by i.position, i.name_my) from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id),
        'open', r.state = 'counting' and v_me in (select public.buy_emergency_team()) and v_me not in (select public.buy_off(v_day)) and not exists (select 1 from public.buy_answers a where a.round_id = r.id and a.employee_id = v_me))
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.emergency and r.state in ('counting', 'ready')),
    'coming', coalesce((select jsonb_agg(jsonb_build_object('vendor', v.name, 'count_on', public.buy_count_day(o.d, v.days_before), 'count_by', to_char(v.count_by, 'HH24:MI')) order by o.d, v.position)
      from public.buy_vendors v cross join lateral (select public.buy_next_order(v.id, now()) as d) o
      where v.removed_at is null and o.d is not null and not exists (select 1 from public.buy_rounds r where r.vendor_id = v.id and r.order_on >= o.d)), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by e.name) from public.employees e
      where e.id in (select public.buy_team()) and e.id not in (select public.buy_off(v_day)) and e.id is distinct from v_me), '[]'));
end $$;

create function public.buy_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  return jsonb_build_object(
    'vendors', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'next_order', o.d, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_on', case when o.d is not null then public.buy_count_day(o.d, v.days_before) end) order by o.d nulls last, v.position)
      from public.buy_vendors v cross join lateral (select public.buy_next_order(v.id, now()) as d) o where v.removed_at is null and not v.emergency), '[]'),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'vendor_id', v.id, 'vendor', v.name, 'emergency', v.emergency, 'by_message', v.by_message, 'lang', v.lang, 'intro', v.intro, 'category', coalesce(nullif(trim(v.category), ''), v.name),
        'state', r.state, 'order_on', r.order_on, 'order_at', to_char(v.order_at, 'HH24:MI'), 'arrives_at', r.arrives_at, 'arrived_at', r.arrived_at,
        'missing', (select count(*) from public.buy_lines l where l.round_id = r.id and l.came_qty < l.order_qty),
        -- Counting: who counts. Ordered: who checks the arrival. An emergency order: who answered.
        'people', case when v.emergency and r.state in ('counting', 'ready') then
            (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'items', 0, 'done', a.answer is not null) order by e.name)
             from public.employees e left join public.buy_answers a on a.round_id = r.id and a.employee_id = e.id
             where e.id in (select public.buy_emergency_team()) and (a.answer is not null or e.id not in (select public.buy_off((now() at time zone 'Asia/Bangkok')::date))))
          else (select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(e.name, 'Nobody'), 'items', p.n, 'done', p.done) order by e.name)
             from (select case when r.state in ('counting', 'ready') then l.counter else l.checker end as id, count(*) as n,
                 bool_and(case when r.state in ('counting', 'ready') then l.counted_at is not null else l.came_at is not null end) as done
               from public.buy_lines l where l.round_id = r.id and (r.state in ('counting', 'ready') or l.order_qty > 0) group by 1) p left join public.employees e on e.id = p.id) end,
        'off', coalesce((select jsonb_agg(jsonb_build_object('name', f.from_name, 'to', f.names)) from (
            select l.from_name, jsonb_agg(distinct e.name) as names from public.buy_lines l join public.employees e on e.id = case when r.state in ('counting', 'ready') then l.counter else l.checker end
            where l.round_id = r.id and l.from_reason = 'off' group by l.from_name) f), '[]'),
        'lines', (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'en', i.name_en, 'th', i.name_th, 'unit', i.unit, 'buy_unit', coalesce(i.buy_unit, i.unit), 'kind', i.kind, 'parts', i.parts,
            'left_parts', l.left_parts, 'need', l.need, 'order_qty', l.order_qty, 'bought', l.bought, 'came_qty', l.came_qty, 'added_name', l.added_name,
            'missed', coalesce((select b.bought is false or b.came_qty < b.order_qty from public.buy_rounds q join public.buy_lines b on b.round_id = q.id and b.item_id = i.id
              where q.vendor_id = r.vendor_id and q.id <> r.id and q.ordered_at is not null order by q.ordered_at desc limit 1), false)) order by i.position, i.name_my)
          from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = r.id)) order by v.emergency desc, r.order_on, v.position)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where r.state not in ('done', 'skipped')), '[]'));
end $$;

revoke execute on function public.buy_team(), public.buy_emergency_team(), public.buy_off(date), public.buy_actor(), public.buy_count_day(date, int), public.buy_next_order(uuid, timestamptz),
  public.buy_deal(uuid, uuid, text, date), public.buy_emergency_list(uuid), public.buy_settle(uuid, date), public.buy_need(uuid, numeric, text), public.buy_open(uuid, date, timestamptz, date),
  public.buy_hand_out(uuid, date), public.buy_tick(timestamptz), public.buy_guard(boolean), public.buy_lock(uuid), public.buy_start(uuid), public.buy_hand_over(uuid, uuid),
  public.buy_save_count(uuid, jsonb), public.buy_order(uuid, jsonb, timestamptz), public.buy_close(uuid), public.buy_save_arrival(uuid, jsonb), public.buy_send_arrival(uuid, uuid),
  public.buy_pay(uuid, numeric, text, date), public.buy_delete_vendor(uuid), public.buy_assign(jsonb), public.buy_emergency_round(), public.buy_emergency_add(uuid[]),
  public.buy_emergency_qty(uuid, int), public.buy_emergency_pass(uuid[]), public.buy_emergency(), public.buy_mine(), public.buy_board() from public, anon, authenticated;
grant execute on function public.buy_start(uuid), public.buy_hand_over(uuid, uuid), public.buy_save_count(uuid, jsonb), public.buy_order(uuid, jsonb, timestamptz), public.buy_close(uuid),
  public.buy_save_arrival(uuid, jsonb), public.buy_send_arrival(uuid, uuid), public.buy_pay(uuid, numeric, text, date), public.buy_delete_vendor(uuid), public.buy_assign(jsonb),
  public.buy_emergency_add(uuid[]), public.buy_emergency_qty(uuid, int), public.buy_emergency_pass(uuid[]), public.buy_emergency(), public.buy_mine(), public.buy_board() to authenticated;

select cron.schedule('buy-tick', '* * * * *', 'select public.buy_tick()');
