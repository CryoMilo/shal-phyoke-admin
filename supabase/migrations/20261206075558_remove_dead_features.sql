-- Phase 2: remove bonus, procurement, inventory, daily cash, additional income and QR ordering.
-- Every table was exported to CSV on 2026-12-06 (exports/2026-12-06/, outside git).
-- No CASCADE on purpose: an unexpected dependency must fail this migration, not vanish with it.
-- Policies, triggers, indexes and realtime publication membership go with their tables.
-- Not here: the payment-slips bucket (storage rows can't be deleted by SQL; emptied and deleted
-- in the dashboard), orders.session_token / order_source and menu_items.requires_stock_check (kept).

drop table
  -- bonus
  public.employee_bonus_log,
  public.bonus_config,
  -- procurement
  public.procurement_order_items,
  public.procurement_orders,
  public.market_list,
  -- inventory (with vendors, shared with procurement)
  public.kitchen_prep_logs,
  public.recipe_components,
  public.recipes,
  public.inventory_stock_audits,
  public.item_unit_conversions,
  public.inventory_items,
  public.measurement_units,
  public.vendors,
  -- daily cash and additional income
  public.daily_cash,
  public.additional_income,
  -- QR ordering
  public.order_requests,
  public.table_sessions;

drop function public.calculate_monthly_employee_bonuses(date);
drop function public.explode_recipe_bom(uuid);
drop function public.check_recipe_cycle();
drop function public.update_market_list_counts();
drop function public.update_order_requests_updated_at();
drop function public.delete_expired_payment_slips(); -- its cron job was removed in Step 2
drop function public.generate_order_number(); -- dead: referred to a table that never existed

drop type public.income_category;
drop type public.ingredient_category;

delete from public.app_settings where key = 'bonus_tracker_reset';
