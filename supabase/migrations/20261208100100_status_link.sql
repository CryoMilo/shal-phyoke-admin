-- Order status link (docs/overhaul/2026-12-08-order-status-link-design.md): a read-only, expiring page for
-- the customer, refreshed by a button on the page, with a proof photo staff upload from Active orders.

-- When each step happened, a proof photo, and an outside rider's share link.
alter table public.orders
  add column ready_at timestamptz,
  add column out_for_delivery_at timestamptz,
  add column closed_at timestamptz,
  add column proof_path text,
  add column ride_link text,
  -- Staff mark a delivery delivered; only an admin's Complete closes it. Who is set by mark_delivered, never the client.
  add column delivered_at timestamptz,
  add column delivered_by_name text;

create function public.orders_status_times() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.pos_order_status is distinct from old.pos_order_status then
    case new.pos_order_status
      when 'ready' then new.ready_at := coalesce(new.ready_at, now());
      when 'out_for_delivery' then new.out_for_delivery_at := coalesce(new.out_for_delivery_at, now());
      when 'completed', 'cancelled' then new.closed_at := now();
      else null;
    end case;
  end if;
  return new;
end;
$$;
create trigger orders_status_times before update of pos_order_status on public.orders
  for each row execute function public.orders_status_times();


-- One link per order, made on first copy. Never readable directly: only through the functions below.
create table public.order_links (
  order_id uuid primary key references public.orders (id) on delete cascade,
  token text not null unique default translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'),
  created_at timestamptz not null default now()
);
alter table public.order_links enable row level security;
revoke all on public.order_links from anon, authenticated;

