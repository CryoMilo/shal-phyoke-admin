-- The shop's computer: the desktop app that replaces print-bridge. It signs in as a device with the "print"
-- module, takes its work through the functions below and can read no table. Admins see it in Settings › Shop device.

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
  version text,
  ready_version text, -- downloaded, waiting to install
  volume int not null default 80 check (volume between 0 and 100)
);
insert into public.shop_device default values;

-- Status words are the print queues' own, so one pair of functions serves every queue.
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

-- Every sound is kept until the shop computer says it played. The broadcast stays for the old print-bridge.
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

-- "There is work", with only the queue's name: no order or customer goes over the air.
create function public.shop_device_nudge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('queue', tg_table_name), 'work', 'shop:device', true);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['print_jobs', 'cash_slips', 'cancel_tickets', 'payslip_prints', 'delivery_pager_jobs', 'shop_sounds', 'shop_device_commands'] loop
    execute format('create trigger shop_device_nudge after insert on public.%I for each statement execute function public.shop_device_nudge()', t);
  end loop;
end $$;

create policy "shop device: receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:device' and (select public.can_use('print')));

create function public.device_guard() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.can_use('print') or public.jwt_role() <> 'device' then raise exception 'Not allowed' using errcode = '42501'; end if;
end $$;

-- How long a job may wait: a ticket 20 minutes (as print-bridge), a sound 10, a button press 2.
create function public.device_queue_age(p_queue text) returns interval
language sql immutable set search_path = '' as $$
  select case
    when p_queue in ('print_jobs', 'cash_slips', 'cancel_tickets', 'payslip_prints', 'delivery_pager_jobs') then interval '20 minutes'
    when p_queue = 'shop_sounds' then interval '10 minutes'
    when p_queue = 'shop_device_commands' then interval '2 minutes'
  end
$$;

-- Claims the oldest waiting job and returns it (null: nothing waits). A claimed job is never handed out twice.
create function public.device_take(p_queue text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare age interval := public.device_queue_age(p_queue); job jsonb;
begin
  perform public.device_guard();
  if age is null then raise exception 'Unknown queue'; end if;
  execute format('update public.%I set status = ''failed'' where status = ''pending'' and created_at < now() - $1', p_queue) using age;
  if p_queue = 'shop_sounds' then -- the same sound waiting twice plays once
    update public.shop_sounds s set status = 'failed' where s.status = 'pending'
      and exists (select 1 from public.shop_sounds n where n.status = 'pending' and n.sound = s.sound and (n.created_at, n.id) > (s.created_at, s.id));
  end if;
  execute format('update public.%1$I t set status = ''printing'' where t.id = (select id from public.%1$I where status = ''pending'' order by created_at limit 1 for update skip locked) returning to_jsonb(t)', p_queue) into job;
  return job;
end $$;

create function public.device_done(p_queue text, p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  if public.device_queue_age(p_queue) is null then raise exception 'Unknown queue'; end if;
  execute format('update public.%I set status = $1, %I = case when $2 then now() end where id = $3 and status = ''printing''',
    p_queue, case when p_queue in ('shop_sounds', 'shop_device_commands') then 'done_at' else 'printed_at' end)
    using case when p_ok then 'done' else 'failed' end, p_ok, p_id;
end $$;

-- "I'm here", every 20 seconds. Answers with the volume and the queues that wait, in case a message got lost.
create function public.device_beat(p_printer boolean, p_version text, p_ready text default null, p_started boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  perform public.device_guard();
  update public.shop_device set seen_at = now(), started_at = case when p_started then now() else started_at end,
    printer_ok = p_printer, version = left(p_version, 20), ready_version = left(p_ready, 20)
  where id returning volume into v;
  return jsonb_build_object('volume', v, 'work', to_jsonb(array_remove(array[
    case when exists (select 1 from public.print_jobs where status = 'pending') then 'print_jobs' end,
    case when exists (select 1 from public.cancel_tickets where status = 'pending') then 'cancel_tickets' end,
    case when exists (select 1 from public.delivery_pager_jobs where status = 'pending') then 'delivery_pager_jobs' end,
    case when exists (select 1 from public.cash_slips where status = 'pending') then 'cash_slips' end,
    case when exists (select 1 from public.payslip_prints where status = 'pending') then 'payslip_prints' end,
    case when exists (select 1 from public.shop_sounds where status = 'pending') then 'shop_sounds' end,
    case when exists (select 1 from public.shop_device_commands where status = 'pending') then 'shop_device_commands' end], null)));
end $$;

-- A test sound, from the page or the window: kept with the others, so a working test clears "didn't play".
create function public.device_tested(p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  insert into public.shop_sounds (sound, title, status, done_at)
  values ('test', 'Test sound', case when p_ok then 'done' else 'failed' end, case when p_ok then now() end);
end $$;

-- Today's sounds for the window on the computer.
create function public.device_sounds() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.device_guard();
  return (select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'title', title, 'sound', sound, 'status', status) order by created_at), '[]')
    from public.shop_sounds where created_at >= date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok');
end $$;

-- Settings › Shop device. p_command: the button press being waited for.
create function public.shop_device_view(p_command uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'online', coalesce(d.seen_at > now() - interval '75 seconds', false), 'seen_at', d.seen_at, 'started_at', d.started_at,
    'printer_ok', d.printer_ok, 'version', d.version, 'ready_version', d.ready_version, 'volume', d.volume,
    'command', (select jsonb_build_object('status', c.status, 'created_at', c.created_at) from public.shop_device_commands c where c.id = p_command),
    'sounds', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'sound', s.sound, 'title', s.title, 'at', s.created_at,
        'state', case when s.status = 'done' then 'played'
          when s.status = 'failed' or s.created_at < now() - interval '10 minutes' then 'failed' else 'waiting' end) order by s.created_at desc), '[]')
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

revoke execute on function public.shop_sound(text, text), public.shop_device_nudge(), public.device_guard(), public.device_queue_age(text),
  public.play_sound(text, text), public.device_take(text), public.device_done(text, uuid, boolean), public.device_beat(boolean, text, text, boolean),
  public.device_tested(boolean), public.device_sounds(), public.shop_device_view(uuid), public.shop_device_command(text), public.shop_device_volume(int) from public, anon, authenticated;
grant execute on function public.play_sound(text, text), public.device_take(text), public.device_done(text, uuid, boolean),
  public.device_beat(boolean, text, text, boolean), public.device_tested(boolean), public.device_sounds(), public.shop_device_view(uuid), public.shop_device_command(text),
  public.shop_device_volume(int) to authenticated;

-- New versions of the app: put in by hand, read only by the shop computer.
insert into storage.buckets (id, name, public, file_size_limit) values ('shop-app', 'shop-app', false, 314572800);
create policy "shop app: device reads" on storage.objects for select to authenticated
  using (bucket_id = 'shop-app' and (select public.jwt_role()) = 'device' and (select public.can_use('print')));
