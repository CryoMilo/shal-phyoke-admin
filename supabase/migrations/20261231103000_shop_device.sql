-- The shop's computer: a window on top of print-bridge, whose two programs keep printing and playing as before.
-- It signs in as a device with the "print" module, tells what it sees through the functions below and can read no
-- table. Admins see it in Settings › Shop device.

alter table public.shop_accounts drop constraint shop_accounts_device_modules;
alter table public.shop_accounts add constraint shop_accounts_device_modules
  check (kind = 'staff' or (allowed_modules <@ array['pos', 'menu', 'print'] and cardinality(allowed_modules) > 0));

-- "Any shop login" means staff, or a device with POS or menu. The laptop (print only) reads just its own jobs.
create or replace function public.is_shop() returns boolean language sql stable set search_path to '' as $$
  select public.can_use('pos') or public.can_use('menu')
$$;

create table public.shop_device (
  id boolean primary key default true check (id),
  seen_at timestamptz,
  started_at timestamptz,
  printer_ok boolean,
  running boolean, -- both print-bridge programs are up
  version text,
  ready_version text, -- downloaded, waiting to install
  volume int not null default 100 check (volume between 0 and 100)
);
insert into public.shop_device default values;

create table public.shop_sounds (
  id uuid primary key default gen_random_uuid(),
  sound text not null,
  title text not null default '',
  status text not null default 'pending' check (status in ('pending', 'printing', 'done', 'failed')),
  created_at timestamptz not null default clock_timestamp(),
  done_at timestamptz
);
create index shop_sounds_created on public.shop_sounds (created_at desc);

