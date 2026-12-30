-- Settings › Shop device: "Update print programs" and "Go back", pressed by an admin while the shop is closed. The
-- laptop's window does it (git pull and pm2 restart) and says how it went. An update pressed while the laptop is off is
-- saved until it comes on, or cancelled. A window from before this still works.

alter table public.shop_device add column code_at timestamptz, add column back_at timestamptz; -- when the running version, and the one to go back to, were made
alter table public.shop_device_commands
  add column note text, -- how it went: same, done, open, hands, undone
  add column saved boolean not null default false; -- pressed while the laptop was off: waits for it
alter table public.shop_device_commands drop constraint shop_device_commands_command_check;
alter table public.shop_device_commands add constraint shop_device_commands_command_check
  check (command in ('test_print', 'test_sound', 'volume', 'restart', 'update', 'update_code', 'back_code'));

-- 22:00 to 9:00 and Sunday, Bangkok. The same hours as shopClosed in print-bridge/desktop/shop.js, which looks too.
create function public.shop_closed(p_at timestamptz default now()) returns boolean
language sql stable set search_path = '' as $$
  select extract(hour from b) >= 22 or extract(hour from b) < 9 or extract(dow from b) = 0 from (select p_at at time zone 'Asia/Bangkok' as b) x
$$;

-- The oldest button press not taken yet (null: none). A press older than 2 minutes is forgotten, unless it was saved.
-- The laptop does one at a time: one it took before and never answered was cut off.
create or replace function public.device_command() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public.device_guard();
  update public.shop_device_commands set status = 'failed', done_at = now()
    where status = 'printing' or (status = 'pending' and not saved and created_at < now() - interval '2 minutes');
  update public.shop_device_commands c set status = 'printing'
    where c.id = (select id from public.shop_device_commands where status = 'pending' order by created_at limit 1 for update skip locked)
    returning jsonb_build_object('id', c.id, 'command', c.command, 'saved', c.saved) into v;
  return v;
end $$;

drop function public.device_command_done(uuid, boolean);
create function public.device_command_done(p_id uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.device_guard();
  update public.shop_device_commands set status = case when p_ok then 'done' else 'failed' end, note = left(p_note, 20), done_at = now() where id = p_id and status = 'printing';
end $$;

-- "I'm here", every 20 seconds. Answers with the volume. p_started: the two programs were started since the last one.
drop function public.device_beat(boolean, boolean, text, text, boolean);
create function public.device_beat(p_printer boolean, p_running boolean, p_version text, p_ready text default null, p_started boolean default false,
  p_code_at timestamptz default null, p_back_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  perform public.device_guard();
  -- Back after a break: nobody saw whether the sounds since then played.
  delete from public.shop_sounds where status = 'pending' and exists (select 1 from public.shop_device where seen_at is null or seen_at < now() - interval '75 seconds');
  update public.shop_device set seen_at = now(), started_at = case when p_started then now() else started_at end,
    printer_ok = p_printer, running = p_running, version = left(p_version, 20), ready_version = left(p_ready, 20), code_at = p_code_at, back_at = p_back_at
  where id returning volume into v;
  return jsonb_build_object('volume', v);
end $$;

-- Settings › Shop device. p_command: the button press being waited for.
create or replace function public.shop_device_view(p_command uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'online', coalesce(d.seen_at > now() - interval '75 seconds', false), 'seen_at', d.seen_at, 'started_at', d.started_at,
    'printer_ok', d.printer_ok, 'running', d.running, 'version', d.version, 'ready_version', d.ready_version, 'volume', d.volume,
    'code_at', d.code_at, 'back_at', d.back_at, 'closed', public.shop_closed(),
    'command', (select jsonb_build_object('status', c.status, 'note', c.note, 'saved', c.saved, 'created_at', c.created_at) from public.shop_device_commands c where c.id = p_command),
    -- The last update, when it was a saved one: waiting, or how it went while nobody looked.
    'saved', (select case when c.saved then jsonb_build_object('status', c.status, 'note', c.note, 'at', coalesce(c.done_at, c.created_at)) end
      from public.shop_device_commands c where c.command in ('update_code', 'back_code') order by c.created_at desc limit 1),
    'sounds', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'sound', s.sound, 'title', s.title, 'at', s.created_at,
        'state', case public.shop_sound_state(s) when 'done' then 'played' when 'failed' then 'failed' else 'waiting' end) order by s.created_at desc), '[]')
      from (select * from public.shop_sounds order by created_at desc limit 5) s))
    from public.shop_device d);
end $$;

create or replace function public.shop_device_command(p_command text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_command in ('update_code', 'back_code') and not public.shop_closed() then raise exception 'The shop is open' using errcode = 'P0001'; end if;
  delete from public.shop_device_commands where created_at < now() - interval '30 days' or (saved and status = 'pending' and p_command in ('update_code', 'back_code'));
  insert into public.shop_device_commands (command, saved)
    select p_command, p_command = 'update_code' and coalesce(d.seen_at < now() - interval '75 seconds', true) from public.shop_device d
    returning id into v;
  return v;
end $$;

-- Too late once the laptop has taken it.
create function public.shop_device_cancel_update() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.shop_device_commands where saved and status = 'pending';
end $$;

revoke execute on function public.shop_closed(timestamptz), public.shop_device_cancel_update(), public.device_command_done(uuid, boolean, text),
  public.device_beat(boolean, boolean, text, text, boolean, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.shop_device_cancel_update(), public.device_command_done(uuid, boolean, text),
  public.device_beat(boolean, boolean, text, text, boolean, timestamptz, timestamptz) to authenticated;
