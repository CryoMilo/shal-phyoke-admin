-- Phase 3 stage 1: database-review clean-ups.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

select has_index('public', 'print_jobs', 'print_jobs_pending_idx', 'pending print jobs indexed');
select has_index('public', 'delivery_pager_jobs', 'delivery_pager_jobs_pending_idx', 'pending pager jobs indexed');
select has_index('public', 'daily_expenses', 'daily_expenses_recorded_by_idx', 'recorded_by indexed');
select has_index('public', 'delivery_pager_jobs', 'delivery_pager_jobs_order_id_idx', 'pager order_id indexed');

select hasnt_index('public', t, i, 'dropped: ' || i) from (values
  ('employee_absences', 'idx_employee_absences_employee_date'),
  ('menu_items', 'idx_menu_items_quick_note_ids'),
  ('menu_items', 'idx_menu_items_aliases'),
  ('daily_expenses', 'idx_daily_expenses_paid_by'),
  ('customers', 'idx_customers_last_order_at')) v(t, i);

select hasnt_view('public', 'menu_items_with_extras', 'owner-rights view dropped');

select ok((select 'search_path=""' = any(proconfig) from pg_proc
           where oid = ('public.' || f)::regprocedure), 'search_path pinned: ' || f)
from unnest(array['normalize_delivery_address(text)', 'trg_sanitize_customer_before_write()',
  'search_customers(text,integer)', 'set_order_number()', 'update_updated_at_column()',
  'get_customer_dashboard_overview()']) f;

select ok(not has_function_privilege(r, ('public.' || f)::regprocedure, 'execute'), r || ' cannot execute ' || f)
from unnest(array['trg_recalc_customer_after_order()', 'trg_sync_order_customer()',
  'trg_sanitize_customer_before_write()']) f, unnest(array['authenticated']) r;

select col_type_is('public', 'menu_item_extras', 'additional_price', 'numeric(10,2)', 'extras price scale');
select col_type_is('public', 'employees', 'daily_rate', 'numeric(10,2)', 'daily_rate scale');
select col_type_is('public', 'employees', 'salary', 'numeric(10,2)', 'salary scale');

select has_trigger('public', 'employees', 'employees_set_updated_at', 'employees.updated_at maintained');
select has_trigger('public', 'monthly_overheads', 'monthly_overheads_set_updated_at', 'monthly_overheads.updated_at maintained');
select has_trigger('public', 'quick_notes', 'quick_notes_set_updated_at', 'quick_notes.updated_at maintained');

select * from finish();
rollback;
