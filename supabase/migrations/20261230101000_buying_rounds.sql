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

-- Nobody volunteered for it, or the volunteer is away now.
create function public.buy_free(p_helper uuid, p_day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_helper is null or p_helper in (select public.buy_off(p_day)) or not exists (select 1 from public.employees where id = p_helper and is_active)
$$;

-- Counted below what is always kept.
create function public.buy_low(i public.buy_items, l public.buy_lines) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case when i.kind = 'words' then l.left_parts ->> 0 in ('out', 'low') else l.left_qty < i.target end, false)
$$;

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
  insert into public.buy_lines (round_id, item_id, person)
  select v_round, i.id, i.employee_id from public.buy_items i where i.vendor_id = p_vendor and i.removed_at is null;
  perform public.telegram_post('buy_count', null, jsonb_build_object('vendor', (select name from public.buy_vendors where id = p_vendor), 'count_by', p_count_by));
  return v_round;
end $$;

-- ── Who checks what arrives ──

-- Whose turn: the longest ago first, then as the admin chose them. A delivery handed on is no longer theirs, so that turn is still to come.
create function public.buy_checker_turns() returns table (id uuid, name text, turn timestamptz, place int)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, (select max(r.checker_at) from public.buy_rounds r where r.checker = e.id), c.position
  from public.buy_checkers c join public.employees e on e.id = c.employee_id where e.is_active
$$;

