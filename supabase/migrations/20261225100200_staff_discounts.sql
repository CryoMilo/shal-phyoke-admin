-- Staff give discounts again, no cap (Damian, 2026-12-23). create_order / update_order_lines still keep a
-- discount between 0 and the subtotal.
drop trigger if exists orders_discount_admin_only on public.orders;
drop function if exists public.orders_discount_admin_only();
