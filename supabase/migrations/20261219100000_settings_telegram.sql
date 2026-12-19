-- Settings page and Telegram batch (docs/overhaul/2026-12-19-settings-telegram-design.md).
-- Timings come from app_settings.telegram (edited in Settings › Bot alerts); wording and switches are read by the
-- telegram function. New: second late nudge, cash count gap, change bag low, Bolt/in-house money in the day report,
-- weekly summary, failed sends recorded, scheduled messages managed by admins.

-- ── Failed sends: the function records them; the day report counts them ──
create table public.telegram_failures (
  id bigint generated always as identity primary key,
  kind text not null,
  bot text not null,
  chat text not null,
  error text not null,
  created_at timestamptz not null default now()
);
create index telegram_failures_created_at_idx on public.telegram_failures (created_at);
alter table public.telegram_failures enable row level security;
revoke all on public.telegram_failures from anon, authenticated;
grant select on public.telegram_failures to authenticated;
create policy "telegram_failures: admin select" on public.telegram_failures for select to authenticated
  using ((select public.is_admin()));

-- ── Telegram settings are for admins only (staff still read the other settings, e.g. the Dispatch message) ──
drop policy "app_settings: shop select" on public.app_settings;
create policy "app_settings: shop select" on public.app_settings for select to authenticated
  using ((select public.is_shop()) and key <> 'telegram');

-- A timing from Settings › Bot alerts, in minutes; the default when unset or not a sensible number.
create function public.telegram_minutes(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case when jsonb_typeof(value -> p_key) = 'number' and (value ->> p_key)::numeric between 1 and 720
                 then round((value ->> p_key)::numeric)::int end
     from public.app_settings where key = 'telegram'),
    p_default);
$$;

-- ── Every minute: late (default 40 min) and a second nudge (60) per delivery, once each; printer down after 2 ──
create or replace function public.telegram_watch() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_waiting int;
  v_late int := public.telegram_minutes('lateMinutes', 40);
  v_nudge int := public.telegram_minutes('nudgeMinutes', 60);
  v_printer int := public.telegram_minutes('printerMinutes', 2);
begin
  for r in
    insert into public.telegram_sent (kind, ref)
    select k.kind, o.id::text from public.orders o
    cross join (values ('late', v_late), ('late_nudge', v_nudge)) as k (kind, minutes)
    where o.order_type = 'delivery' and o.pos_order_status in ('pending', 'ready')
      and o.created_at < now() - make_interval(mins => k.minutes)
    on conflict do nothing
    returning kind, ref
  loop
    perform public.telegram_post(r.kind, r.ref::uuid,
      jsonb_build_object('minutes', case r.kind when 'late' then v_late else v_nudge end));
  end loop;

  select count(*) into v_waiting from public.print_jobs
  where status in ('pending', 'printing') and created_at < now() - make_interval(mins => v_printer);
  if v_waiting > 0 then
    insert into public.telegram_sent (kind, ref) values ('printer', 'down') on conflict do nothing;
    if found then
      perform public.telegram_post('printer_down', null, jsonb_build_object('waiting', v_waiting, 'minutes', v_printer));
    end if;
  else
    delete from public.telegram_sent where kind = 'printer' and ref = 'down';
    if found then
      perform public.telegram_post('printer_back', null);
    end if;
  end if;
end;
$$;

