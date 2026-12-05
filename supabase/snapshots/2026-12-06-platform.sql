-- Reference snapshot (NOT a migration): parts of production that `supabase db dump` does not include.
-- Captured read-only on 2026-12-06. Recreate via migrations when these are changed in Phase 1/2.

-- Storage buckets
--   menu_items     public=true  limit=20 MB  mime=any
--   user_profiles  public=true  limit=20 MB  mime=any
--   payment-slips  public=true  limit=5 MB   mime=image/jpeg,image/png,image/webp

-- Storage policies (storage.objects)
--   "allow-all 1xgod7k_0"  SELECT  public  USING (bucket_id = 'menu_items')
--   "allow-all 1xgod7k_1"  INSERT  public  WITH CHECK (bucket_id = 'menu_items')
--   "allow-all 1xgod7k_2"  DELETE  public  USING (bucket_id = 'menu_items')
--   "allow-all 1xgod7k_3"  UPDATE  public  USING (bucket_id = 'menu_items')
--   "Allow anonymous uploads to payment-slips"  INSERT  anon,authenticated  WITH CHECK (bucket_id = 'payment-slips')
--   "Allow anonymous update to payment-slips"   UPDATE  anon,authenticated  USING/CHECK (bucket_id = 'payment-slips')

-- pg_cron jobs
--   daily-order-maintenance      '0 17 * * *'  SELECT daily_order_maintenance();      -- FAILING: function does not exist
--   activate-menu-items-daily    '0 0 * * *'   update public.menu_items set is_active = true where is_active = false;
--   purge-expired-payment-slips  '0 * * * *'   SELECT delete_expired_payment_slips(); -- FAILING: direct delete on storage tables not allowed

-- Custom triggers on auth/storage schemas: none (only Supabase-managed storage triggers).
