-- Step 2, migration 2: one role-based policy set for every table, built on four helpers.
-- Replaces ~85 overlapping policies (many were `authenticated USING (true)`, which let any signed-in
-- user do anything). Roles still come from user_metadata here; migration 3 switches jwt_role() to
-- app_metadata in one place.
-- print_jobs columns/status are untouched; bridges use the service-role key (bypasses RLS).

-- ── Helpers ────────────────────────────────────────────────────────────
create or replace function public.jwt_role() returns text
language sql stable security invoker set search_path = '' as $$
  select coalesce(auth.jwt() -> 'user_metadata' ->> 'role', '')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.jwt_role() = 'admin'
$$;

create or replace function public.is_staff() returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.jwt_role() in ('staff', 'admin')
$$;

-- Any shop account: admin, staff or a device.
create or replace function public.is_shop() returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.jwt_role() in ('staff', 'admin', 'device')
$$;

-- Staff and admins can use every module; a device only the modules in app_metadata.allowed_modules.
create or replace function public.can_use(module text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.is_staff()
      or (public.jwt_role() = 'device'
          and coalesce(auth.jwt() -> 'app_metadata' -> 'allowed_modules', '[]'::jsonb) ? module)
$$;

revoke execute on function public.jwt_role(), public.is_shop(), public.can_use(text) from public, anon;
grant execute on function public.jwt_role(), public.is_admin(), public.is_staff(), public.is_shop(), public.can_use(text)
  to authenticated;
-- Policies are now `to authenticated` only, so anon no longer needs these.
revoke execute on function public.is_admin(), public.is_staff() from anon;

-- ── Drop every existing policy in public ───────────────────────────────
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.delivery_trips enable row level security;
alter table public.delivery_pager_jobs enable row level security;

-- ── POS: orders, customers, sales, trips, pager, print ─────────────────
create policy "orders: pos select" on public.orders for select to authenticated using ((select public.can_use('pos')));
create policy "orders: pos insert" on public.orders for insert to authenticated with check ((select public.can_use('pos')));
create policy "orders: pos update" on public.orders for update to authenticated using ((select public.can_use('pos'))) with check ((select public.can_use('pos')));
create policy "orders: admin delete" on public.orders for delete to authenticated using ((select public.is_admin()));

create policy "customers: pos select" on public.customers for select to authenticated using ((select public.can_use('pos')));
create policy "customers: pos insert" on public.customers for insert to authenticated with check ((select public.can_use('pos')));
create policy "customers: pos update" on public.customers for update to authenticated using ((select public.can_use('pos'))) with check ((select public.can_use('pos')));
create policy "customers: admin delete" on public.customers for delete to authenticated using ((select public.is_admin()));

create policy "monthly_sales: pos select" on public.monthly_sales for select to authenticated using ((select public.can_use('pos')));
create policy "monthly_sales: pos insert" on public.monthly_sales for insert to authenticated with check ((select public.can_use('pos')));
create policy "monthly_sales: pos update" on public.monthly_sales for update to authenticated using ((select public.can_use('pos'))) with check ((select public.can_use('pos')));
create policy "monthly_sales: admin delete" on public.monthly_sales for delete to authenticated using ((select public.is_admin()));

create policy "delivery_trips: pos all" on public.delivery_trips for all to authenticated using ((select public.can_use('pos'))) with check ((select public.can_use('pos')));

create policy "delivery_pager_jobs: pos select" on public.delivery_pager_jobs for select to authenticated using ((select public.can_use('pos')));
create policy "delivery_pager_jobs: pos insert" on public.delivery_pager_jobs for insert to authenticated with check ((select public.can_use('pos')));

-- Insert only: the app never reads print_jobs back; the bridges (service role) read and update them.
create policy "print_jobs: pos insert" on public.print_jobs for insert to authenticated with check ((select public.can_use('pos')));

-- Trip assignment on the POS lists employees.
create policy "employees: pos select" on public.employees for select to authenticated using ((select public.can_use('pos')));
create policy "employees: admin all" on public.employees for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Menu ───────────────────────────────────────────────────────────────
create policy "menu_items: shop select" on public.menu_items for select to authenticated using ((select public.is_shop()));
create policy "menu_items: menu write" on public.menu_items for all to authenticated using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));
create policy "menu_item_extras: shop select" on public.menu_item_extras for select to authenticated using ((select public.is_shop()));
create policy "menu_item_extras: menu write" on public.menu_item_extras for all to authenticated using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));
create policy "quick_notes: shop select" on public.quick_notes for select to authenticated using ((select public.is_shop()));
create policy "quick_notes: menu write" on public.quick_notes for all to authenticated using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));