-- ── Day report: adds Bolt and in-house delivery money, and how many alerts failed to send ──
-- Bolt: fees charged to customers against the rides paid. In-house: fees charged against the trip pay of those trips.
create or replace function public.telegram_day_report(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as (
    select (p_day::timestamp at time zone 'Asia/Bangkok') as s, ((p_day + 1)::timestamp at time zone 'Asia/Bangkok') as e
  ), paid as (
    select o.* from public.orders o, b where o.payment_status = 'paid' and o.paid_at >= b.s and o.paid_at < b.e
  ), refunded as (
    select o.* from public.orders o, b where o.payment_status = 'refunded' and o.closed_at >= b.s and o.closed_at < b.e
  ), delivered as (
    select o.* from public.orders o, b where o.order_type = 'delivery' and o.pos_order_status = 'completed'
      and o.closed_at >= b.s and o.closed_at < b.e
  )
  select jsonb_build_object(
    'day', p_day,
    'sales', (select coalesce(sum(total_amount), 0) from paid),
    'cash', (select coalesce(sum(total_amount), 0) from paid where payment_method = 'cash'),
    'qr', (select coalesce(sum(total_amount), 0) from paid where payment_method = 'qr'),
    'refunds', (select coalesce(sum(total_amount), 0) from refunded),
    'refund_count', (select count(*) from refunded),
    'deliveries', (select count(*) from delivered),
    'expenses', (select coalesce(sum(amount), 0) from public.daily_expenses where date = p_day),
    'bolt_count', (select count(*) from delivered where delivery_provider = 'bolt'),
    'bolt_fees', (select coalesce(sum(delivery_fee), 0) from delivered where delivery_provider = 'bolt'),
    'bolt_rides', (select coalesce(sum(ride_cost), 0) from delivered where delivery_provider = 'bolt'),
    'home_count', (select count(*) from delivered where delivery_provider = 'in_house'),
    'home_fees', (select coalesce(sum(delivery_fee), 0) from delivered where delivery_provider = 'in_house'),
    'home_trips', (select count(distinct delivery_trip_id) from delivered where delivery_provider = 'in_house'),
    'home_paid', (select coalesce(sum(t.trip_fee), 0) from public.delivery_trips t
                  where t.id in (select delivery_trip_id from delivered where delivery_provider = 'in_house')),
    'missed', (select count(*) from public.telegram_failures f, b where f.created_at >= b.s and f.created_at < b.e));
$$;

-- ── Weekly summary: the week ending p_end (a Sunday) against the week before ──
create function public.telegram_week_report(p_end date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as (
    select ((p_end - 6)::timestamp at time zone 'Asia/Bangkok') as s, ((p_end + 1)::timestamp at time zone 'Asia/Bangkok') as e,
           ((p_end - 13)::timestamp at time zone 'Asia/Bangkok') as ps
  ), paid as (
    select o.* from public.orders o, b where o.payment_status = 'paid' and o.paid_at >= b.s and o.paid_at < b.e
  ), delivered as (
    select o.* from public.orders o, b where o.order_type = 'delivery' and o.pos_order_status = 'completed'
      and o.closed_at >= b.s and o.closed_at < b.e
  ), busiest as (
    select (paid_at at time zone 'Asia/Bangkok')::date as day, sum(total_amount) as sales
    from paid group by 1 order by 2 desc, 1 limit 1
  )
  select jsonb_build_object(
    'from', p_end - 6,
    'to', p_end,
    'sales', (select coalesce(sum(total_amount), 0) from paid),
    'prev_sales', (select coalesce(sum(o.total_amount), 0) from public.orders o, b
                   where o.payment_status = 'paid' and o.paid_at >= b.ps and o.paid_at < b.s),
    'orders', (select count(*) from paid),
    'deliveries', (select count(*) from delivered),
    'refunds', (select coalesce(sum(o.total_amount), 0) from public.orders o, b
                where o.payment_status = 'refunded' and o.closed_at >= b.s and o.closed_at < b.e),
    'bolt_net', (select coalesce(sum(delivery_fee - coalesce(ride_cost, 0)), 0) from delivered where delivery_provider = 'bolt'),
    'home_net', (select coalesce(sum(delivery_fee), 0) from delivered where delivery_provider = 'in_house')
                - (select coalesce(sum(t.trip_fee), 0) from public.delivery_trips t
                   where t.id in (select delivery_trip_id from delivered where delivery_provider = 'in_house')),
    'busiest_day', (select day from busiest),
    'busiest_sales', (select sales from busiest),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty) order by qty desc, name), '[]')
            from (select l.name_burmese as name, sum(l.quantity) as qty from public.order_lines l
                  join paid p on p.id = l.order_id where l.kind = 'item'
                  group by 1 order by 2 desc, 1 limit 3) t));
$$;

create function public.telegram_week_end() returns void
language sql security definer set search_path = '' as $$
  select public.telegram_post('weekly', null, public.telegram_week_report((now() at time zone 'Asia/Bangkok')::date));
$$;

-- ── Cash counts: a close outside the Cash page's rules (drawer beyond the coin margin, bag off its amount),
-- and a change bag short of small notes (100/50/20 under the warning level). ──
create function public.cash_records_telegram() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_settings jsonb := public.cash_settings();
  v_start timestamptz;
  v_closes int;
  v_expected numeric;
  v_gap numeric;
  v_small numeric;