-- One person for each delivery due by today. Picked again when they are off, have left, or are taken off the list.
create function public.buy_pick_checkers(p_day date default (now() at time zone 'Asia/Bangkok')::date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_next uuid;
begin
  perform pg_advisory_xact_lock(hashtext('buy_pick_checkers')); -- two at once would give one person both
  for r in
    select b.id from public.buy_rounds b
    where b.state = 'ordered' and (b.arrives_at at time zone 'Asia/Bangkok')::date <= p_day
      and not exists (select 1 from public.buy_checker_turns() t where t.id = b.checker and t.id not in (select public.buy_off(p_day)))
    order by b.arrives_at, b.ordered_at for update of b skip locked
  loop
    select t.id into v_next from public.buy_checker_turns() t where t.id not in (select public.buy_off(p_day)) order by t.turn nulls first, t.place limit 1;
    update public.buy_rounds set checker = v_next, checker_at = case when v_next is not null then clock_timestamp() end
    where id = r.id and checker is distinct from v_next;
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
  if v_play then
    perform public.shop_sound('stock_check', 'Stock check');
  end if;
  begin
    perform public.buy_pick_checkers(v_day);
  exception when others then
    raise warning 'buy_tick: checkers %', sqlerrm;
  end;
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

-- Volunteering: someone's uncounted items become mine for this order. The assignment stays.
-- p_person null: items nobody has.
create function public.buy_volunteer(p_round uuid, p_person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
  v_me uuid := public.my_employee_id();
begin
  perform public.buy_guard(false);
  r := public.buy_lock(p_round);
  if v_me is null or p_person = v_me then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  update public.buy_lines set helper = v_me
  where round_id = p_round and person is not distinct from p_person and public.buy_free(helper, (now() at time zone 'Asia/Bangkok')::date)
    and r.state = 'counting' and counted_at is null;
  if not found then
    raise exception 'Someone already did these' using errcode = 'P0001';
  end if;
end $$;

create function public.buy_give_back(p_round uuid, p_person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.buy_rounds;
begin
  perform public.buy_guard(false);
  r := public.buy_lock(p_round);
  update public.buy_lines set helper = null
  where round_id = p_round and person is not distinct from p_person and helper = public.my_employee_id()
    and r.state = 'counting' and counted_at is null;
end $$;

-- p_counts: [{ item, parts: ["5", "0"], buy }]. buy: it must be bought for sure, at least one. parts: one value for an item without parts:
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
  for c in select value ->> 'item' as item, value -> 'parts' as parts, coalesce(value -> 'buy' = 'true', false) as buy from jsonb_array_elements(p_counts) loop
    select * into v_line from public.buy_lines where round_id = p_round and item_id::text = c.item;
    if v_line.item_id is null or (public.jwt_role() <> 'admin' and (coalesce(v_line.helper, v_line.person) = public.my_employee_id()) is not true) then
      raise exception 'Someone else is doing this item. Reload the page' using errcode = '42501';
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
    update public.buy_lines set left_parts = c.parts, left_qty = case when v_item.kind <> 'words' then v_left end,
      need = greatest(public.buy_need(item_id, v_left, c.parts ->> 0), case when c.buy then 1 end),
      buy_name = case when c.buy then coalesce(buy_name, public.buy_actor()) end,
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
    order_qty = case when (l.value ->> 'bought')::boolean then (l.value ->> 'qty')::int else 0 end
  from jsonb_array_elements(p_lines) l where b.round_id = p_round and b.item_id::text = l.value ->> 'item';
  if not exists (select 1 from public.buy_lines where round_id = p_round and order_qty > 0) then
    raise exception 'Nothing to order' using errcode = 'P0001';
  end if;
  update public.buy_rounds set state = 'ordered', ordered_at = now(), arrives_at = p_arrives where id = p_round;
  perform public.buy_pick_checkers();
end $$;

-- Who takes turns checking arrivals, in the order given. Turns already taken still count.
create function public.buy_set_checkers(p_people uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  if p_people is null or exists (select 1 from unnest(p_people) x where not exists (select 1 from public.employees e where e.id = x and e.is_active)) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  delete from public.buy_checkers where employee_id <> all (p_people);
  insert into public.buy_checkers (employee_id, position) select x, min(n) from unnest(p_people) with ordinality u(x, n) group by x
  on conflict (employee_id) do update set position = excluded.position;
  perform public.buy_pick_checkers();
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

-- p_lines: [{ item, came }]; 0: it didn't come. Only the delivery's checker, or an admin. The last one checked ends the arrival; Mint reports only what is missing.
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
  if public.jwt_role() <> 'admin' and (r.checker = public.my_employee_id()) is not true then
    raise exception 'Someone else is checking this. Reload the page' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where not exists (select 1 from public.buy_lines b
      where b.round_id = p_round and b.item_id::text = l ->> 'item' and b.order_qty > 0)) then
    raise exception 'Bad request' using errcode = 'P0001';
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
  insert into public.buy_lines (round_id, item_id, person, need, added_name)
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

-- Whose items a round has, and how far the count is.
-- open: not done yet. free: of those, how many nobody volunteered for. helpers: who volunteered.
create function public.buy_people(r public.buy_rounds, p_not uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.person, 'name', coalesce(e.name, 'Nobody'), 'items', x.items, 'open', x.open, 'free', x.free, 'done', x.open = 0,
    'off', coalesce(x.person in (select public.buy_off((now() at time zone 'Asia/Bangkok')::date)), false),
    'gone', not coalesce(e.is_active, false),
    'helpers', coalesce((select jsonb_agg(h.name order by h.name) from public.employees h where h.id = any (x.helpers)), '[]'),
    'mine', coalesce(public.my_employee_id() = any (x.helpers), false)) order by e.name), '[]')
  from (select l.person, count(*) as items, count(*) filter (where d.open) as open,
      count(*) filter (where d.open and d.free) as free, array_agg(distinct l.helper) filter (where not d.free) as helpers
    from public.buy_lines l
    cross join lateral (select l.counted_at is null as open,
      public.buy_free(l.helper, (now() at time zone 'Asia/Bangkok')::date) as free) d
    where l.round_id = r.id group by l.person) x
  left join public.employees e on e.id = x.person
  where p_not is null or x.person is distinct from p_not
$$;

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
          'place', i.place, 'left_parts', l.left_parts, 'counted', l.counted_at is not null, 'buy', l.buy_name is not null, 'helping', l.helper is not null, 'person', l.person, 'from_name', e.name) order by i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id left join public.employees e on e.id = l.person where l.round_id = r.id and coalesce(l.helper, l.person) = v_me) x
      where r.state in ('counting', 'ready') and not v.emergency and x.lines is not null), '[]'),
    -- Deliveries that are my turn: every item, by whose it is.
    'arrivals', coalesce((select jsonb_agg(jsonb_build_object('round', r.id, 'vendor', v.name, 'arrives_at', r.arrives_at, 'lines', x.lines) order by r.arrives_at)
      from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id
      cross join lateral (select jsonb_agg(jsonb_build_object('item', i.id, 'my', i.name_my, 'unit', coalesce(i.buy_unit, i.unit), 'ordered', l.order_qty, 'person', l.person, 'from_name', e.name) order by e.name nulls last, l.person, i.position, i.name_my) as lines
        from public.buy_lines l join public.buy_items i on i.id = l.item_id left join public.employees e on e.id = l.person where l.round_id = r.id and l.order_qty > 0 and l.came_at is null) x
      where r.state = 'ordered' and r.checker = v_me and x.lines is not null), '[]'),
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
end $$;

