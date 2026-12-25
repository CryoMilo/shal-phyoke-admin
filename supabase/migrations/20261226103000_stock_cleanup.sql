-- Staff and admins both answer stock checks from the start (stock_board), so the staff-only list and the
-- "hand to admins after 2 min" setting go. bot_orders.count_with stays: nothing writes it any more.
drop function if exists public.stock_checks();
update public.app_settings set value = value - 'stock_handover' where key = 'pillow' and value ? 'stock_handover';
