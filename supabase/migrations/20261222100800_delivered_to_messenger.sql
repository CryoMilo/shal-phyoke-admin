-- Delivered reaches every Messenger-bound delivery customer (Damian, 2026-12-21): Pillow's own orders as before,
-- plus any delivery order whose customer has a Messenger id, even when Pillow is off or didn't take the order.
create function public.messenger_should_notify(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.bot_orders where order_id = p_order)
      or exists (
        select 1 from public.orders o join public.customers c on c.id = o.customer_id
        where o.id = p_order and o.order_type = 'delivery' and c.messenger_psid is not null);
$$;
revoke all on function public.messenger_should_notify(uuid) from public, anon, authenticated;

create or replace function public.orders_messenger_delivered()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if old.delivered_at is not null or new.delivered_at is null or not public.messenger_should_notify(new.id) then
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
    body := jsonb_build_object('kind', 'delivered', 'order_id', new.id),
    timeout_milliseconds := 30000);
  return null;
end;
$$;