create function public.order_link(p_order_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_type public.order_type;
  v_token text;
begin
  perform public.require_pos();
  select order_type into v_type from public.orders where id = p_order_id;
  if v_type is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if v_type not in ('takeaway', 'delivery') then
    raise exception 'only takeaway and delivery orders have a status link' using errcode = 'P0001';
  end if;
  insert into public.order_links (order_id) values (p_order_id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = p_order_id;
  return v_token;
end;
$$;

-- Cooked and packed: a takeaway waits to be collected, a delivery for its rider (ours, or one the customer sends).
create function public.mark_ready(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type not in ('takeaway', 'delivery') then
    raise exception 'not a takeaway or delivery order' using errcode = 'P0001';
  end if;
  if o.pos_order_status = 'ready' then
    return o;
  end if;
  if o.pos_order_status <> 'pending' then
    raise exception 'order not cooking: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders set pos_order_status = 'ready' where id = p_order_id returning * into o;
  return o;
end;
$$;

-- set_out_for_delivery as in 20261206110400_stage2_order_lifecycle.sql, from ready too.
create or replace function public.set_out_for_delivery(p_order_id uuid, p_trip_id uuid default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if o.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders
  set pos_order_status = 'out_for_delivery',
      delivery_trip_id = coalesce(p_trip_id, delivery_trip_id)
  where id = p_order_id returning * into o;
  return o;
end;
$$;

-- Staff tap Delivered once the rider has handed it over; the name is the caller's own.
create function public.mark_delivered(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if o.delivered_at is not null then
    raise exception 'already delivered' using errcode = 'P0001';
  end if;
  if o.pos_order_status <> 'out_for_delivery' then
    raise exception 'not out for delivery: the order is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders set delivered_at = now(), delivered_by_name = public.current_actor_name()
  where id = p_order_id returning * into o;
  return o;
end;
$$;

-- A mis-tap: Delivered is cleared first; Ready goes back to cooking; Out for delivery back to Ready, or to cooking if Ready was skipped.
create function public.undo_order_status(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'out_for_delivery' and o.delivered_at is not null then
    update public.orders set delivered_at = null, delivered_by_name = null where id = p_order_id returning * into o;
  elsif o.pos_order_status = 'ready' then
    update public.orders set pos_order_status = 'pending', ready_at = null where id = p_order_id returning * into o;
  elsif o.pos_order_status = 'out_for_delivery' then
    update public.orders
    set pos_order_status = case when ready_at is null then 'pending' else 'ready' end::public.order_status,
        out_for_delivery_at = null
    where id = p_order_id returning * into o;
  else
    raise exception 'nothing to undo: the order is %', o.pos_order_status using errcode = 'P0001';
  end if;
  return o;
end;
$$;

-- complete_order and cancel_order as in 20261206110400_stage2_order_lifecycle.sql, with 'ready' open too.
create or replace function public.complete_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'completed' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  if o.payment_status <> 'paid' then
    raise exception 'order not paid' using errcode = 'P0001';
  end if;
  if o.order_type = 'delivery' and o.delivery_trip_id is null and o.delivery_provider is distinct from 'bolt' then
    raise exception 'delivery not assigned to a trip or Bolt' using errcode = 'P0001';
  end if;
  -- Staff go as far as Delivered; an admin checks the trip and completes it.
  if o.order_type = 'delivery' and not public.is_admin() then
    raise exception 'only an admin can complete a delivery' using errcode = 'P0001';
  end if;
  update public.orders set pos_order_status = 'completed' where id = p_order_id returning * into o;
  return o;
end;
$$;

create or replace function public.cancel_order(p_order_id uuid, p_reason text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.pos_order_status = 'cancelled' then
    return o;
  end if;
  if o.pos_order_status not in ('pending', 'ready', 'out_for_delivery') then
    raise exception 'order not open: it is %', o.pos_order_status using errcode = 'P0001';
  end if;
  update public.orders
  set pos_order_status = 'cancelled',
      payment_status = case when payment_status = 'paid' then 'refunded'::public.payment_status else payment_status end,
      cancel_reason = nullif(trim(p_reason), '')
  where id = p_order_id returning * into o;
  return o;
end;
$$;

-- A delivery's proof photo (null removes it). The file lives at <order id>/<name> in order-proofs.
create function public.set_order_proof(p_order_id uuid, p_path text) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if p_path is not null and (p_path not like p_order_id::text || '/%' or length(p_path) > 200) then
    raise exception 'proof photo must be in the order''s folder' using errcode = 'P0001';
  end if;
  update public.orders set proof_path = p_path where id = p_order_id returning * into o;
  return o;
end;
$$;

-- A Grab Express / Bolt Send share link for the customer to follow the rider ('' clears it).
create function public.set_ride_link(p_order_id uuid, p_link text) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders := public.lock_order_for_pos(p_order_id);
  v_link text := nullif(trim(p_link), '');
begin
  if o.order_type <> 'delivery' then
    raise exception 'not a delivery order' using errcode = 'P0001';
  end if;
  if v_link is not null and (v_link !~ '^https://[^\s]+$' or length(v_link) > 500) then
    raise exception 'ride link must be an https link' using errcode = 'P0001';
  end if;
  update public.orders set ride_link = v_link where id = p_order_id returning * into o;
  return o;
end;
$$;

-- The customer's page. Valid while the order is open (at most 24 h) and until 20 min after it completes;
-- a cancelled order says so and nothing more. Returns null for an unknown token.
create function public.get_order_status(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_order uuid;
  o public.orders;
  v_rider text;
  v_building text;
begin
  if p_token is null or length(p_token) <> 32 then
    return null;
  end if;
  select order_id into v_order from public.order_links where token = p_token;
  if v_order is null then
    return null;
  end if;
  select * into o from public.orders where id = v_order;
  -- A cancelled (or refunded) order's link ends at once; a done order's 2 hours later; any link after 24 hours.
  if o.pos_order_status = 'cancelled'
     or (o.closed_at is not null and o.closed_at < now() - interval '2 hours')
     or (o.closed_at is null and o.created_at < now() - interval '24 hours') then
    return jsonb_build_object('state', 'expired');
  end if;
  select e.name into v_rider from public.delivery_trips t join public.employees e on e.id = t.employee_id
  where t.id = o.delivery_trip_id;
  select building_info into v_building from public.customers where id = o.customer_id;
  return jsonb_build_object(
    'state', 'open',
    'order_number', o.order_number, 'order_type', o.order_type, 'status', o.pos_order_status,
    'payment_status', o.payment_status, 'payment_method', o.payment_method,
    'subtotal', o.subtotal, 'discount_amount', o.discount_amount, 'delivery_fee', o.delivery_fee,
    'total_amount', o.total_amount, 'delivery_address', o.delivery_address,
    'building_info', v_building, 'provider', o.delivery_provider, 'ride_link', o.ride_link,
    'proof_path', o.proof_path, 'rider', v_rider, 'created_at', o.created_at, 'ready_at', o.ready_at,
    'out_for_delivery_at', o.out_for_delivery_at, 'closed_at', o.closed_at, 'delivered_at', o.delivered_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'parent_line_id', l.parent_line_id, 'kind', l.kind,
                'position', l.position, 'quantity', l.quantity, 'line_total', l.line_total,
                'name_burmese', l.name_burmese, 'name_english', l.name_english, 'note', l.note) order by l.position), '[]')
              from public.order_lines l where l.order_id = o.id),
    -- The kitchen queue for the cooking estimate, in the shape the POS's waiting-time maths reads. No customer data.
    'kitchen', case when o.pos_order_status = 'pending' then
      (select coalesce(jsonb_agg(jsonb_build_object('pos_order_status', k.pos_order_status, 'created_at', k.created_at,
          'order_lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kl.kind, 'quantity', kl.quantity,
              'name_burmese', kl.name_burmese, 'name_english', kl.name_english,
              'menu_items', jsonb_build_object('category', m.category))), '[]')
            from public.order_lines kl left join public.menu_items m on m.id = kl.menu_item_id where kl.order_id = k.id))), '[]')
       from public.orders k where k.pos_order_status = 'pending' and k.created_at > now() - interval '25 minutes')
    end);
