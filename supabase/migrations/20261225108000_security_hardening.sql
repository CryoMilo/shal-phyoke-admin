-- Security hardening before the Order App goes public (2026-12-25).

-- 1. The public (anon) role reads and writes no table: the customer pages only call token-locked functions.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
-- Row security does not cover these three, and the app never uses them.
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from authenticated;

-- 2. The public runs three functions: the menu, My orders and an order's status, each locked by its link token.
--    order_page_state is only called by the messenger function. Signed-in users keep what they could run.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger,
           has_function_privilege('authenticated', p.oid, 'execute') as app,
           has_function_privilege('service_role', p.oid, 'execute') as service
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.proname not in ('get_order_status', 'order_page_menu', 'order_page_history')
      and has_function_privilege('anon', p.oid, 'execute')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.is_trigger then
      execute format('revoke execute on function %s from authenticated', f.sig);
    elsif f.app then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if f.service then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;
revoke execute on function public.order_page_state(text) from authenticated;

-- 3. Leftover realtime rules on production: anyone could send and listen on an old channel nothing uses.
drop policy if exists "anyone_can_send_realtime_messages" on realtime.messages;
drop policy if exists "anyone_can_receive_realtime_messages" on realtime.messages;

-- 4. Picture buckets take pictures only (never a page or an SVG with a script in it).
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/avif']
where id in ('menu_items', 'pillow');

-- 5. Counting tries: sign-ins per internet address, Order App actions per customer.
create table public.rate_hits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 1,
  primary key (key, window_start)
);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;

-- True while this key is within p_max tries in the current window; counts this try.
create function public.rate_ok(p_key text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path to '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds);
  v_hits int;
begin
  insert into public.rate_hits as r (key, window_start) values (p_key, v_window)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  if v_hits = 1 then
    delete from public.rate_hits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end $$;
revoke execute on function public.rate_ok(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_ok(text, int, int) to service_role;

-- 6. Making an employee inactive signs them out everywhere (staff-login also refuses them).
create function public.employees_inactive_sign_out() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  delete from auth.sessions s using public.shop_accounts a where a.employee_id = new.id and s.user_id = a.id;
  return null;
end $$;
revoke execute on function public.employees_inactive_sign_out() from public, anon, authenticated;
create trigger employees_inactive_sign_out after update of is_active on public.employees
  for each row when (old.is_active is distinct from new.is_active and new.is_active is not true)
  execute function public.employees_inactive_sign_out();
-- Anyone already inactive.
delete from auth.sessions s using public.shop_accounts a, public.employees e
where a.id = s.user_id and e.id = a.employee_id and e.is_active is not true;

-- 7. Pillow is no longer an AI: its Gemini key functions and the settings note about the key go.
drop function if exists public.pillow_set_gemini_key(text);
drop function if exists public.pillow_gemini_key();
delete from public.app_settings where key = 'pillow_key';
