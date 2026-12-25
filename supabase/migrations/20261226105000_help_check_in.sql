-- Help check-in (Damian, 2026-12-25; docs/overhaul/mockups/2026-12-25-help-check-in.html).
-- The shop Wi-Fi check is gone: location decides, within 50 m. Someone without a phone is checked in or out on a
-- coworker's phone with a live photo, and an admin approves in Telegram (Wobble) or in Employees › Check-ins.

-- ── Location only ──
alter table public.check_in_settings alter column radius_m set default 50;
update public.check_in_settings set radius_m = 50;

alter table public.staff_check_ins
  add column added boolean not null default false, -- an admin typed the time
  add column at_shop boolean,                      -- null: their place was never asked, or an admin typed the time
  add column helped_by uuid references public.employees (id) on delete set null,
  add column photo_path text unique,               -- check-in-photos, gone after 60 days
  add column telegram_id bigint;                   -- the message in the Admins group
create index staff_check_ins_helped_by on public.staff_check_ins (helped_by) where helped_by is not null;
update public.staff_check_ins set added = true where via = 'admin' and wifi_ok is null;
comment on column public.staff_check_ins.wifi_ok is 'Until 2026-12-25 only; no longer written';

-- Metres from the shop (haversine). Null when the place or the shop's spot is unknown: least() would skip a null.
create function public.shop_distance(p_lat float8, p_lng float8) returns float8
language sql stable set search_path = '' as $$
  select case when p_lat is not null and p_lng is not null and s.lat is not null and s.lng is not null then
    2 * 6371000 * asin(least(1, sqrt(sin(radians(p_lat - s.lat) / 2) ^ 2
      + cos(radians(s.lat)) * cos(radians(p_lat)) * sin(radians(p_lng - s.lng) / 2) ^ 2))) end
  from public.check_in_settings s
$$;

