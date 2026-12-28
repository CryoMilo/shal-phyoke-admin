-- A login without a staff record is known by its email, and a closing report's name is posted in the Staff group: say "Admin"
-- (or the username) instead. Otherwise the same as in 20261229103000.
create or replace function public.save_closing(p_day date, p_lines jsonb, p_seen timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := public.closing_day();
  v_old public.closing_reports;
  v_lines jsonb;
  v_by text := public.current_actor_name();
begin
  if v_by like '%@%' then
    v_by := case when public.jwt_role() = 'admin' then 'Admin' else split_part(v_by, '@', 1) end;
  end if;
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.jwt_role() = 'staff' and p_day is distinct from v_today then
    raise exception 'A new day has started. Reload the page' using errcode = 'P0001';
  end if;
  if p_day is null or p_day > v_today or jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_lines) = 0 then
    raise exception 'Nothing to save' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'state', '') not in ('out', 'left', 'none'))
    or (select count(distinct i.id) from jsonb_array_elements(p_lines) l join public.closing_items i on i.id::text = l ->> 'id') <> jsonb_array_length(p_lines) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where l ->> 'state' <> 'none' and nullif(trim(l ->> 'amount'), '') is not null
    and trim(l ->> 'amount') !~ '^(\d{1,4}([.]\d{1,2})?|(\d{1,3} )?\d{1,2}/[1-9]\d?)$') then
    raise exception 'Use a number like 3, 1.5 or 1/3' using errcode = 'P0001';
  end if;

  -- Two people saving at once: the second waits here, then sees the first one's report.
  perform pg_advisory_xact_lock(hashtext('closing_reports'), p_day - date '2000-01-01');
  select * into v_old from public.closing_reports where day = p_day;
  if v_old.saved_at is distinct from p_seen then
    raise exception '% saved this first. Check it, then change it', coalesce(v_old.saved_name, 'Someone') using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object('id', i.id, 'state', l ->> 'state',
      'amount', case when l ->> 'state' <> 'none' then nullif(trim(l ->> 'amount'), '') end,
      'unit', case when p_day = v_today then i.unit else coalesce(o ->> 'unit', i.unit) end,
      'app', case when p_day = v_today then to_jsonb(s."left") else o -> 'app' end) order by i.position, i.name)
    into v_lines
  from jsonb_array_elements(p_lines) l
  join public.closing_items i on i.id::text = l ->> 'id'
  left join jsonb_array_elements(coalesce(v_old.lines, '[]')) o on o ->> 'id' = i.id::text
  left join public.stock_left(null) s on p_day = v_today and s.kind = i.stock_kind and s.source_id = i.stock_id;

  insert into public.closing_reports (day, lines, saved_name) values (p_day, v_lines, v_by)
  on conflict (day) do update set lines = excluded.lines, saved_name = excluded.saved_name, saved_at = excluded.saved_at;

  -- Wobble posts tonight's report once; a correction changes that message. A missed day filled in later stays quiet.
  if v_old.day is not null or p_day = v_today then
    perform public.telegram_post('closing_stock', null, jsonb_build_object('day', p_day, 'first', v_old.day is null));
  end if;
  return public.closing_sheet(p_day);
end $$;
