-- Pillow's greeting picture (Damian, 2026-12-23): the setting is app_settings.pillow.greeting = { path, on, at }, the file
-- under order-page/greeting/. A file the setting no longer uses is deleted 7 days after the setting last changed (`at`),
-- so a recent greeting can still load it; uploads older than 7 days that were never saved go too.
create function public.due_greeting_files() returns table (order_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  -- order_id is always null: purge-proofs clears no row for these.
  select null::uuid, f.name
  from storage.objects f
  cross join (select value -> 'greeting' as g from public.app_settings where key = 'pillow') s
  where f.bucket_id = 'order-page'
    and f.name like 'greeting/%'
    and f.name is distinct from s.g ->> 'path'
    and f.created_at < now() - interval '7 days'
    and coalesce((s.g ->> 'at')::timestamptz, '-infinity') < now() - interval '7 days'
  limit 500;
$$;
revoke execute on function public.due_greeting_files() from public, anon, authenticated;
grant execute on function public.due_greeting_files() to service_role;

create or replace function public.purge_due_proofs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.due_proof_files()) and not exists (select 1 from public.due_refund_photos())
     and not exists (select 1 from public.due_slip_files()) and not exists (select 1 from public.due_greeting_files()) then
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
revoke execute on function public.purge_due_proofs() from public, anon, authenticated;