-- Returns: scan (open the camera), locate (send the phone's place), ask (an admin decides), wrong_code, done.
create or replace function public.staff_check_in(p_kind text, p_phone uuid, p_code text default null, p_lat float8 default null,
  p_lng float8 default null, p_accuracy float8 default null, p_no_location boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_status text;
  v_mine uuid;
  v_owner uuid;
  v_wrong_phone boolean;
  v_distance float8;
  v_near boolean;
  s public.check_in_settings;
begin
  select e.id into v_me from public.employees e where e.id = public.my_employee_id() and e.is_active;
  if v_me is null then
    raise exception 'Only staff can check in' using errcode = '42501';
  end if;
  if p_kind not in ('in', 'out') or p_kind is null or p_phone is null then
    raise exception 'Bad request';
  end if;
  -- One at a time, so two quick taps or two people on one phone can't both get through.
  perform pg_advisory_xact_lock(hashtext('staff_check_in'));

  select c.status into v_status from public.staff_check_ins c
  where c.employee_id = v_me and c.work_date = v_today and c.kind = p_kind and c.status <> 'declined';
  if found then
    return case v_status when 'ok' then 'done' else 'ask' end;
  end if;
  if p_kind = 'out' and not exists (select 1 from public.staff_check_ins c
      where c.employee_id = v_me and c.work_date = v_today and c.kind = 'in' and c.status = 'ok') then
    raise exception 'Check in first';
  end if;

  select * into s from public.check_in_settings;
  select p.phone_id into v_mine from public.staff_phones p where p.employee_id = v_me;
  select p.employee_id into v_owner from public.staff_phones p where p.phone_id = p_phone and p.employee_id <> v_me;
  v_wrong_phone := v_owner is not null or coalesce(v_mine <> p_phone, false);

  if not v_wrong_phone then
    if (p_lat is null or p_lng is null) and not p_no_location then
      return 'locate';
    end if;
    v_distance := public.shop_distance(p_lat, p_lng);
    v_near := coalesce(v_distance <= s.radius_m, false);
  end if;

  if v_wrong_phone or not v_near then
    insert into public.staff_check_ins (employee_id, work_date, kind, at, status, at_shop, distance_m, other_phone, phone_owner)
    values (v_me, v_today, p_kind, now(), 'waiting', v_near, round(v_distance)::int, v_wrong_phone, v_owner);
    return 'ask';
  end if;
  if p_code is null then
    return 'scan';
  end if;
  if p_code <> s.code then
    return 'wrong_code';
  end if;

  insert into public.staff_phones (employee_id, phone_id) values (v_me, p_phone) on conflict (employee_id) do nothing;
  insert into public.staff_check_ins (employee_id, work_date, kind, at, status, via, at_shop, distance_m)
  values (v_me, v_today, p_kind, now(), 'ok', 'location', true, round(v_distance)::int);
  return 'done';
end $$;

create or replace function public.check_in_setup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select jsonb_build_object('spot_set', s.lat is not null and s.lng is not null, 'radius_m', s.radius_m, 'code', s.code)
    from public.check_in_settings s);
end $$;

-- Adds a time, or replaces that day's. A coworker's photo stays with it.
create or replace function public.add_check_in(p_employee uuid, p_kind text, p_date date, p_time time, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := (p_date + p_time) at time zone 'Asia/Bangkok';
  v_other timestamptz;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtext('staff_check_in'));
  if v_at > now() then
    raise exception 'That time hasn''t come yet';
  end if;
  select c.at into v_other from public.staff_check_ins c
  where c.employee_id = p_employee and c.work_date = p_date and c.kind <> p_kind and c.status = 'ok';
  if p_kind = 'out' and v_other is null then
    raise exception 'Add the check-in first';
  end if;
  if (p_kind = 'out' and v_at <= v_other) or (p_kind = 'in' and v_at >= v_other) then
    raise exception 'Check-out must be after check-in';
  end if;
  insert into public.staff_check_ins as c (employee_id, work_date, kind, at, status, via, added, note, decided_name, decided_at)
  values (p_employee, p_date, p_kind, v_at, 'ok', 'admin', true, nullif(trim(p_note), ''), public.my_sign_in_name(), now())
  on conflict (employee_id, work_date, kind) where status <> 'declined'
  do update set at = excluded.at, status = 'ok', via = 'admin', added = true, note = excluded.note, decided_name = excluded.decided_name,
    decided_at = excluded.decided_at, wifi_ok = null, at_shop = null, distance_m = null, other_phone = false, phone_owner = null;
end $$;

drop function public.shop_ping();
drop function public.on_shop_wifi();
drop function public.same_network(inet, inet);
drop function public.request_ip();
alter table public.check_in_settings drop column shop_ip, drop column shop_seen_at;

-- ── Help check-in ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('check-in-photos', 'check-in-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
-- No update or delete: a photo can't be swapped after an admin has seen it.
create policy "check-in photos: staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'check-in-photos' and (storage.foldername(name))[1] = (select public.my_employee_id())::text);
create policy "check-in photos: admin select" on storage.objects for select to authenticated
  using (bucket_id = 'check-in-photos' and (select public.is_admin()));

-- Who a coworker can help now: not in yet (in), or in and not out (out). Someone waiting for an admin is left out.
create function public.help_check_in_list() returns table (id uuid, name text, kind text, shift_start time, shift_end time, in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if not exists (select 1 from public.employees e where e.id = public.my_employee_id() and e.is_active) then
    raise exception 'Only staff can check in' using errcode = '42501';
  end if;
  return query
    select e.id, e.name::text, case when i.id is null then 'in' else 'out' end, e.shift_start, e.shift_end, i.at
    from public.employees e
    left join public.staff_check_ins i on i.employee_id = e.id and i.work_date = v_today and i.kind = 'in' and i.status <> 'declined'
    left join public.staff_check_ins o on o.employee_id = e.id and o.work_date = v_today and o.kind = 'out' and o.status <> 'declined'
    where e.is_active and e.id <> public.my_employee_id() and o.id is null and (i.id is null or i.status = 'ok')
    order by e.name;
end $$;

-- Always a request. The time is when the photo reached the server, so a phone's clock can't change it. Returns that time.
create function public.help_check_in(p_employee uuid, p_kind text, p_photo text, p_lat float8 default null, p_lng float8 default null) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_at timestamptz;
  v_date date;
  v_distance float8 := public.shop_distance(p_lat, p_lng);
begin
  select e.id into v_me from public.employees e where e.id = public.my_employee_id() and e.is_active;
  if v_me is null then
    raise exception 'Only staff can check in' using errcode = '42501';
  end if;
  if p_kind not in ('in', 'out') or p_kind is null or p_employee is null or p_employee = v_me
      or not exists (select 1 from public.employees e where e.id = p_employee and e.is_active) then
    raise exception 'Bad request';
  end if;
  perform pg_advisory_xact_lock(hashtext('staff_check_in'));

  select f.created_at into v_at from storage.objects f
  where f.bucket_id = 'check-in-photos' and f.name = p_photo and split_part(f.name, '/', 1) = v_me::text
    and f.created_at > now() - interval '15 minutes'
    and not exists (select 1 from public.staff_check_ins c where c.photo_path = f.name);
  if v_at is null then
    raise exception 'Take the photo again';
  end if;
  v_date := (v_at at time zone 'Asia/Bangkok')::date;
  if exists (select 1 from public.staff_check_ins c where c.employee_id = p_employee and c.work_date = v_date and c.kind = p_kind and c.status <> 'declined') then
    raise exception 'Already checked %', p_kind;
  end if;
  if p_kind = 'out' and not exists (select 1 from public.staff_check_ins c
      where c.employee_id = p_employee and c.work_date = v_date and c.kind = 'in' and c.status = 'ok' and c.at < v_at) then
    raise exception 'Check in first';
  end if;
  insert into public.staff_check_ins (employee_id, work_date, kind, at, status, at_shop, distance_m, helped_by, photo_path)
  select p_employee, v_date, p_kind, v_at, 'waiting', coalesce(v_distance <= s.radius_m, false), round(v_distance)::int, v_me, p_photo
  from public.check_in_settings s;
  return v_at;
end $$;

-- ── Telegram: every request, and what became of it ──
create function public.telegram_check_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.telegram_post(case when new.status = 'waiting' then 'check_in' else 'check_in_decided' end, null, jsonb_build_object('id', new.id));
  return null;
end $$;
create trigger staff_check_ins_telegram_ask after insert on public.staff_check_ins
  for each row when (new.status = 'waiting') execute function public.telegram_check_in();
create trigger staff_check_ins_telegram_decided after update of status on public.staff_check_ins
  for each row when (old.status = 'waiting' and new.status <> 'waiting') execute function public.telegram_check_in();

-- Approve in Telegram; the telegram function has checked that the tap came from the Admins group. False: someone was faster.
create function public.approve_check_in_telegram(p_id uuid, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.staff_check_ins set status = 'ok', via = 'admin', decided_name = p_name, decided_at = now()
  where id = p_id and status = 'waiting';
  return found;
end $$;

-- ── Old photos: 60 days, or a day when it was never sent. For purge-proofs only ──
create function public.due_check_in_photos() returns table (order_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select c.id, f.name
  from storage.objects f left join public.staff_check_ins c on c.photo_path = f.name
  where f.bucket_id = 'check-in-photos' and f.created_at < now() - case when c.id is null then interval '1 day' else interval '60 days' end
  limit 500
$$;

create or replace function public.purge_due_proofs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.due_proof_files()) and not exists (select 1 from public.due_refund_photos())
     and not exists (select 1 from public.due_slip_files()) and not exists (select 1 from public.due_greeting_files())
     and not exists (select 1 from public.due_check_in_photos()) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'purge_proofs_secret';
  if v_url is null or v_secret is null then
    raise warning 'purge_due_proofs: vault secrets project_url / purge_proofs_secret are missing';
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/purge-proofs',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-purge-secret', v_secret),
    body := '{}'::jsonb);
end;
$$;

revoke execute on function public.shop_distance(float8, float8), public.help_check_in_list(), public.help_check_in(uuid, text, text, float8, float8),
  public.telegram_check_in(), public.approve_check_in_telegram(uuid, text), public.due_check_in_photos() from public, anon, authenticated;
grant execute on function public.help_check_in_list(), public.help_check_in(uuid, text, text, float8, float8) to authenticated;
grant execute on function public.approve_check_in_telegram(uuid, text), public.due_check_in_photos() to service_role;
