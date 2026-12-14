-- Phase 3 stage 3: orders are written only through the order functions (design 5.11). Runs only
-- once every device runs the stage 2 frontend: old pages write orders directly and need the JSON.

do $$
begin
  -- Released in one push with the shop closed: every order already here was moved by stage 2's backfill
  -- in this same push. A write in the last 15 minutes means a device is still open on an old page.
  if exists (select 1 from public.orders
             where order_items <> '[]'::jsonb and updated_at > now() - interval '15 minutes') then
    raise exception 'An old page wrote order JSON in the last 15 minutes. Close every device before the push.';
  end if;
end;
$$;

-- Direct writes, and what existed only for them.
drop policy "orders: pos insert" on public.orders;
drop policy "orders: pos update" on public.orders;
drop trigger orders_sync_legacy_lines on public.orders;
drop function public.orders_sync_legacy_lines();
drop function public.order_lines_from_legacy(uuid, boolean);
drop trigger orders_normalize_status on public.orders;
drop function public.orders_normalize_status();
drop trigger orders_protect_attribution on public.orders;
drop function public.orders_protect_attribution();

-- Legacy columns and the old sales table (the dashboard reads sales_by_item).
alter table public.orders
  drop column order_items,
  drop column item_notes,
  drop column item_extra_prices,
  drop column selected_extras,
  drop column session_token;
alter table public.menu_items
  drop column combo_members,
  drop column combo_slots,
  drop column combo_type,
  drop column combo_note_summary;
drop table public.monthly_sales;

-- Order changes go out on the private shop:orders broadcast only.
alter publication supabase_realtime drop table public.orders;

-- 9 old orders break the rules below, and any later update to them (such as the paid_at backfill
-- in 20261213100000) would then fail. Found in the 2026-12-13 rehearsal on production data. Totals stay:
-- 8 free orders (total 0) had a discount rounded above the subtotal, and one fee waived;
-- ORD-20260731-010 used a -19 discount as an extra delivery charge.
with fixed as (
  update public.orders set discount_amount = subtotal, delivery_fee = 0
  where total_amount = 0 and discount_amount > subtotal
  returning id
), surcharge as (
  update public.orders set discount_amount = 0, delivery_fee = total_amount - subtotal
  where discount_amount < 0
  returning id
)
select public.apply_discount_shares(id) from (select id from fixed union all select id from surcharge) x;

-- The money rules for every new or changed order. Not valid: old rows aren't rechecked.
alter table public.orders
  add constraint orders_total_formula check (total_amount = subtotal - discount_amount + delivery_fee) not valid,
  add constraint orders_discount_range check (discount_amount between 0 and subtotal) not valid;