create table public.shop_device_commands (
  id uuid primary key default gen_random_uuid(),
  command text not null check (command in ('test_print', 'test_sound', 'volume', 'restart', 'update')),
  status text not null default 'pending' check (status in ('pending', 'printing', 'done', 'failed')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);

alter table public.shop_device enable row level security;
alter table public.shop_sounds enable row level security;
alter table public.shop_device_commands enable row level security;
revoke all on public.shop_device, public.shop_sounds, public.shop_device_commands from anon, authenticated;

-- print-bridge plays the broadcast. The row lets the window say whether it did.
create or replace function public.shop_sound(p_sound text, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('sound', p_sound, 'title', p_title), 'play_sound', 'shop-sound-alerts', false);
  delete from public.shop_sounds where created_at < now() - interval '30 days';
  insert into public.shop_sounds (sound, title) values (p_sound, coalesce(p_title, ''));
end $$;

-- The sound buttons in Orders and Buying.
create function public.play_sound(p_sound text, p_title text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_staff() or public.can_use('pos')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_sound is null or p_sound !~ '^[a-z_]{1,30}$' then raise exception 'Unknown sound'; end if;
  perform public.shop_sound(p_sound, left(coalesce(p_title, ''), 80));
end $$;

-- "A button was pressed", for the window. Nothing about it goes over the air.
create function public.shop_device_nudge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}', 'work', 'shop:device', true);
  return null;
end $$;
create trigger shop_device_nudge after insert on public.shop_device_commands for each statement execute function public.shop_device_nudge();

create policy "shop device: receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:device' and (select public.can_use('print')));

create function public.device_guard() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.can_use('print') or public.jwt_role() <> 'device' then raise exception 'Not allowed' using errcode = '42501'; end if;
end $$;

-- The oldest button press not taken yet (null: none). A press older than 2 minutes is forgotten.
create function public.device_command() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public.device_guard();
  update public.shop_device_commands set status = 'failed' where status = 'pending' and created_at < now() - interval '2 minutes';
  update public.shop_device_commands c set status = 'printing'
    where c.id = (select id from public.shop_device_commands where status = 'pending' order by created_at limit 1 for update skip locked)
    returning jsonb_build_object('id', c.id, 'command', c.command) into v;
  return v;
end $$;

create function public.device_command_done(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  update public.shop_device_commands set status = case when p_ok then 'done' else 'failed' end, done_at = now() where id = p_id and status = 'printing';
end $$;

-- "I'm here", every 20 seconds. Answers with the volume. p_started: the two programs were started since the last one.
create function public.device_beat(p_printer boolean, p_running boolean, p_version text, p_ready text default null, p_started boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  perform public.device_guard();
  -- Back after a break: nobody saw whether the sounds since then played.
  delete from public.shop_sounds where status = 'pending' and exists (select 1 from public.shop_device where seen_at is null or seen_at < now() - interval '75 seconds');
  update public.shop_device set seen_at = now(), started_at = case when p_started then now() else started_at end,
    printer_ok = p_printer, running = p_running, version = left(p_version, 20), ready_version = left(p_ready, 20)
  where id returning volume into v;
  return jsonb_build_object('volume', v);
end $$;

-- print-bridge played a sound, or said it couldn't. An error can come after "played". A delivery slip's own sound
-- was never sent as one, so it's added here.
create function public.device_heard(p_sound text, p_title text, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  update public.shop_sounds set status = case when p_ok then 'done' else 'failed' end, done_at = case when p_ok then now() end
    where id = (select id from public.shop_sounds where sound = p_sound and (title = p_title or p_title = '')
        and created_at > now() - interval '10 minutes' and (status = 'pending' or (status = 'done' and not p_ok))
      order by status = 'pending' desc, created_at desc limit 1);
  if not found then
    insert into public.shop_sounds (sound, title, status, done_at)
    values (left(p_sound, 30), left(coalesce(p_title, ''), 80), case when p_ok then 'done' else 'failed' end, case when p_ok then now() end);
  end if;
end $$;

-- A test goes the way of a real ticket and a real sound, through print-bridge.
create function public.device_test(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  if p_kind = 'print' then
    insert into public.print_jobs (order_no, table_no, items) values ('TEST', 'Test', '[{"qty": 1, "name": "ပရင်တာ အလုပ်လုပ်ပါတယ်"}]');
  elsif p_kind = 'sound' then
    perform public.shop_sound('bolt', 'Test sound');
  else
    raise exception 'Unknown test';
  end if;
end $$;

-- A sound print-bridge hasn't played after 2 minutes never reached it: it doesn't try again.
create function public.shop_sound_state(s public.shop_sounds) returns text
language sql stable set search_path = '' as $$
  select case when s.status = 'pending' and s.created_at < now() - interval '2 minutes' then 'failed' else s.status end
$$;

-- Today's sounds for the window on the computer.
create function public.device_sounds() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.device_guard();
  return (select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'title', title, 'sound', sound, 'status', public.shop_sound_state(s)) order by created_at), '[]')
    from public.shop_sounds s where created_at >= date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok');
end $$;

-- Settings › Shop device. p_command: the button press being waited for.
create function public.shop_device_view(p_command uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'online', coalesce(d.seen_at > now() - interval '75 seconds', false), 'seen_at', d.seen_at, 'started_at', d.started_at,
    'printer_ok', d.printer_ok, 'running', d.running, 'version', d.version, 'ready_version', d.ready_version, 'volume', d.volume,
    'command', (select jsonb_build_object('status', c.status, 'created_at', c.created_at) from public.shop_device_commands c where c.id = p_command),
    'sounds', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'sound', s.sound, 'title', s.title, 'at', s.created_at,
        'state', case public.shop_sound_state(s) when 'done' then 'played' when 'failed' then 'failed' else 'waiting' end) order by s.created_at desc), '[]')
      from (select * from public.shop_sounds order by created_at desc limit 5) s))
    from public.shop_device d);
end $$;

create function public.shop_device_command(p_command text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.shop_device_commands where created_at < now() - interval '30 days';
  insert into public.shop_device_commands (command) values (p_command) returning id into v;
  return v;
end $$;

create function public.shop_device_volume(p_volume int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.shop_device set volume = p_volume where id;
  insert into public.shop_device_commands (command) values ('volume');
end $$;

do $$
declare f regprocedure;
begin
  foreach f in array array['public.shop_sound(text, text)', 'public.shop_device_nudge()', 'public.device_guard()', 'public.shop_sound_state(public.shop_sounds)',
    'public.play_sound(text, text)', 'public.device_command()', 'public.device_command_done(uuid, boolean)', 'public.device_beat(boolean, boolean, text, text, boolean)',
    'public.device_heard(text, text, boolean)', 'public.device_test(text)', 'public.device_sounds()', 'public.shop_device_view(uuid)',
    'public.shop_device_command(text)', 'public.shop_device_volume(int)']::regprocedure[] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '(shop_sound|shop_device_nudge|device_guard|shop_sound_state)\(' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;

-- New versions of the app: put in by hand, read only by the shop computer.
insert into storage.buckets (id, name, public, file_size_limit) values ('shop-app', 'shop-app', false, 314572800);
create policy "shop app: device reads" on storage.objects for select to authenticated
  using (bucket_id = 'shop-app' and (select public.jwt_role()) = 'device' and (select public.can_use('print')));