begin
  if new.kind = 'close' then
    select count(*), max(created_at) into v_closes, v_start from public.cash_records
    where day = new.day and kind = 'close' and id <> new.id and created_at <= new.created_at;
    v_start := coalesce(v_start, new.day::timestamp at time zone 'Asia/Bangkok');
    -- Same sum as the Cash page (src/utils/cashLogic.js): cash sales − refunds − drawer expenses this session.
    select coalesce((select sum(total_amount) from public.orders where payment_method = 'cash'
                       and payment_status in ('paid', 'refunded') and paid_at >= v_start and paid_at < new.created_at), 0)
         - coalesce((select sum(total_amount) from public.orders where payment_method = 'cash'
                       and payment_status = 'refunded' and closed_at >= v_start and closed_at < new.created_at), 0)
         - coalesce((select sum(amount) from public.daily_expenses where paid_by = 'cash_drawer'
                       and created_at >= v_start and created_at < new.created_at), 0)
      into v_expected;
    v_gap := new.income - v_expected;
    if (v_gap <> 0 and abs(v_gap) >= coalesce((v_settings ->> 'coinMargin')::numeric, 0))
       or (new.bag_target is not null and new.change_bag <> new.bag_target) then
      perform public.telegram_post('cash_gap', null, jsonb_build_object(
        'session', case when v_closes = 0 then 'Morning' else 'Evening' end,
        'drawer_counted', new.income, 'drawer_expected', v_expected,
        'bag_counted', new.change_bag, 'bag_target', coalesce(new.bag_target, new.change_bag),
        'by', new.created_by_name));
    end if;
  end if;

  if new.bag_notes is not null then
    v_small := coalesce((new.bag_notes ->> '100')::numeric, 0) * 100 + coalesce((new.bag_notes ->> '50')::numeric, 0) * 50
             + coalesce((new.bag_notes ->> '20')::numeric, 0) * 20;
    if v_small < coalesce((v_settings ->> 'smallNotesLevel')::numeric, 0) then
      perform public.telegram_post('bag_low', null, jsonb_build_object(
        'small_notes', v_small, 'level', (v_settings ->> 'smallNotesLevel')::numeric, 'by', new.created_by_name));
    end if;
  end if;
  return null;
end;
$$;
create trigger cash_records_telegram after insert on public.cash_records
  for each row execute function public.cash_records_telegram();

-- ── Scheduled messages: admins list, add, change and cancel them in Settings; a sent one stays as it was ──
grant select, insert, update, delete on public.telegram_scheduled to authenticated;
create policy "telegram_scheduled: admin select" on public.telegram_scheduled for select to authenticated
  using ((select public.is_admin()));
create policy "telegram_scheduled: admin insert" on public.telegram_scheduled for insert to authenticated
  with check ((select public.is_admin()) and sent_at is null);
create policy "telegram_scheduled: admin update" on public.telegram_scheduled for update to authenticated
  using ((select public.is_admin()) and sent_at is null) with check ((select public.is_admin()) and sent_at is null);
create policy "telegram_scheduled: admin delete" on public.telegram_scheduled for delete to authenticated
  using ((select public.is_admin()) and sent_at is null);

-- ── Send test to Admins, from Settings: a template draft ({key, text}) or a scheduled message ({bot, text}) ──
create function public.telegram_send_test(p_extra jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_extra) <> 'object' or nullif(trim(p_extra ->> 'text'), '') is null or length(p_extra ->> 'text') > 4000 then
    raise exception 'write the message first' using errcode = 'P0001';
  end if;
  perform public.telegram_post('test', null, jsonb_build_object('key', p_extra ->> 'key', 'bot', p_extra ->> 'bot', 'text', p_extra ->> 'text'));
end;
$$;

revoke execute on function public.telegram_minutes(text, int), public.telegram_week_report(date), public.telegram_week_end(),
  public.cash_records_telegram() from public, anon, authenticated;
revoke execute on function public.telegram_send_test(jsonb) from public, anon;
grant execute on function public.telegram_send_test(jsonb) to authenticated;

-- 15:30 UTC Sunday = 22:30 Sunday Bangkok, after the day report.
select cron.schedule('telegram-week-end', '30 15 * * 0', $$select public.telegram_week_end();$$);
