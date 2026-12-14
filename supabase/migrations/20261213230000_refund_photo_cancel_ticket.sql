-- Refund photos and kitchen cancel tickets (docs/overhaul/2026-12-13-cash-count-design.md, Additions).

-- Staff refunds carry a photo of the money handed back. Private: POS uploads, only admins look.
-- Kept 60 days, unlike delivery proofs (order-proofs, public, gone 20 minutes after closing).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('refund-photos', 'refund-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "refund photos: pos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'refund-photos' and (select public.can_use('pos')));
create policy "refund photos: admin select" on storage.objects for select to authenticated
  using (bucket_id = 'refund-photos' and (select public.is_admin()));

alter table public.orders add column refund_photo_path text, add column cancelled_by_name text;

-- The kitchen's cancel slip. A separate table, not print_jobs: a print-bridge that hasn't been
-- updated reads every print_jobs row as a kitchen ticket, and never sees this table.
create table public.cancel_tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_no text not null,
  table_no text, -- dine-in only
  customer_name text, -- other orders: the name; a delivery without one shows its address, then "Delivery"
  ordered_at timestamptz not null,
  submitted_by text,
  cancelled_by text,
  cancelled_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'printing', 'done', 'failed')),
  printed_at timestamptz,
  created_at timestamptz not null default now()
);
create index cancel_tickets_pending on public.cancel_tickets (created_at) where status = 'pending';
create index cancel_tickets_order on public.cancel_tickets (order_id);
alter table public.cancel_tickets enable row level security;
create policy "cancel_tickets: admin select" on public.cancel_tickets for select to authenticated using ((select public.is_admin()));
revoke all on public.cancel_tickets from anon;
alter publication supabase_realtime add table public.cancel_tickets;

drop function public.cancel_order(uuid, text);
create function public.cancel_order(p_order_id uuid, p_reason text default null, p_photo_path text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
  v_admin boolean := (select public.is_admin());
  v_name text := public.current_actor_name();
begin
  if o.pos_order_status = 'cancelled' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  if o.payment_status = 'paid' and not v_admin then
    if nullif(trim(p_reason), '') is null then
      raise exception 'give a reason for the refund' using errcode = 'P0001';
    end if;
    -- The photo must be one uploaded into this order's folder.
    if p_photo_path is null or split_part(p_photo_path, '/', 1) <> p_order_id::text
       or not exists (select 1 from storage.objects where bucket_id = 'refund-photos' and name = p_photo_path) then
      raise exception 'take a photo of the refund' using errcode = 'P0001';
    end if;
  end if;
  update public.orders
  set pos_order_status = 'cancelled',
      payment_status = case when payment_status = 'paid' then 'refunded'::public.payment_status else payment_status end,
      cancel_reason = nullif(trim(p_reason), ''),
      refund_photo_path = case when payment_status = 'paid' then p_photo_path end,
      cancelled_by_name = v_name
  where id = p_order_id returning * into o;

  -- A kitchen ticket still waiting is stopped (the kitchen never saw it); one already printed gets a cancel slip.
  update public.print_jobs set status = 'failed' where order_no = o.order_number and status = 'pending';
  if exists (select 1 from public.print_jobs where order_no = o.order_number and status in ('printing', 'done')) then
    insert into public.cancel_tickets (order_id, order_no, table_no, customer_name, ordered_at, submitted_by, cancelled_by)
    values (o.id, o.order_number, case when o.order_type = 'dine_in' then public.table_label(o.order_type, o.table_number) end,
            case when o.order_type = 'delivery' then coalesce(nullif(trim(o.customer_name), ''), nullif(trim(o.delivery_address), ''), 'Delivery')
                 when o.order_type <> 'dine_in' then coalesce(nullif(trim(o.customer_name), ''), 'Takeaway') end, o.created_at,
            o.created_by_name, v_name);
  end if;
  return o;
end;
$$;
revoke execute on function public.cancel_order(uuid, text, text) from public, anon;
grant execute on function public.cancel_order(uuid, text, text) to authenticated;

-- For the purge-proofs function: refund photos older than 60 days.
create function public.due_refund_photos() returns table (order_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select case when split_part(f.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(f.name, '/', 1)::uuid end, f.name
  from storage.objects f
  where f.bucket_id = 'refund-photos' and f.created_at < now() - interval '60 days'
  limit 500;
$$;
revoke execute on function public.due_refund_photos() from public, anon, authenticated;
grant execute on function public.due_refund_photos() to service_role;

-- The 5-minute job calls the purge function when either kind is due.
create or replace function public.purge_due_proofs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.due_proof_files()) and not exists (select 1 from public.due_refund_photos()) then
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
