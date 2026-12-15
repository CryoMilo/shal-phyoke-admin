-- Telegram alerts, after the first local test (2026-12-16):
-- 1. pg_net gave the function 5 seconds; a cold start took longer. 30 seconds now.
-- 2. Payment switches alert only when staff did it, like refunds (Mint's message says "someone from staff").
create or replace function public.telegram_post(p_kind text, p_order uuid, p_extra jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/telegram',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
    body := jsonb_build_object('kind', p_kind, 'order_id', p_order, 'extra', coalesce(p_extra, '{}')),
    timeout_milliseconds := 30000);
end;
$$;

create or replace function public.payment_change_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then
    perform public.telegram_post('payment', new.order_id,
      jsonb_build_object('from', new.from_method, 'to', new.to_method, 'by', new.changed_by_name));
  end if;
  return null;
end;
$$;

revoke execute on function public.telegram_post(text, uuid, jsonb), public.payment_change_telegram() from public, anon, authenticated;
