-- Step 2, migration 1: close anonymous (publishable-key) access.
-- Before this, anyone holding the public key could read/write customers, read/update print_jobs,
-- read QR orders and requests, and call SECURITY DEFINER functions (bonus calc, customer search, dashboard).
-- print-bridge and delivery-pager-bridge use the service-role key, which bypasses RLS: unaffected.
-- Rollback (all of Step 2): docs/overhaul/step2-rollback.sql, see docs/overhaul/step2-runbook.md.

-- 1. Policies that let anon (or "public", which includes anon) in.
drop policy if exists "Allow anon read/write to customers" on public.customers;
drop policy if exists "Allow select" on public.print_jobs;
drop policy if exists "Allow update" on public.print_jobs;
drop policy if exists "qr_insert_orders" on public.orders;
drop policy if exists "qr_select_orders" on public.orders;
drop policy if exists "qr_no_update_orders" on public.orders;
drop policy if exists "qr_no_delete_orders" on public.orders;
drop policy if exists "Public users can insert order requests" on public.order_requests;
drop policy if exists "Public users can view own order requests" on public.order_requests;
drop policy if exists "Public users can update own payment details" on public.order_requests;
drop policy if exists "qr_insert_sessions" on public.table_sessions;
drop policy if exists "qr_select_sessions" on public.table_sessions;
drop policy if exists "Allow public to view menu_items" on public.menu_items;
drop policy if exists "public_read_menu" on public.menu_items;
drop policy if exists "public_read_menu_extras" on public.menu_item_extras;

-- 2. Function access. Revoke from anon and PUBLIC everywhere, now and for future functions.
revoke execute on all functions in schema public from anon, public;
alter default privileges in schema public revoke execute on functions from anon, public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, public;
-- Policies still evaluated for anon call these; they only return false for anon.
grant execute on function public.is_admin(), public.is_staff() to anon, authenticated;

-- Called only by triggers or cron (which run as the owner), never by the app.
revoke execute on function public.recalculate_customer_metrics(uuid) from authenticated;
revoke execute on function public.delete_expired_payment_slips() from authenticated;

-- 3. App RPCs run as the caller, so RLS decides what they see.
alter function public.search_customers(text, integer) security invoker;
alter function public.get_customer_dashboard_overview() security invoker;
alter function public.calculate_monthly_employee_bonuses(date) security invoker;

-- 4. Pin search_path on the SECURITY DEFINER functions that remain.
alter function public.explode_recipe_bom(uuid) set search_path = public, extensions, pg_temp;
alter function public.orders_broadcast_changes() set search_path = public, extensions, pg_temp;
alter function public.recalculate_customer_metrics(uuid) set search_path = public, extensions, pg_temp;
alter function public.trg_recalc_customer_after_order() set search_path = public, extensions, pg_temp;
alter function public.trg_sync_order_customer() set search_path = public, extensions, pg_temp;
alter function public.delete_expired_payment_slips() set search_path = public, extensions, pg_temp;
