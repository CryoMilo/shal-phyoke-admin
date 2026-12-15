-- Telegram alerts (docs/overhaul/2026-12-15-telegram-alerts-design.md). The database decides what happened and asks the
-- telegram server function to say it; the function holds the bot tokens. Needs vault secrets project_url and
-- telegram_secret (the function's TELEGRAM_SECRET); without them every alert is skipped and orders work as before.

-- Alerts that must go once: late deliveries (kind 'late', ref = order id) and the printer outage ('printer', 'down').
create table public.telegram_sent (
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table public.telegram_sent enable row level security;
revoke all on public.telegram_sent from anon, authenticated;

create function public.telegram_post(p_kind text, p_order uuid, p_extra jsonb default '{}') returns void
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
    body := jsonb_build_object('kind', p_kind, 'order_id', p_order, 'extra', coalesce(p_extra, '{}')));
end;
$$;

create function public.orders_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.order_type = 'delivery' then
    if new.ride_link is distinct from old.ride_link or new.ride_cost is distinct from old.ride_cost then
      perform public.telegram_post('ride_link', new.id, jsonb_build_object('change',
        case when old.ride_link is null then 'added' when new.ride_link is null then 'removed' else 'updated' end));
    end if;
    if new.pos_order_status is distinct from old.pos_order_status and new.pos_order_status in ('ready', 'out_for_delivery') then
      perform public.telegram_post(case new.pos_order_status when 'ready' then 'ready' else 'out' end, new.id);
    end if;
    if new.proof_path is not null and new.proof_path is distinct from old.proof_path then
      perform public.telegram_post('proof', new.id);
    end if;
  end if;
  if new.payment_status = 'refunded' and old.payment_status <> 'refunded' and not (select public.is_admin()) then
    perform public.telegram_post('refund', new.id);
  end if;
  return null;
end;
$$;
create trigger orders_telegram after update on public.orders
  for each row execute function public.orders_telegram();

create function public.payment_change_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.telegram_post('payment', new.order_id,
    jsonb_build_object('from', new.from_method, 'to', new.to_method, 'by', new.changed_by_name));
  return null;
end;
$$;
create trigger order_payment_changes_telegram after insert on public.order_payment_changes
  for each row execute function public.payment_change_telegram();

-- Every minute: deliveries not out 40 minutes after ordering (once each); tickets stuck over 2 minutes (once per outage).
create function public.telegram_watch() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_waiting int;
begin
  for r in
    insert into public.telegram_sent (kind, ref)
    select 'late', o.id::text from public.orders o
    where o.order_type = 'delivery' and o.pos_order_status in ('pending', 'ready') and o.created_at < now() - interval '40 minutes'
    on conflict do nothing
    returning ref
  loop
    perform public.telegram_post('late', r.ref::uuid);
  end loop;

  select count(*) into v_waiting from public.print_jobs
  where status in ('pending', 'printing') and created_at < now() - interval '2 minutes';
  if v_waiting > 0 then
    insert into public.telegram_sent (kind, ref) values ('printer', 'down') on conflict do nothing;
    if found then
      perform public.telegram_post('printer_down', null, jsonb_build_object('waiting', v_waiting));
    end if;
  else
    delete from public.telegram_sent where kind = 'printer' and ref = 'down';
    if found then
      perform public.telegram_post('printer_back', null);
    end if;
  end if;
end;
$$;

-- shortcut: sales count paid orders by paid_at and refunds by closed_at, simpler than the Dashboard; use its numbers if they differ.
create function public.telegram_day_report(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as (
    select (p_day::timestamp at time zone 'Asia/Bangkok') as s, ((p_day + 1)::timestamp at time zone 'Asia/Bangkok') as e
  ), paid as (
    select o.* from public.orders o, b where o.payment_status = 'paid' and o.paid_at >= b.s and o.paid_at < b.e
  ), refunded as (
    select o.* from public.orders o, b where o.payment_status = 'refunded' and o.closed_at >= b.s and o.closed_at < b.e
  )
  select jsonb_build_object(
    'day', p_day,
    'sales', (select coalesce(sum(total_amount), 0) from paid),
    'cash', (select coalesce(sum(total_amount), 0) from paid where payment_method = 'cash'),
    'qr', (select coalesce(sum(total_amount), 0) from paid where payment_method = 'qr'),
    'refunds', (select coalesce(sum(total_amount), 0) from refunded),
    'refund_count', (select count(*) from refunded),
    'deliveries', (select count(*) from public.orders o, b where o.order_type = 'delivery' and o.pos_order_status = 'completed'
      and o.closed_at >= b.s and o.closed_at < b.e),
    'expenses', (select coalesce(sum(amount), 0) from public.daily_expenses where date = p_day));
$$;

create function public.telegram_day_end() returns void
language sql security definer set search_path = '' as $$
  select public.telegram_post('day_report', null, public.telegram_day_report((now() at time zone 'Asia/Bangkok')::date));
$$;

revoke execute on function public.telegram_post(text, uuid, jsonb), public.orders_telegram(), public.payment_change_telegram(),
  public.telegram_watch(), public.telegram_day_report(date), public.telegram_day_end() from public, anon, authenticated;

select cron.schedule('telegram-watch', '* * * * *', $$select public.telegram_watch();$$);
-- 15:15 UTC = 22:15 Bangkok, after the shop closes.
select cron.schedule('telegram-day-end', '15 15 * * *', $$select public.telegram_day_end();$$);
