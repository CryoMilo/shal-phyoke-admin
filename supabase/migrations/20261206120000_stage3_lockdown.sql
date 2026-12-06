-- Phase 3 stage 3: orders are written only through the order functions (design 5.11). Runs only
-- once every device runs the stage 2 frontend: old pages write orders directly and need the JSON.

do $$
begin
  if exists (select 1 from public.orders
             where order_items <> '[]'::jsonb and updated_at > now() - interval '24 hours') then
    raise exception 'An old page wrote order JSON in the last 24 hours. Reload every device onto the stage 2 frontend first.';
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

-- The money rules for every new or changed order. Not valid: 6 old orders already break them
-- (phase3-runbook.md, history backfill).
alter table public.orders
  add constraint orders_total_formula check (total_amount = subtotal - discount_amount + delivery_fee) not valid,
  add constraint orders_discount_range check (discount_amount between 0 and subtotal) not valid;
