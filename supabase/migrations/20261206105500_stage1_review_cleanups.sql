-- Phase 3 stage 1: clean-ups from the 2026-12-06 database review (findings 5, 6, 7; design 5.9).

-- Finding 5: the bridges poll `status = 'pending'`; index only those rows. Index only, no column change.
create index print_jobs_pending_idx on public.print_jobs (created_at) where status = 'pending';
create index delivery_pager_jobs_pending_idx on public.delivery_pager_jobs (created_at) where status = 'pending';

-- Finding 6: an unused owner-rights view, unpinned search paths, trigger functions callable over the API.
drop view public.menu_items_with_extras;

-- Their bodies already qualify every table (public.…); only built-ins are unqualified.
alter function public.normalize_delivery_address(text) set search_path = '';
alter function public.trg_sanitize_customer_before_write() set search_path = '';
alter function public.search_customers(text, integer) set search_path = '';
alter function public.update_updated_at_column() set search_path = '';
alter function public.get_customer_dashboard_overview() set search_path = '';
-- set_order_number got search_path = '' in stage1_order_numbers.

revoke execute on function public.trg_recalc_customer_after_order() from public, anon, authenticated;
revoke execute on function public.trg_sync_order_customer() from public, anon, authenticated;
revoke execute on function public.trg_sanitize_customer_before_write() from public, anon, authenticated;

-- Finding 7: indexes.
create index daily_expenses_recorded_by_idx on public.daily_expenses (recorded_by);
create index delivery_pager_jobs_order_id_idx on public.delivery_pager_jobs (order_id);
drop index public.idx_employee_absences_employee_date; -- repeats the unique constraint's index
drop index public.idx_menu_items_quick_note_ids;
drop index public.idx_menu_items_aliases;
drop index public.idx_daily_expenses_paid_by;
drop index public.idx_customers_last_order_at;

-- Finding 7: money columns with a fixed scale (not print_jobs).
alter table public.menu_item_extras alter column additional_price type numeric(10,2);
alter table public.employees alter column daily_rate type numeric(10,2);
alter table public.employees alter column salary type numeric(10,2);

-- Finding 7: updated_at maintained. customers already sets it in trg_sanitize_customer_before_write.
create trigger employees_set_updated_at before update on public.employees
  for each row execute function public.update_updated_at_column();
create trigger monthly_overheads_set_updated_at before update on public.monthly_overheads
  for each row execute function public.update_updated_at_column();
create trigger quick_notes_set_updated_at before update on public.quick_notes
  for each row execute function public.update_updated_at_column();