end;
$$;

revoke execute on function public.orders_status_times(), public.order_link(uuid), public.mark_ready(uuid), public.mark_delivered(uuid), public.undo_order_status(uuid),
  public.set_order_proof(uuid, text), public.set_ride_link(uuid, text), public.get_order_status(text) from public, anon;
grant execute on function public.order_link(uuid), public.mark_ready(uuid), public.mark_delivered(uuid), public.undo_order_status(uuid), public.set_order_proof(uuid, text),
  public.set_ride_link(uuid, text) to authenticated;
grant execute on function public.get_order_status(text) to anon, authenticated;

-- Proof photos: public URLs under a random name, written only by POS accounts, gone 20 min after completion.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-proofs', 'order-proofs', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "order proofs: pos select" on storage.objects for select to authenticated
  using (bucket_id = 'order-proofs' and (select public.can_use('pos')));
create policy "order proofs: pos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-proofs' and (select public.can_use('pos')));
create policy "order proofs: pos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'order-proofs' and (select public.can_use('pos')));

-- SQL can't delete storage files, so the job asks the purge-proofs edge function, and only when one is due.
-- Needs vault secrets project_url and purge_proofs_secret (see the design doc's Production section).
create extension if not exists pg_net with schema extensions;

-- Every file in a closed order's folder, 20 minutes on, whether or not orders.proof_path still names it
-- (an upload whose save failed, or an old photo a Replace couldn't remove). For purge-proofs only.
create function public.due_proof_files() returns table (order_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select o.id, f.name
  from storage.objects f
  join public.orders o on o.id = case when split_part(f.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(f.name, '/', 1)::uuid end
  where f.bucket_id = 'order-proofs' and o.closed_at < now() - interval '20 minutes'
  limit 500;
$$;
revoke execute on function public.due_proof_files() from public, anon, authenticated;
grant execute on function public.due_proof_files() to service_role;

create function public.purge_due_proofs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.due_proof_files()) then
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

select cron.schedule('purge-order-proofs', '*/5 * * * *', $$select public.purge_due_proofs();$$);
