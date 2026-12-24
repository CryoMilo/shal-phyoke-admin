-- Staff check-in (Damian, 2026-12-24; docs/overhaul/2026-12-24-staff-check-in-design.md).
-- Staff scan a fixed QR on their own phone. Shop Wi-Fi is checked first, location only when that fails; anything
-- refused becomes a request to the admins. Staff never learn why: they read their day through my_check_in_today().

create table public.check_in_settings (
  id boolean primary key default true check (id),
  lat float8 check (lat between -90 and 90),
  lng float8 check (lng between -180 and 180),
  radius_m int not null default 150,
  code text not null default replace(gen_random_uuid()::text, '-', ''),
  shop_ip inet,              -- the shop laptop's internet address, reported every minute by print-bridge
  shop_seen_at timestamptz
);
insert into public.check_in_settings default values;

create table public.staff_phones (
  employee_id uuid primary key references public.employees (id) on delete cascade,
  phone_id uuid not null unique,
  since timestamptz not null default now()
);

create table public.staff_check_ins (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  work_date date not null,   -- the day in Bangkok
  kind text not null check (kind in ('in', 'out')),
  at timestamptz not null,   -- a request keeps the time they asked
  status text not null check (status in ('ok', 'waiting', 'declined')),
  via text check (via in ('wifi', 'location', 'admin')),
  wifi_ok boolean,
  distance_m int,            -- from the shop; their coordinates are never kept
  other_phone boolean not null default false,
  phone_owner uuid references public.employees (id) on delete set null,
  note text,
  decided_name text,
  decided_at timestamptz
);
create unique index staff_check_ins_one_a_day on public.staff_check_ins (employee_id, work_date, kind) where status <> 'declined';
create index staff_check_ins_day on public.staff_check_ins (work_date);
create index staff_check_ins_phone_owner on public.staff_check_ins (phone_owner) where phone_owner is not null;

alter table public.check_in_settings enable row level security;
alter table public.staff_phones enable row level security;
alter table public.staff_check_ins enable row level security;
revoke all on public.check_in_settings, public.staff_phones, public.staff_check_ins from anon, authenticated;
grant select, delete on public.staff_phones to authenticated;
grant select on public.staff_check_ins to authenticated;
create policy "staff_phones: admin select" on public.staff_phones for select to authenticated using ((select public.is_admin()));
create policy "staff_phones: admin delete" on public.staff_phones for delete to authenticated using ((select public.is_admin()));
create policy "staff_check_ins: admin select" on public.staff_check_ins for select to authenticated using ((select public.is_admin()));

-- The caller's internet address. Only cf-connecting-ip, which Cloudflare sets itself: x-forwarded-for starts with
-- whatever the phone sends. Missing or broken: null, and the Wi-Fi check fails.
create function public.request_ip() returns inet
language plpgsql stable set search_path = '' as $$
begin
  return (nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip')::inet;
exception when others then
  return null;
end $$;

-- IPv4: the same address. IPv6: the same /64, since every phone on one Wi-Fi has its own address there.
create function public.same_network(a inet, b inet) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case when family(a) <> family(b) then false
                       when family(a) = 4 then host(a) = host(b)
                       else network(set_masklen(a, 64)) = network(set_masklen(b, 64)) end, false)
$$;

create function public.shop_ping() returns void
language sql security definer set search_path = '' as $$
  update public.check_in_settings set shop_ip = public.request_ip(), shop_seen_at = now() where public.request_ip() is not null
$$;

-- Is this request coming from the shop's internet? A laptop silent for 10 minutes proves nothing.
create function public.on_shop_wifi() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(s.shop_seen_at > now() - interval '10 minutes', false) and public.same_network(s.shop_ip, public.request_ip())
  from public.check_in_settings s
$$;

