-- App order slips go 30 days after the request ends (Damian, 2026-12-23): placed ones 30 days after the POS order
-- closed, cancelled or expired ones 30 days after their last change. The 5-minute purge job removes them
-- (Storage files can only be deleted through the Storage API: the purge-proofs function).
create function public.due_slip_files() returns table (order_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  -- order_id is the request (bot_orders.id): purge-proofs clears its dead slip link.
  select d.id, f.name
  from storage.objects f
  join public.bot_orders d on d.id = case when split_part(f.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(f.name, '/', 1)::uuid end
  left join public.orders o on o.id = d.order_id
  where f.bucket_id = 'order-slips'
    and (case when d.order_id is not null then o.closed_at
              when d.status in ('cancelled', 'expired', 'handover') then d.updated_at end) < now() - interval '30 days'
  limit 500;
$$;
revoke execute on function public.due_slip_files() from public, anon, authenticated;
grant execute on function public.due_slip_files() to service_role;

create or replace function public.purge_due_proofs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.due_proof_files()) and not exists (select 1 from public.due_refund_photos())
     and not exists (select 1 from public.due_slip_files()) then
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
