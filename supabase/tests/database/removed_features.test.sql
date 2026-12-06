-- Phase 2: the removed features leave nothing behind.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

select hasnt_table('public', t, 'dropped: ' || t) from unnest(array[
  'employee_bonus_log', 'bonus_config', 'procurement_order_items', 'procurement_orders', 'market_list',
  'kitchen_prep_logs', 'recipe_components', 'recipes', 'inventory_stock_audits', 'item_unit_conversions',
  'inventory_items', 'measurement_units', 'vendors', 'daily_cash', 'additional_income',
  'order_requests', 'table_sessions']) t;
select hasnt_function('public', 'calculate_monthly_employee_bonuses', 'dropped: bonus calc');
select hasnt_type('public', 'income_category', 'dropped: income_category');
select has_table('public', 'employee_absences', 'kept: employee_absences');

select * from finish();
rollback;