-- Returns: scan (open the camera), locate (send the phone's place), ask (an admin decides), wrong_code, done.
create function public.staff_check_in(p_kind text, p_phone uuid, p_code text default null, p_lat float8 default null,
  p_lng float8 default null, p_accuracy float8 default null, p_no_location boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_status text;
  v_mine uuid;
  v_owner uuid;
  v_wrong_phone boolean;
  v_wifi boolean;
  v_distance float8;
  v_near boolean := false;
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
  v_wifi := public.on_shop_wifi();
  select p.phone_id into v_mine from public.staff_phones p where p.employee_id = v_me;
  select p.employee_id into v_owner from public.staff_phones p where p.phone_id = p_phone and p.employee_id <> v_me;
  v_wrong_phone := v_owner is not null or coalesce(v_mine <> p_phone, false);

  if not v_wrong_phone and not v_wifi then
    if (p_lat is null or p_lng is null) and not p_no_location then
      return 'locate';
    end if;
    -- Haversine, in metres. least() skips nulls, so an unknown place or shop spot must stay out of it.
    if p_lat is not null and p_lng is not null and s.lat is not null and s.lng is not null then
      v_distance := 2 * 6371000 * asin(least(1, sqrt(sin(radians(p_lat - s.lat) / 2) ^ 2
        + cos(radians(s.lat)) * cos(radians(p_lat)) * sin(radians(p_lng - s.lng) / 2) ^ 2)));
    end if;
    v_near := coalesce(v_distance <= s.radius_m + least(greatest(coalesce(p_accuracy, 0), 0), 100), false);
  end if;

  if v_wrong_phone or not (v_wifi or v_near) then
    insert into public.staff_check_ins (employee_id, work_date, kind, at, status, wifi_ok, distance_m, other_phone, phone_owner)
    values (v_me, v_today, p_kind, now(), 'waiting', v_wifi, round(v_distance)::int, v_wrong_phone, v_owner);
    return 'ask';
  end if;
  if p_code is null then
    return 'scan';
  end if;
  if p_code <> s.code then
    return 'wrong_code';
  end if;

  insert into public.staff_phones (employee_id, phone_id) values (v_me, p_phone) on conflict (employee_id) do nothing;
  insert into public.staff_check_ins (employee_id, work_date, kind, at, status, via, wifi_ok, distance_m)
  values (v_me, v_today, p_kind, now(), 'ok', case when v_wifi then 'wifi' else 'location' end, v_wifi, round(v_distance)::int);
  return 'done';
end $$;

create function public.my_check_in_today() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'in', max(jsonb_build_object('at', c.at, 'status', c.status)::text) filter (where c.kind = 'in')::jsonb,
    'out', max(jsonb_build_object('at', c.at, 'status', c.status)::text) filter (where c.kind = 'out')::jsonb)
  from public.staff_check_ins c
  where c.employee_id = public.my_employee_id() and c.work_date = (now() at time zone 'Asia/Bangkok')::date and c.status <> 'declined'
$$;

-- ── Admins ──
create function public.require_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
end $$;

-- The admin's sign-in name, shown next to what they decided or added.
create function public.my_sign_in_name() returns text
language sql stable security definer set search_path = '' as $$
  select split_part(u.email, '@', 1) from auth.users u where u.id = auth.uid()
$$;

create function public.decide_check_in(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.staff_check_ins
  set status = case when p_ok then 'ok' else 'declined' end, via = case when p_ok then 'admin' end,
      decided_name = public.my_sign_in_name(), decided_at = now()
  where id = p_id and status = 'waiting' and p_ok is not null;
  if not found then
    raise exception 'Already decided';
  end if;
end $$;

-- Adds a time, or replaces that day's.
create function public.add_check_in(p_employee uuid, p_kind text, p_date date, p_time time, p_note text) returns void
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
  insert into public.staff_check_ins as c (employee_id, work_date, kind, at, status, via, note, decided_name, decided_at)
  values (p_employee, p_date, p_kind, v_at, 'ok', 'admin', nullif(trim(p_note), ''), public.my_sign_in_name(), now())
  on conflict (employee_id, work_date, kind) where status <> 'declined'
  do update set at = excluded.at, status = 'ok', via = 'admin', note = excluded.note, decided_name = excluded.decided_name, decided_at = excluded.decided_at,
    wifi_ok = null, distance_m = null, other_phone = false, phone_owner = null;
end $$;

create function public.set_shop_spot(p_lat float8, p_lng float8) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.check_in_settings set lat = p_lat, lng = p_lng where id;
end $$;

create function public.new_check_in_code() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.check_in_settings set code = replace(gen_random_uuid()::text, '-', '') where id;
end $$;

-- here_ok: is the admin's own phone on the shop's internet right now (for testing in the shop).
create function public.check_in_setup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select jsonb_build_object('seen_at', s.shop_seen_at,
      'working', coalesce(s.shop_seen_at > now() - interval '10 minutes', false),
      'spot_set', s.lat is not null and s.lng is not null, 'radius_m', s.radius_m, 'code', s.code, 'here_ok', public.on_shop_wifi())
    from public.check_in_settings s);
end $$;

-- Checked in but never out, over the last 7 days (today can still end).
create function public.check_ins_missing_out() returns table (employee_id uuid, work_date date)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.require_admin();
  return query select i.employee_id, i.work_date from public.staff_check_ins i
    where i.kind = 'in' and i.status = 'ok' and i.work_date >= v_today - 7 and i.work_date < v_today
      and not exists (select 1 from public.staff_check_ins o where o.employee_id = i.employee_id
        and o.work_date = i.work_date and o.kind = 'out' and o.status <> 'declined')
    order by i.work_date;
end $$;

revoke execute on function public.request_ip(), public.same_network(inet, inet), public.on_shop_wifi(), public.shop_ping(),
  public.my_sign_in_name(), public.require_admin(),
  public.staff_check_in(text, uuid, text, float8, float8, float8, boolean), public.my_check_in_today(), public.decide_check_in(uuid, boolean),
  public.add_check_in(uuid, text, date, time, text), public.set_shop_spot(float8, float8), public.new_check_in_code(),
  public.check_in_setup(), public.check_ins_missing_out() from public, anon, authenticated;
grant execute on function public.shop_ping() to service_role;
grant execute on function public.staff_check_in(text, uuid, text, float8, float8, float8, boolean), public.my_check_in_today(),
  public.decide_check_in(uuid, boolean), public.add_check_in(uuid, text, date, time, text), public.set_shop_spot(float8, float8),
  public.new_check_in_code(), public.check_in_setup(), public.check_ins_missing_out() to authenticated;