create function public.buy_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  return jsonb_build_object(
    'checkers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.turn nulls first, t.place) from public.buy_checker_turns() t), '[]'), -- whose turn is next first
    'vendors', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'next_order', o.d, 'order_at', to_char(v.order_at, 'HH24:MI'), 'count_on', case when o.d is not null then public.buy_count_day(o.d, v.days_before) end) order by o.d nulls last, v.position)
      from public.buy_vendors v cross join lateral (select public.buy_next_order(v.id, now()) as d) o where v.removed_at is null and not v.emergency), '[]'),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'vendor_id', v.id, 'vendor', v.name, 'emergency', v.emergency, 'by_message', v.by_message, 'lang', v.lang, 'intro', v.intro, 'category', coalesce(nullif(trim(v.category), ''), v.name),
        'state', r.state, 'order_on', r.order_on, 'order_at', to_char(v.order_at, 'HH24:MI'), 'arrives_at', r.arrives_at, 'arrived_at', r.arrived_at, 'checker', (select e.name from public.employees e where e.id = r.checker),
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
    -- Below what is kept at the last count, until more of it arrives.
    'low', coalesce((select jsonb_agg(jsonb_build_object('item', i.id, 'left_parts', l.left_parts)) from public.buy_items i
      cross join lateral (select c from public.buy_lines c where c.item_id = i.id and c.counted_at is not null order by c.counted_at desc limit 1) z
      cross join lateral (select (z.c).*) l
      where i.removed_at is null and public.buy_low(i, z.c)
        and not exists (select 1 from public.buy_lines a where a.item_id = i.id and a.came_at >= l.counted_at and a.came_qty > 0)), '[]'));
end $$;

revoke execute on function public.buy_team(), public.buy_emergency_team(), public.buy_off(date), public.buy_actor(), public.buy_count_day(date, int), public.buy_next_order(uuid, timestamptz),
  public.buy_free(uuid, date), public.buy_low(public.buy_items, public.buy_lines), public.buy_people(public.buy_rounds, uuid), public.buy_emergency_list(uuid), public.buy_settle(uuid, date), public.buy_need(uuid, numeric, text), public.buy_open(uuid, date, timestamptz, date),
  public.buy_checker_turns(), public.buy_pick_checkers(date), public.buy_set_checkers(uuid[]),
  public.buy_tick(timestamptz), public.buy_guard(boolean), public.buy_lock(uuid), public.buy_start(uuid), public.buy_volunteer(uuid, uuid), public.buy_give_back(uuid, uuid),
  public.buy_save_count(uuid, jsonb), public.buy_order(uuid, jsonb, timestamptz), public.buy_close(uuid), public.buy_save_arrival(uuid, jsonb),
  public.buy_pay(uuid, numeric, text, date), public.buy_delete_vendor(uuid), public.buy_assign(jsonb), public.buy_emergency_round(), public.buy_emergency_add(uuid[]),
  public.buy_emergency_qty(uuid, int), public.buy_emergency_pass(uuid[]), public.buy_emergency(), public.buy_mine(), public.buy_board() from public, anon, authenticated;
grant execute on function public.buy_start(uuid), public.buy_volunteer(uuid, uuid), public.buy_give_back(uuid, uuid), public.buy_save_count(uuid, jsonb), public.buy_order(uuid, jsonb, timestamptz), public.buy_close(uuid),
  public.buy_save_arrival(uuid, jsonb), public.buy_pay(uuid, numeric, text, date), public.buy_delete_vendor(uuid), public.buy_assign(jsonb), public.buy_set_checkers(uuid[]),
  public.buy_emergency_add(uuid[]), public.buy_emergency_qty(uuid, int), public.buy_emergency_pass(uuid[]), public.buy_emergency(), public.buy_mine(), public.buy_board() to authenticated;

select cron.schedule('buy-tick', '* * * * *', 'select public.buy_tick()');