-- ── Settings ───────────────────────────────────────────────────────────
create policy "app_settings: shop select" on public.app_settings for select to authenticated using ((select public.is_shop()));
create policy "app_settings: admin all" on public.app_settings for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Staff pages ────────────────────────────────────────────────────────
create policy "daily_expenses: staff all" on public.daily_expenses for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "employee_absences: staff select" on public.employee_absences for select to authenticated using ((select public.is_staff()));
create policy "employee_absences: staff insert" on public.employee_absences for insert to authenticated with check ((select public.is_staff()));
create policy "employee_absences: admin all" on public.employee_absences for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Admin only ─────────────────────────────────────────────────────────
create policy "monthly_overheads: admin all" on public.monthly_overheads for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "additional_income: admin all" on public.additional_income for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "bonus_config: staff select" on public.bonus_config for select to authenticated using ((select public.is_staff()));
create policy "bonus_config: admin all" on public.bonus_config for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "employee_bonus_log: staff select" on public.employee_bonus_log for select to authenticated using ((select public.is_staff()));
create policy "employee_bonus_log: admin all" on public.employee_bonus_log for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Features being removed (Phase 2): staff and admin only, nothing for devices or anon ──
do $$
declare t text;
begin
  foreach t in array array['daily_cash', 'inventory_items', 'inventory_stock_audits', 'item_unit_conversions',
    'kitchen_prep_logs', 'market_list', 'measurement_units', 'procurement_orders', 'procurement_order_items',
    'recipes', 'recipe_components', 'vendors', 'order_requests', 'table_sessions'] loop
    execute format('create policy %I on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))',
      t || ': staff all (removal pending)', t);
  end loop;
end $$;

-- ── Storage ────────────────────────────────────────────────────────────
drop policy if exists "allow-all 1xgod7k_0" on storage.objects;
drop policy if exists "allow-all 1xgod7k_1" on storage.objects;
drop policy if exists "allow-all 1xgod7k_2" on storage.objects;
drop policy if exists "allow-all 1xgod7k_3" on storage.objects;
drop policy if exists "Allow anonymous uploads to payment-slips" on storage.objects;
drop policy if exists "Allow anonymous update to payment-slips" on storage.objects;
update storage.buckets set public = false where id = 'payment-slips';

-- menu_items stays a public bucket (image URLs keep working); only menu managers can change files.
create policy "menu images: shop select" on storage.objects for select to authenticated
  using (bucket_id = 'menu_items' and (select public.is_shop()));
create policy "menu images: menu insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu_items' and (select public.can_use('menu')));
create policy "menu images: menu update" on storage.objects for update to authenticated
  using (bucket_id = 'menu_items' and (select public.can_use('menu')));
create policy "menu images: menu delete" on storage.objects for delete to authenticated
  using (bucket_id = 'menu_items' and (select public.can_use('menu')));

-- ── Cron ───────────────────────────────────────────────────────────────
-- Both fail every run today (missing function; direct storage delete not allowed).
select cron.unschedule(jobname) from cron.job
 where jobname in ('daily-order-maintenance', 'purge-expired-payment-slips');
-- Damian's item 7: keep print_jobs small. 20:00 UTC = 03:00 Bangkok, shop closed. 7-day retention is my call.
select cron.schedule('purge-old-print-jobs', '0 20 * * *',
  $$delete from public.print_jobs where status in ('done', 'failed') and created_at < now() - interval '7 days'$$);
