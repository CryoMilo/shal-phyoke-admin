-- Staff see today's counts and undo the latest within 20 minutes; admins fix any count, any time,
-- keeping what staff first counted (docs/overhaul/assets/count-undo-v1.html).

alter table public.cash_records
  add column first_income numeric(10,2),
  add column first_change_bag numeric(10,2),
  add column fixed_by_name text,
  add column fixed_at timestamptz;

-- Counts stay blind: staff get only what was counted, never what it should be.
create function public.todays_cash_counts()
returns table (id uuid, kind text, income numeric, change_bag numeric, drawer_notes jsonb, bag_notes jsonb,
               created_at timestamptz, created_by_name text, can_undo boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select r.id, r.kind, r.income, r.change_bag, r.drawer_notes, r.bag_notes, r.created_at, r.created_by_name,
         r.created_at > now() - interval '20 minutes'
           and r.created_at = max(r.created_at) over ()
  from public.cash_records r
  where r.day = v_day and r.kind in ('opening', 'close')
  order by r.created_at desc;
end;
$$;
revoke execute on function public.todays_cash_counts() from public, anon;
grant execute on function public.todays_cash_counts() to authenticated;

-- Only the latest count: the next count is checked from it. Its slip goes too (throw the printed one away).
create function public.undo_cash_count(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.cash_records;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('record_cash_count'));
  select * into r from public.cash_records where id = p_id and kind in ('opening', 'close');
  if r.id is null or r.day <> (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'count not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.cash_records x where x.day = r.day and x.kind in ('opening', 'close') and x.created_at > r.created_at) then
    raise exception 'only the latest count can be undone' using errcode = 'P0001';
  end if;
  if r.created_at < now() - interval '20 minutes' then
    raise exception 'undo is only for 20 minutes; ask an admin to fix it' using errcode = 'P0001';
  end if;
  delete from public.cash_records where id = p_id; -- its cash_slips go with it (on delete cascade)
end;
$$;
revoke execute on function public.undo_cash_count(uuid) from public, anon;
grant execute on function public.undo_cash_count(uuid) to authenticated;

-- An admin's fix. The first fix keeps the staff count in first_income / first_change_bag.
create function public.fix_cash_count(p_id uuid, p_drawer_notes jsonb, p_bag_notes jsonb, p_print boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.cash_records;
  v_bag numeric := public.cash_notes_total(p_bag_notes);
  v_drawer numeric := public.cash_notes_total(p_drawer_notes);
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into r from public.cash_records where id = p_id and kind in ('opening', 'close') for update;
  if r.id is null then
    raise exception 'count not found' using errcode = 'P0002';
  end if;
  if v_bag is null or (r.kind = 'close' and v_drawer is null) then
    raise exception 'count both the drawer and the bag' using errcode = 'P0001';
  end if;
  update public.cash_records
  set first_income = coalesce(first_income, income),
      first_change_bag = coalesce(first_change_bag, change_bag),
      change_bag = v_bag,
      bag_notes = p_bag_notes,
      income = case when kind = 'close' then v_drawer else income end,
      drawer_notes = case when kind = 'close' then p_drawer_notes else drawer_notes end,
      fixed_by_name = public.current_actor_name(),
      fixed_at = now()
  where id = p_id;
  if p_print and r.kind = 'close' then
    perform public.queue_cash_slip(p_id);
  end if;
end;
$$;
revoke execute on function public.fix_cash_count(uuid, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.fix_cash_count(uuid, jsonb, jsonb, boolean) to authenticated;
