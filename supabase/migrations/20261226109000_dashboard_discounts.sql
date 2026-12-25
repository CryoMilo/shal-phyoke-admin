-- Discounts and used coupons on the Dashboard (Damian, 2026-12-25).
-- What a coupon really took off, kept when the order is placed: the stamp coupon's value can change in Settings,
-- and a coupon never takes off more than the food. No coupon had been used before this, so nothing to fill in.
alter table public.bot_orders add column coupon_value numeric(10,2);

create function public.keep_coupon_value() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.coupon_value := least(
    (select o.subtotal from public.orders o where o.id = new.order_id),
    coalesce(case when new.given_coupon is not null then (select c.amount from public.customer_coupons c where c.id = new.given_coupon)
                  else (select (s.value ->> 'coupon_value')::numeric from public.app_settings s where s.key = 'order_page') end, 0));
  return new;
end $$;
create trigger bot_orders_keep_coupon_value before update of order_id on public.bot_orders
  for each row when (old.order_id is null and new.order_id is not null and (new.coupon or new.given_coupon is not null))
  execute function public.keep_coupon_value();
revoke execute on function public.keep_coupon_value() from public, anon, authenticated;

-- One day, and its month up to that day. Paid orders by the day they were paid; a refunded order drops out.
-- An order's discount is what is left after its coupons. A combined order's coupon follows it to the order that was paid.
create function public.dashboard_discounts(p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start timestamptz := date_trunc('month', p_day::timestamp) at time zone 'Asia/Bangkok';
  v_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Bangkok';
  v_out jsonb;
begin
  perform public.require_admin();
  with recursive used as (
    select b.order_id, b.given_coupon is not null as gift, b.coupon_value as value
    from public.bot_orders b where b.coupon_value is not null
    union all
    select o.combined_into, u.gift, u.value from used u join public.orders o on o.id = u.order_id where o.combined_into is not null
  ), paid as (
    select o.id, o.discount_amount, o.paid_at >= p_day::timestamp at time zone 'Asia/Bangkok' as on_day
    from public.orders o
    where o.payment_status = 'paid' and o.paid_at >= v_start and o.paid_at < v_end and o.discount_amount > 0
  ), lines as (
    select p.on_day, p.discount_amount,
           count(u.value) filter (where not u.gift) as stamps, coalesce(sum(u.value) filter (where not u.gift), 0) as stamp_total,
           count(u.value) filter (where u.gift) as gifts, coalesce(sum(u.value) filter (where u.gift), 0) as gift_total
    from paid p left join used u on u.order_id = p.id
    group by p.id, p.on_day, p.discount_amount
  ), spans as (
    select s.span, l.*, greatest(l.discount_amount - l.stamp_total - l.gift_total, 0) as plain
    from (values ('day'), ('month')) s(span) left join lines l on s.span = 'month' or l.on_day
  )
  select jsonb_object_agg(x.span, to_jsonb(x) - 'span') into v_out
  from (select span,
               count(*) filter (where plain > 0) as discounts, trim_scale(coalesce(sum(plain), 0)) as discount_total,
               coalesce(sum(stamps), 0) as stamps, trim_scale(coalesce(sum(stamp_total), 0)) as stamp_total,
               coalesce(sum(gifts), 0) as gifts, trim_scale(coalesce(sum(gift_total), 0)) as gift_total
        from spans group by span) x;
  return v_out;
end $$;
revoke execute on function public.dashboard_discounts(date) from public, anon;
grant execute on function public.dashboard_discounts(date) to authenticated;
