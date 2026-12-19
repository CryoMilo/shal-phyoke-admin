-- The Dashboard's day read (docs/overhaul/2026-12-19-dashboard-design.md): one admin-only call for the
-- day, its comparisons, the last two weeks and the month. Day sales follow telegram_day_report.

-- Net sales between two instants: paid by paid_at, less refunds by closed_at.
create function public.dashboard_sales(p_from timestamptz, p_to timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(total_amount) from public.orders
                   where payment_status = 'paid' and paid_at >= p_from and paid_at < p_to), 0)
       - coalesce((select sum(total_amount) from public.orders
                   where payment_status = 'refunded' and closed_at >= p_from and closed_at < p_to), 0)
$$;
revoke execute on function public.dashboard_sales(timestamptz, timestamptz) from public, anon, authenticated;

-- Paid sales in one Bangkok hour of a day; hours before 9 count in 9 and after 20 in 20.
create function public.dashboard_hour(p_day date, p_hour int) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(total_amount), 0) from public.orders
  where payment_status in ('paid', 'refunded')
    and paid_at >= p_day::timestamp at time zone 'Asia/Bangkok' and paid_at < (p_day + 1)::timestamp at time zone 'Asia/Bangkok'
    and least(greatest(extract(hour from paid_at at time zone 'Asia/Bangkok')::int, 9), 20) = p_hour
$$;
revoke execute on function public.dashboard_hour(date, int) from public, anon, authenticated;

create function public.dashboard_day(p_day date, p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_open int[];
  v_start timestamptz := p_day::timestamp at time zone 'Asia/Bangkok';
  v_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Bangkok';
  v_cut timestamptz;
  v_is_today boolean := (p_now at time zone 'Asia/Bangkok')::date = p_day;
  v_report jsonb := public.telegram_day_report(p_day);
  v_month date := date_trunc('month', p_day)::date;
  v_prev date := (date_trunc('month', p_day) - interval '1 month')::date;
  v_usual date[];
  v_late int := public.telegram_minutes('lateMinutes', 40);
  v_month_end date := (date_trunc('month', p_day) + interval '1 month - 1 day')::date;
begin
  if not public.is_admin() then
    raise exception 'Only admins can read the Dashboard' using errcode = '42501';
  end if;

  select coalesce((select array(select jsonb_array_elements_text(value -> 'openingDays')::int)
                   from public.app_settings where key = 'sidebar_permissions' and value ? 'openingDays'),
                  array[1, 2, 3, 4, 5, 6])
    into v_open;
  v_cut := least(p_now, v_end);

  -- The last 4 open same weekdays before this day.
  select array(select d::date from generate_series(p_day - 7, p_day - 70, interval '-7 days') d
               where extract(dow from d)::int = any (v_open) order by d desc limit 4)
    into v_usual;

  return jsonb_build_object(
    'day', p_day,
    'is_today', v_is_today,
    'open', extract(dow from p_day)::int = any (v_open),
    'sales', (v_report ->> 'sales')::numeric - (v_report ->> 'refunds')::numeric,
    'cash', (v_report ->> 'cash')::numeric,
    'qr', (v_report ->> 'qr')::numeric,
    'orders', (select count(*) from public.orders where payment_status = 'paid' and paid_at >= v_start and paid_at < v_end),
    'deliveries', (v_report ->> 'deliveries')::int,
    'expenses', (v_report ->> 'expenses')::numeric,
    'by_now_last_week', public.dashboard_sales(v_start - interval '7 days', v_cut - interval '7 days'),
    -- shortcut: hours outside 9–20 fold into the ends, widen if opening hours change.
    'hours', (select jsonb_agg(jsonb_build_object(
                'h', h,
                'today', public.dashboard_hour(p_day, h),
                'last_week', public.dashboard_hour(p_day - 7, h),
                'usual', (select coalesce(round(avg(public.dashboard_hour(u, h))), 0) from unnest(v_usual) u))
              order by h) from generate_series(9, 20) h),
    'days', (select jsonb_agg(jsonb_build_object(
               'day', d::date,
               'sales', case when extract(dow from d)::int = any (v_open)
                        then public.dashboard_sales(d::timestamp at time zone 'Asia/Bangkok', (d + interval '1 day')::timestamp at time zone 'Asia/Bangkok')
                        end) order by d)
             from generate_series(p_day - 13, p_day, interval '1 day') d),
    'month', jsonb_build_object(
      'sales', public.dashboard_sales(v_month::timestamp at time zone 'Asia/Bangkok', v_end),
      'prev_sales', public.dashboard_sales(v_prev::timestamp at time zone 'Asia/Bangkok',
                      (least(v_prev + (p_day - v_month), (v_month - 1)) + 1)::timestamp at time zone 'Asia/Bangkok'),
      'expenses', (select coalesce(sum(amount), 0) from public.daily_expenses where date between v_month and p_day),
      'open_so_far', (select count(*) from generate_series(v_month, p_day, interval '1 day') d where extract(dow from d)::int = any (v_open)),
      'open_in_month', (select count(*) from generate_series(v_month, v_month_end, interval '1 day') d where extract(dow from d)::int = any (v_open)),
      'bolt_net', (select coalesce(sum(delivery_fee - coalesce(ride_cost, 0)), 0) from public.orders
                   where order_type = 'delivery' and pos_order_status = 'completed' and delivery_provider = 'bolt'
                     and closed_at >= v_month::timestamp at time zone 'Asia/Bangkok' and closed_at < v_end),
      'home_net', (select coalesce(sum(delivery_fee), 0) from public.orders
                   where order_type = 'delivery' and pos_order_status = 'completed' and delivery_provider = 'in_house'
                     and closed_at >= v_month::timestamp at time zone 'Asia/Bangkok' and closed_at < v_end)
                - (select coalesce(sum(t.trip_fee), 0) from public.delivery_trips t where t.id in (
                     select delivery_trip_id from public.orders
                     where order_type = 'delivery' and pos_order_status = 'completed' and delivery_provider = 'in_house'
                       and closed_at >= v_month::timestamp at time zone 'Asia/Bangkok' and closed_at < v_end))),
    'delivery', jsonb_build_object(
      'bolt_count', v_report -> 'bolt_count', 'bolt_fees', v_report -> 'bolt_fees', 'bolt_rides', v_report -> 'bolt_rides',
      'home_count', v_report -> 'home_count', 'home_trips', v_report -> 'home_trips',
      'home_fees', v_report -> 'home_fees', 'home_paid', v_report -> 'home_paid'),
    -- Same rule as telegram_watch's late alert, only for today.
    'late', case when v_is_today then coalesce((
              select jsonb_agg(jsonb_build_object('id', o.id, 'order_number', o.order_number, 'customer', o.customer_name,
                                                  'minutes', floor(extract(epoch from p_now - o.created_at) / 60)::int)
                               order by o.created_at)
              from public.orders o
              where o.order_type = 'delivery' and o.pos_order_status in ('pending', 'ready')
                and o.created_at < p_now - make_interval(mins => v_late)), '[]'::jsonb)
            else '[]'::jsonb end,
    'sold_out', coalesce((select jsonb_agg(coalesce(nullif(name_burmese, ''), name_english) order by name_burmese)
                          from public.menu_items where not is_active and archived_at is null), '[]'::jsonb));
end;
$$;

revoke execute on function public.dashboard_day(date, timestamptz) from public, anon;
grant execute on function public.dashboard_day(date, timestamptz) to authenticated;
