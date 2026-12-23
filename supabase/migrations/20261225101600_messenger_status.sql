-- Pillow keeps every Messenger customer posted: Ready, Out for delivery and the proof photo, any order type
-- (Damian, 2026-12-24). The edge function decides what each event says; this only tells it what happened.

create or replace function public.messenger_should_notify(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.bot_orders where order_id = p_order)
      or exists (
        select 1 from public.orders o join public.customers c on c.id = o.customer_id
        where o.id = p_order and c.messenger_psid is not null);
$$;
revoke all on function public.messenger_should_notify(uuid) from public, anon, authenticated;

create or replace function public.orders_messenger_status()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_body jsonb;
  v_url text;
  v_secret text;
begin
  if new.pos_order_status is distinct from old.pos_order_status and new.pos_order_status in ('ready', 'out_for_delivery') then
    v_body := jsonb_build_object('kind', 'status', 'order_id', new.id, 'status', new.pos_order_status);
  elsif new.proof_path is not null and new.proof_path is distinct from old.proof_path then -- a replaced photo too: the first may be wrong
    v_body := jsonb_build_object('kind', 'proof', 'order_id', new.id);
  else
    return null;
  end if;
  if not public.messenger_should_notify(new.id) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/messenger/event',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
    body := v_body,
    timeout_milliseconds := 30000);
  return null;
end;
$$;
revoke all on function public.orders_messenger_status() from public, anon, authenticated;

create trigger orders_messenger_status
  after update of pos_order_status, proof_path on public.orders
  for each row execute function public.orders_messenger_status();
