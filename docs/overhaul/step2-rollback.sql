-- Step 2 rollback: puts production back to the pre-Step-2 security state (the 20261205000000 baseline).
-- GENERATED from supabase/migrations/20261205000000_remote_baseline.sql; tested locally (see step2-runbook.md).
-- Run in the SQL editor as postgres, in one go. Then redeploy the previous Netlify build.
-- It does NOT undo: the role copied into app_metadata (harmless), and "sign-ups off" (an Auth setting).
-- print_jobs rows are never touched.
begin;

-- 1. PIN accounts: remove their auth users (the shop_accounts rows cascade), then the table and functions.
delete from auth.users where email like '%@pin.shalphyoke.invalid';
drop table if exists public.shop_accounts;
drop function if exists public.shop_account_attempt(uuid), public.shop_account_lock(uuid), public.revoke_user_sessions(uuid);

-- 2. Drop every Step 2 policy (public tables and the menu image policies).
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
  for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'menu images:%' loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

-- 3. Functions back to their baseline definitions (security definer, search_path), then drop the new helpers.

CREATE OR REPLACE FUNCTION "public"."calculate_monthly_employee_bonuses"("p_bonus_month" "date") RETURNS TABLE("out_employee_id" "uuid", "out_final_bonus" numeric)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_month_start DATE;
    v_month_end DATE;
    v_today_bangkok DATE;
    v_eval_end DATE;
    
    v_opening_days INT[];
    v_total_open_days_in_month INT;
    v_elapsed_open_days INT;
    
    v_total_monthly_overheads NUMERIC := 0.0;
    v_daily_overhead NUMERIC := 0.0;
    v_cumulative_overhead NUMERIC := 0.0;
    
    v_total_income NUMERIC := 0.0;
    v_total_daily_expenses NUMERIC := 0.0;
    v_net_profit NUMERIC := 0.0;
    
    v_pool_pct NUMERIC := 10.0;
    v_allowed_abs NUMERIC := 1.0;
    v_penalty_tiers JSONB := '{"2": 50, "3": 75, "4": 100}'::jsonb;
    v_total_bonus_pool NUMERIC := 0.0;
    
    v_active_count INT := 0;
    v_equal_share NUMERIC := 0.0;
    v_base_share NUMERIC := 0.0;
    
    v_emp RECORD;
    v_emp_absence_pts NUMERIC;
    v_emp_penalty_pct NUMERIC;
    v_emp_forfeited NUMERIC;
    v_emp_retained NUMERIC;
    
    v_tier_threshold NUMERIC;
    v_tier_penalty NUMERIC;
    
    v_total_forfeited NUMERIC := 0.0;
    v_clean_count INT := 0;
    v_redistribution_share NUMERIC := 0.0;
    
    v_rec RECORD;
BEGIN
    -- 1. Date boundaries (aligned to Asia/Bangkok time)
    v_month_start := DATE_TRUNC('month', p_bonus_month)::date;
    v_month_end := (DATE_TRUNC('month', p_bonus_month) + INTERVAL '1 month - 1 day')::date;
    v_today_bangkok := (NOW() AT TIME ZONE 'Asia/Bangkok')::date;

    -- If target month is current month, evaluate up to today; otherwise, whole month
    IF DATE_TRUNC('month', v_today_bangkok) = v_month_start THEN
        v_eval_end := v_today_bangkok;

        -- If today has no completed orders or daily expenses recorded yet,
        -- evaluate up to yesterday to prevent premature daily overhead deduction resetting the pool
        IF NOT EXISTS (
            SELECT 1 FROM orders 
            WHERE pos_order_status = 'completed' 
              AND payment_status = 'paid' 
              AND (created_at AT TIME ZONE 'Asia/Bangkok')::date = v_today_bangkok
        ) AND NOT EXISTS (
            SELECT 1 FROM daily_expenses 
            WHERE date::date = v_today_bangkok
        ) AND v_today_bangkok > v_month_start THEN
            v_eval_end := v_today_bangkok - 1;
        END IF;
    ELSE
        v_eval_end := v_month_end;
    END IF;

    -- 2. Retrieve store opening days from app_settings (default: Mon-Sat [1,2,3,4,5,6], Sunday closed)
    v_opening_days := ARRAY[1, 2, 3, 4, 5, 6];
    BEGIN
        SELECT ARRAY(
            SELECT jsonb_array_elements_text(value->'openingDays')::int
        )
        INTO v_opening_days
        FROM app_settings
        WHERE key = 'sidebar_permissions' AND value ? 'openingDays';
    EXCEPTION
        WHEN OTHERS THEN
            v_opening_days := ARRAY[1, 2, 3, 4, 5, 6];
    END;

    IF v_opening_days IS NULL OR array_length(v_opening_days, 1) IS NULL THEN
        v_opening_days := ARRAY[1, 2, 3, 4, 5, 6];
    END IF;

    -- 3. Calculate total operating days in this month
    SELECT COUNT(*)::int
    INTO v_total_open_days_in_month
    FROM generate_series(v_month_start, v_month_end, '1 day'::interval) AS d
    WHERE EXTRACT(DOW FROM d)::int = ANY(v_opening_days);

    IF v_total_open_days_in_month = 0 THEN
        v_total_open_days_in_month := 26;
    END IF;

    -- 4. Calculate elapsed operating days up to evaluation date
    SELECT COUNT(*)::int
    INTO v_elapsed_open_days
    FROM generate_series(v_month_start, v_eval_end, '1 day'::interval) AS d
    WHERE EXTRACT(DOW FROM d)::int = ANY(v_opening_days);

    -- 5. Calculate monthly overhead amortization
    SELECT COALESCE(SUM(amount), 0)
    INTO v_total_monthly_overheads
    FROM monthly_overheads
    WHERE DATE_TRUNC('month', month::date) = v_month_start;

    v_daily_overhead := v_total_monthly_overheads / v_total_open_days_in_month;
    v_cumulative_overhead := v_daily_overhead * v_elapsed_open_days;

    -- 6. Calculate total income from completed & paid orders
    SELECT COALESCE(SUM(total_amount - COALESCE(delivery_fee, 0)), 0)
    INTO v_total_income
    FROM orders
    WHERE pos_order_status = 'completed'
      AND payment_status = 'paid'
      AND (created_at AT TIME ZONE 'Asia/Bangkok')::date >= v_month_start
      AND (created_at AT TIME ZONE 'Asia/Bangkok')::date <= v_eval_end;

    -- 7. Calculate total daily expenses
    SELECT COALESCE(SUM(amount), 0)
    INTO v_total_daily_expenses
    FROM daily_expenses
    WHERE date::date >= v_month_start
      AND date::date <= v_eval_end;

    -- 8. Compute True Net Profit (Income - Daily Expenses - Cumulative Prorated Overhead)
    v_net_profit := v_total_income - v_total_daily_expenses - v_cumulative_overhead;

    -- 9. Bonus configuration (pull latest active rule or default to 10%)
    BEGIN
        SELECT 
            COALESCE(pool_percentage, 10.0),
            COALESCE(allowed_absences, 1.0),
            COALESCE(penalty_tiers, '{"2": 50, "3": 75, "4": 100}'::jsonb)
        INTO 
            v_pool_pct,
            v_allowed_abs,
            v_penalty_tiers
        FROM bonus_config
        WHERE effective_from <= v_eval_end
          AND (effective_to IS NULL OR effective_to >= v_eval_end)
        ORDER BY effective_from DESC
        LIMIT 1;
    EXCEPTION
        WHEN OTHERS THEN
            v_pool_pct := 10.0;
            v_allowed_abs := 1.0;
            v_penalty_tiers := '{"2": 50, "3": 75, "4": 100}'::jsonb;
    END;

    IF v_pool_pct IS NULL THEN
        v_pool_pct := 10.0;
        v_allowed_abs := 1.0;
        v_penalty_tiers := '{"2": 50, "3": 75, "4": 100}'::jsonb;
    END IF;

    -- 10. Determine Total Bonus Pool
    IF v_net_profit > 0 THEN
        v_total_bonus_pool := ROUND((v_net_profit * (v_pool_pct / 100.0)), 2);
    ELSE
        v_total_bonus_pool := 0.00;
    END IF;

    -- 11. Active Employees count
    SELECT COUNT(*)::int INTO v_active_count FROM employees WHERE is_active = TRUE;

    IF v_active_count > 0 THEN
        v_equal_share := ROUND((100.0 / v_active_count), 2);
    ELSE
        v_equal_share := 0.00;
    END IF;

    -- Create temporary table for individual bonus math
    CREATE TEMP TABLE temp_bonus_calc (
        emp_id UUID,
        share_pct NUMERIC,
        absence_pts NUMERIC,
        penalty_pct NUMERIC,
        base_amt NUMERIC,
        forfeited_amt NUMERIC,
        retained_amt NUMERIC,
        final_amt NUMERIC
    ) ON COMMIT DROP;

    IF v_active_count > 0 AND v_total_bonus_pool > 0 THEN
        v_base_share := ROUND((v_total_bonus_pool / v_active_count), 2);

        -- Calculate penalties per active employee
        FOR v_emp IN SELECT id FROM employees WHERE is_active = TRUE ORDER BY name LOOP
            -- Absences on open operating days
            SELECT COALESCE(SUM(points), 0)
            INTO v_emp_absence_pts
            FROM employee_absences
            WHERE employee_id = v_emp.id
              AND absence_date::date >= v_month_start
              AND absence_date::date <= v_eval_end
              AND EXTRACT(DOW FROM absence_date::date)::int = ANY(v_opening_days);

            -- Determine penalty percentage from tiers
            v_emp_penalty_pct := 0.0;
            IF v_emp_absence_pts > v_allowed_abs THEN
                FOR v_tier_threshold, v_tier_penalty IN
                    SELECT key::numeric, value::numeric
                    FROM jsonb_each_text(v_penalty_tiers)
                    ORDER BY key::numeric ASC
                LOOP
                    IF v_emp_absence_pts >= v_tier_threshold THEN
                        v_emp_penalty_pct := v_tier_penalty;
                    END IF;
                END LOOP;
            END IF;

            v_emp_forfeited := ROUND((v_base_share * (v_emp_penalty_pct / 100.0)), 2);
            v_emp_retained := v_base_share - v_emp_forfeited;

            INSERT INTO temp_bonus_calc VALUES (
                v_emp.id,
                v_equal_share,
                v_emp_absence_pts,
                v_emp_penalty_pct,
                v_base_share,
                v_emp_forfeited,
                v_emp_retained,
                v_emp_retained
            );
        END LOOP;

        -- Redistribute forfeited penalties to staff with 0% penalty (clean attendance)
        SELECT COALESCE(SUM(forfeited_amt), 0) INTO v_total_forfeited FROM temp_bonus_calc;
        SELECT COUNT(*)::int INTO v_clean_count FROM temp_bonus_calc WHERE penalty_pct = 0;

        IF v_clean_count > 0 AND v_total_forfeited > 0 THEN
            v_redistribution_share := ROUND((v_total_forfeited / v_clean_count), 2);
            UPDATE temp_bonus_calc
            SET final_amt = retained_amt + v_redistribution_share
            WHERE penalty_pct = 0;
        END IF;

    ELSE
        -- 0 pool or no employees
        FOR v_emp IN SELECT id FROM employees WHERE is_active = TRUE ORDER BY name LOOP
            INSERT INTO temp_bonus_calc VALUES (
                v_emp.id,
                v_equal_share,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0,
                0.0
            );
        END LOOP;
    END IF;

    -- 12. Save persistent records into employee_bonus_log
    DELETE FROM employee_bonus_log WHERE bonus_month = v_month_start;

    FOR v_rec IN SELECT * FROM temp_bonus_calc ORDER BY emp_id LOOP
        INSERT INTO employee_bonus_log (
            bonus_month,
            employee_id,
            total_bonus_pool,
            employee_share_percentage,
            base_bonus_amount,
            absence_points,
            penalty_percentage,
            final_bonus_amount,
            config_snapshot
        ) VALUES (
            v_month_start,
            v_rec.emp_id,
            v_total_bonus_pool,
            v_rec.share_pct,
            v_rec.base_amt,
            v_rec.absence_pts,
            v_rec.penalty_pct,
            v_rec.final_amt,
            jsonb_build_object(
                'pool_percentage', v_pool_pct,
                'allowed_absences', v_allowed_abs,
                'penalty_tiers', v_penalty_tiers,
                'month_to_date_profit', v_net_profit,
                'cumulative_overhead', v_cumulative_overhead,
                'total_income', v_total_income,
                'total_daily_expenses', v_total_daily_expenses,
                'elapsed_open_days', v_elapsed_open_days,
                'daily_overhead', v_daily_overhead
            )
        );

        out_employee_id := v_rec.emp_id;
        out_final_bonus := v_rec.final_amt;
        RETURN NEXT;
    END LOOP;

    DROP TABLE IF EXISTS temp_bonus_calc;
    RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."delete_expired_payment_slips"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- Delete all records in 'payment-slips' bucket older than 24 hours
  DELETE FROM storage.objects
  WHERE bucket_id = 'payment-slips'
    AND created_at < (NOW() - INTERVAL '24 hours');
END;
$$;

CREATE OR REPLACE FUNCTION "public"."explode_recipe_bom"("target_recipe_id" "uuid") RETURNS TABLE("inventory_item_id" "uuid", "name_burmese" "text", "name_english" "text", "vendor_id" "uuid", "purchase_unit" "text", "total_purchase_units_required" numeric, "unit_cost" numeric, "total_cost" numeric)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE bom_tree AS (
    SELECT
      rc.parent_recipe_id,
      rc.component_type,
      rc.inventory_item_id,
      rc.sub_recipe_id,
      rc.quantity,
      rc.unit,
      rc.waste_percentage,
      1.0::numeric AS batch_scaling_factor,
      1 AS depth
    FROM public.recipe_components rc
    WHERE rc.parent_recipe_id = target_recipe_id

    UNION ALL

    SELECT
      child.parent_recipe_id,
      child.component_type,
      child.inventory_item_id,
      child.sub_recipe_id,
      child.quantity,
      child.unit,
      child.waste_percentage,
      (parent_tree.batch_scaling_factor * (parent_tree.quantity / NULLIF(sub_r.yield_quantity, 0)) * (1.0 + (parent_tree.waste_percentage / 100.0)))::numeric AS batch_scaling_factor,
      parent_tree.depth + 1
    FROM public.recipe_components child
    JOIN bom_tree parent_tree ON parent_tree.sub_recipe_id = child.parent_recipe_id
    JOIN public.recipes sub_r ON sub_r.id = parent_tree.sub_recipe_id
    WHERE parent_tree.component_type = 'sub_recipe' AND parent_tree.depth < 10
  ),
  resolved_raw_items AS (
    SELECT
      inv.id AS inv_id,
      inv.name_burmese AS inv_name_mm,
      inv.name_english AS inv_name_en,
      inv.default_vendor_id,
      inv.unit AS inv_purchase_unit,
      inv.cost_per_unit,
      (
        bt.quantity * bt.batch_scaling_factor * (1.0 + (bt.waste_percentage / 100.0)) *
        CASE
          WHEN bt.unit = inv.unit THEN 1.0
          WHEN iuc.multiplier_to_base IS NOT NULL THEN (iuc.multiplier_to_base / NULLIF(inv.base_quantity_per_unit, 0))
          WHEN mu.default_base_multiplier IS NOT NULL THEN (mu.default_base_multiplier / NULLIF(inv.base_quantity_per_unit, 0))
          ELSE (1.0 / NULLIF(inv.base_quantity_per_unit, 0))
        END
      ) AS purchase_units_used
    FROM bom_tree bt
    JOIN public.inventory_items inv ON inv.id = bt.inventory_item_id
    LEFT JOIN public.item_unit_conversions iuc ON iuc.inventory_item_id = inv.id AND iuc.unit_code = bt.unit
    LEFT JOIN public.measurement_units mu ON mu.code = bt.unit
    WHERE bt.component_type = 'inventory_item'
  )
  SELECT
    rri.inv_id,
    rri.inv_name_mm,
    rri.inv_name_en,
    rri.default_vendor_id,
    rri.inv_purchase_unit,
    ROUND(SUM(rri.purchase_units_used), 5) AS total_purchase_units_required,
    rri.cost_per_unit,
    ROUND(SUM(rri.purchase_units_used * rri.cost_per_unit), 2) AS total_cost
  FROM resolved_raw_items rri
  GROUP BY rri.inv_id, rri.inv_name_mm, rri.inv_name_en, rri.default_vendor_id, rri.inv_purchase_unit, rri.cost_per_unit;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_customer_dashboard_overview"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_result JSONB;
BEGIN
    SELECT jsonb_build_object(
        'total_customers', COUNT(*),
        'repeat_customers', COUNT(*) FILTER (WHERE total_orders > 1),
        'repeat_rate_percentage', CASE 
            WHEN COUNT(*) > 0 
            THEN ROUND((COUNT(*) FILTER (WHERE total_orders > 1)::numeric / COUNT(*)::numeric) * 100, 1)
            ELSE 0 
        END,
        'total_delivery_revenue', COALESCE(SUM(total_spent), 0),
        'avg_customer_ltv', CASE 
            WHEN COUNT(*) > 0 
            THEN ROUND(COALESCE(SUM(total_spent), 0) / COUNT(*)::numeric, 2)
            ELSE 0 
        END,
        'most_active_customer', (
            SELECT jsonb_build_object('name', name, 'total_orders', total_orders, 'total_spent', total_spent)
            FROM public.customers
            ORDER BY total_orders DESC, total_spent DESC
            LIMIT 1
        )
    )
    INTO v_result
    FROM public.customers;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  SELECT COALESCE((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin', false);
$$;

CREATE OR REPLACE FUNCTION "public"."is_staff"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  SELECT COALESCE((auth.jwt() -> 'user_metadata' ->> 'role') IN ('staff', 'admin'), false);
$$;

CREATE OR REPLACE FUNCTION "public"."orders_broadcast_changes"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$ 
BEGIN 
  -- This sends the table change as a "broadcast" event
  PERFORM realtime.broadcast_changes( 
    'orders:changes', -- The channel topic name
    TG_OP,            -- The event (INSERT, UPDATE, DELETE)
    TG_OP,            -- The operation
    TG_TABLE_NAME, 
    TG_TABLE_SCHEMA, 
    NEW, 
    OLD 
  ); 
  RETURN NULL; 
END; 
$$;

CREATE OR REPLACE FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_total_orders INT;
    v_total_spent NUMERIC;
    v_first_order TIMESTAMP WITH TIME ZONE;
    v_last_order TIMESTAMP WITH TIME ZONE;
    v_latest_address TEXT;
    v_latest_notes TEXT;
    v_frequent_notes JSONB;
    v_favorite_items JSONB;
BEGIN
    IF p_customer_id IS NULL THEN
        RETURN;
    END IF;

    -- Compute order counts and spend (only completed orders count toward revenue; non-cancelled towards frequency)
    SELECT 
        COUNT(*),
        COALESCE(SUM(CASE WHEN pos_order_status = 'completed' THEN total_amount ELSE 0 END), 0),
        MIN(created_at),
        MAX(created_at)
    INTO 
        v_total_orders,
        v_total_spent,
        v_first_order,
        v_last_order
    FROM public.orders
    WHERE customer_id = p_customer_id
      AND pos_order_status != 'cancelled';

    -- Retrieve most recent delivery address and order notes
    SELECT delivery_address, notes
    INTO v_latest_address, v_latest_notes
    FROM public.orders
    WHERE customer_id = p_customer_id
      AND (delivery_address IS NOT NULL AND trim(delivery_address) != ''
           OR notes IS NOT NULL AND trim(notes) != '')
    ORDER BY created_at DESC
    LIMIT 1;

    -- Aggregate top frequent order notes (filtering out blanks)
    SELECT COALESCE(jsonb_agg(sub), '[]'::jsonb)
    INTO v_frequent_notes
    FROM (
        SELECT trim(notes) AS note, COUNT(*) AS count
        FROM public.orders
        WHERE customer_id = p_customer_id
          AND notes IS NOT NULL 
          AND trim(notes) != ''
          AND pos_order_status != 'cancelled'
        GROUP BY trim(notes)
        ORDER BY count DESC
        LIMIT 5
    ) sub;

    -- Aggregate top favorite items from order_items JSONB array
    SELECT COALESCE(jsonb_agg(sub), '[]'::jsonb)
    INTO v_favorite_items
    FROM (
        SELECT 
            COALESCE(item->>'name_burmese', item->>'name_english', 'Item') AS name,
            SUM(COALESCE((item->>'quantity')::int, 1)) AS count
        FROM public.orders o,
             jsonb_array_elements(o.order_items) AS item
        WHERE o.customer_id = p_customer_id
          AND o.pos_order_status != 'cancelled'
        GROUP BY COALESCE(item->>'name_burmese', item->>'name_english', 'Item')
        ORDER BY count DESC
        LIMIT 5
    ) sub;

    -- Update the customer record atomically in database
    UPDATE public.customers
    SET 
        total_orders = COALESCE(v_total_orders, 0),
        total_spent = COALESCE(v_total_spent, 0),
        first_order_at = v_first_order,
        last_order_at = v_last_order,
        delivery_address = COALESCE(v_latest_address, delivery_address),
        default_notes = COALESCE(v_latest_notes, default_notes),
        frequent_notes = v_frequent_notes,
        favorite_items = v_favorite_items,
        updated_at = NOW()
    WHERE id = p_customer_id;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer DEFAULT 8) RETURNS TABLE("id" "uuid", "name" "text", "phone" "text", "delivery_address" "text", "default_notes" "text", "total_orders" integer, "building_info" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.name,
        c.phone,
        c.delivery_address,
        c.default_notes,
        c.total_orders,
        c.building_info
    FROM public.customers c
    WHERE 
        p_query IS NULL 
        OR trim(p_query) = ''
        OR c.name ILIKE '%' || trim(p_query) || '%'
        OR c.phone ILIKE '%' || trim(p_query) || '%'
    ORDER BY 
        CASE 
            WHEN lower(c.name) = lower(trim(p_query)) THEN 1
            WHEN lower(c.name) LIKE lower(trim(p_query)) || '%' THEN 2
            WHEN c.phone LIKE trim(p_query) || '%' THEN 3
            ELSE 4
        END,
        c.total_orders DESC,
        c.name ASC
    LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."trg_recalc_customer_after_order"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') AND OLD.customer_id IS NOT NULL THEN
        PERFORM recalculate_customer_metrics(OLD.customer_id);
    END IF;

    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') AND NEW.customer_id IS NOT NULL THEN
        PERFORM recalculate_customer_metrics(NEW.customer_id);
    END IF;

    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."trg_sync_order_customer"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_customer_id UUID;
    v_clean_name TEXT;
    v_clean_phone TEXT;
BEGIN
    v_clean_name := trim(COALESCE(NEW.customer_name, ''));
    v_clean_phone := trim(COALESCE(NEW.customer_phone, ''));

    -- Only process orders with customer information
    IF v_clean_name != '' OR v_clean_phone != '' THEN
        v_customer_id := NEW.customer_id;

        -- Match by phone first
        IF v_customer_id IS NULL AND v_clean_phone != '' THEN
            SELECT id INTO v_customer_id
            FROM public.customers
            WHERE phone = v_clean_phone
            LIMIT 1;
        END IF;

        -- Match by name second
        IF v_customer_id IS NULL AND v_clean_name != '' THEN
            SELECT id INTO v_customer_id
            FROM public.customers
            WHERE lower(trim(name)) = lower(v_clean_name)
            LIMIT 1;
        END IF;

        -- Create new customer if not found
        IF v_customer_id IS NULL THEN
            INSERT INTO public.customers (
                name,
                phone,
                delivery_address,
                default_notes,
                first_order_at,
                last_order_at,
                created_at,
                updated_at
            ) VALUES (
                CASE WHEN v_clean_name != '' THEN v_clean_name ELSE 'Customer ' || right(v_clean_phone, 4) END,
                NULLIF(v_clean_phone, ''),
                NULLIF(trim(NEW.delivery_address), ''),
                NULLIF(trim(NEW.notes), ''),
                NEW.created_at,
                NEW.created_at,
                NOW(),
                NOW()
            )
            RETURNING id INTO v_customer_id;
        ELSE
            -- Update address & phone if new information is present
            UPDATE public.customers
            SET 
                phone = COALESCE(NULLIF(v_clean_phone, ''), phone),
                delivery_address = COALESCE(NULLIF(trim(NEW.delivery_address), ''), delivery_address),
                default_notes = COALESCE(NULLIF(trim(NEW.notes), ''), default_notes),
                updated_at = NOW()
            WHERE id = v_customer_id;
        END IF;

        NEW.customer_id := v_customer_id;
    END IF;

    RETURN NEW;
END;
$$;

drop function if exists public.can_use(text), public.is_shop(), public.jwt_role();

alter table public.delivery_trips disable row level security;
alter table public.delivery_pager_jobs disable row level security;

-- 4. Baseline policies.
CREATE POLICY "Admins and RPC service role can write bonus logs" ON "public"."employee_bonus_log" TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text"))) WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text")));
CREATE POLICY "Admins can delete menu items" ON "public"."menu_items" FOR DELETE USING ("public"."is_admin"());
CREATE POLICY "Admins can insert menu items" ON "public"."menu_items" FOR INSERT WITH CHECK ("public"."is_admin"());
CREATE POLICY "Admins can manage employees" ON "public"."employees" TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text"))) WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text")));
CREATE POLICY "Admins can manage menu item extras" ON "public"."menu_item_extras" USING ("public"."is_admin"());
CREATE POLICY "Admins can manage settings" ON "public"."app_settings" USING (((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text")) WITH CHECK (((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text"));
CREATE POLICY "Admins can update menu items" ON "public"."menu_items" FOR UPDATE USING ("public"."is_admin"());
CREATE POLICY "Admins can update or delete absences" ON "public"."employee_absences" TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text"))) WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text")));
CREATE POLICY "All users can create orders" ON "public"."orders" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can create procurement orders" ON "public"."procurement_orders" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can delete expenses" ON "public"."daily_expenses" FOR DELETE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can insert daily cash" ON "public"."daily_cash" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can insert expenses" ON "public"."daily_expenses" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can manage market list" ON "public"."market_list" USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can update daily cash" ON "public"."daily_cash" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can update expenses" ON "public"."daily_expenses" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can update orders" ON "public"."orders" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can update procurement orders" ON "public"."procurement_orders" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view daily cash" ON "public"."daily_cash" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view expenses" ON "public"."daily_expenses" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view inventory" ON "public"."inventory_items" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view market list" ON "public"."market_list" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view orders" ON "public"."orders" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view procurement items" ON "public"."procurement_order_items" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view procurement orders" ON "public"."procurement_orders" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "All users can view vendors" ON "public"."vendors" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Allow anon read/write to customers" ON "public"."customers" TO "anon" USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated full access to customers" ON "public"."customers" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Allow authenticated users to delete menu_items" ON "public"."menu_items" FOR DELETE TO "authenticated" USING (true);
CREATE POLICY "Allow authenticated users to insert menu_items" ON "public"."menu_items" FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "Allow authenticated users to update menu_items" ON "public"."menu_items" FOR UPDATE TO "authenticated" USING (true);
CREATE POLICY "Allow insert" ON "public"."print_jobs" FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "Allow inserts for authenticated users and triggers" ON "public"."monthly_sales" FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "Allow public to view menu_items" ON "public"."menu_items" FOR SELECT USING (true);
CREATE POLICY "Allow select" ON "public"."print_jobs" FOR SELECT USING (true);
CREATE POLICY "Allow select for authenticated users" ON "public"."daily_expenses" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Allow select for authenticated users" ON "public"."monthly_overheads" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Allow select for authenticated users" ON "public"."monthly_sales" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Allow update" ON "public"."print_jobs" FOR UPDATE USING (true);
CREATE POLICY "Allow updates for authenticated users" ON "public"."monthly_sales" FOR UPDATE TO "authenticated" USING (true);
CREATE POLICY "Authenticated staff can log absences" ON "public"."employee_absences" FOR INSERT TO "authenticated" WITH CHECK (true);
CREATE POLICY "Authenticated users can read bonus config" ON "public"."bonus_config" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Authenticated users can view absences" ON "public"."employee_absences" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Authenticated users can view bonus logs" ON "public"."employee_bonus_log" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Authenticated users can view employee records" ON "public"."employees" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Authenticated users can view measurement units" ON "public"."measurement_units" FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "Enable all for authenticated users" ON "public"."inventory_items" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Enable all for authenticated users" ON "public"."vendors" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Everyone can view settings" ON "public"."app_settings" FOR SELECT USING (("auth"."role"() = 'authenticated'::"text"));
CREATE POLICY "Only Admins can modify bonus configs" ON "public"."bonus_config" TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text"))) WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'role'::"text") = 'admin'::"text") OR (("auth"."jwt"() ->> 'role'::"text") = 'service_role'::"text")));
CREATE POLICY "Only admins can access monthly sales" ON "public"."monthly_sales" USING ("public"."is_admin"()) WITH CHECK ("public"."is_admin"());
CREATE POLICY "Only admins can delete daily cash" ON "public"."daily_cash" FOR DELETE USING ("public"."is_admin"());
CREATE POLICY "Only admins can delete procurement orders" ON "public"."procurement_orders" FOR DELETE USING ("public"."is_admin"());
CREATE POLICY "Only admins can manage additional income" ON "public"."additional_income" USING ("public"."is_admin"());
CREATE POLICY "Only admins can manage overheads" ON "public"."monthly_overheads" USING ("public"."is_admin"());
CREATE POLICY "Only admins can manage vendors" ON "public"."vendors" USING ("public"."is_admin"());
CREATE POLICY "Only admins can view additional income" ON "public"."additional_income" FOR SELECT USING ("public"."is_admin"());
CREATE POLICY "Only admins can view overheads" ON "public"."monthly_overheads" FOR SELECT USING ("public"."is_admin"());
CREATE POLICY "Public users can insert order requests" ON "public"."order_requests" FOR INSERT WITH CHECK (true);
CREATE POLICY "Public users can update own payment details" ON "public"."order_requests" FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Public users can view own order requests" ON "public"."order_requests" FOR SELECT USING (true);
CREATE POLICY "Staff and Admin inventory access" ON "public"."inventory_items" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and Admin prep logs access" ON "public"."kitchen_prep_logs" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and Admin recipe access" ON "public"."recipes" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and Admin recipe components access" ON "public"."recipe_components" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and Admin stock audits access" ON "public"."inventory_stock_audits" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and Admin unit conversion access" ON "public"."item_unit_conversions" TO "authenticated" USING (true) WITH CHECK (true);
CREATE POLICY "Staff and admins can delete inventory" ON "public"."inventory_items" FOR DELETE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff and admins can delete procurement items" ON "public"."procurement_order_items" FOR DELETE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff and admins can insert inventory" ON "public"."inventory_items" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff and admins can insert procurement items" ON "public"."procurement_order_items" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff and admins can update inventory" ON "public"."inventory_items" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff and admins can update procurement items" ON "public"."procurement_order_items" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff can view menu item extras" ON "public"."menu_item_extras" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff can view menu items" ON "public"."menu_items" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff+admins can delete quick_notes" ON "public"."quick_notes" FOR DELETE USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff+admins can insert quick_notes" ON "public"."quick_notes" FOR INSERT WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff+admins can update quick_notes" ON "public"."quick_notes" FOR UPDATE USING (("public"."is_staff"() OR "public"."is_admin"())) WITH CHECK (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "Staff+admins can view quick_notes" ON "public"."quick_notes" FOR SELECT USING (("public"."is_staff"() OR "public"."is_admin"()));
CREATE POLICY "public_read_menu" ON "public"."menu_items" FOR SELECT TO "anon" USING (("is_active" = true));
CREATE POLICY "public_read_menu_extras" ON "public"."menu_item_extras" FOR SELECT TO "anon" USING ((("is_active" = true) AND (EXISTS ( SELECT 1
   FROM "public"."menu_items" "mi"
  WHERE (("mi"."id" = "menu_item_extras"."menu_item_id") AND ("mi"."is_active" = true))))));
CREATE POLICY "qr_insert_orders" ON "public"."orders" FOR INSERT TO "anon" WITH CHECK (("order_source" = 'qr'::"text"));
CREATE POLICY "qr_insert_sessions" ON "public"."table_sessions" FOR INSERT TO "anon" WITH CHECK (true);
CREATE POLICY "qr_no_delete_orders" ON "public"."orders" FOR DELETE TO "anon" USING (false);
CREATE POLICY "qr_no_update_orders" ON "public"."orders" FOR UPDATE TO "anon" USING (false);
CREATE POLICY "qr_select_orders" ON "public"."orders" FOR SELECT TO "anon" USING (("order_source" = 'qr'::"text"));
CREATE POLICY "qr_select_sessions" ON "public"."table_sessions" FOR SELECT TO "anon" USING (true);

-- 5. Function grants as they were (PUBLIC had execute by default; the schema-level default revoke was a no-op).
grant execute on all functions in schema public to public;
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "service_role";
GRANT ALL ON FUNCTION "public"."calculate_monthly_employee_bonuses"("p_bonus_month" "date") TO "anon";
GRANT ALL ON FUNCTION "public"."calculate_monthly_employee_bonuses"("p_bonus_month" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."calculate_monthly_employee_bonuses"("p_bonus_month" "date") TO "service_role";
GRANT ALL ON FUNCTION "public"."check_recipe_cycle"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_recipe_cycle"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_recipe_cycle"() TO "service_role";
GRANT ALL ON FUNCTION "public"."delete_expired_payment_slips"() TO "anon";
GRANT ALL ON FUNCTION "public"."delete_expired_payment_slips"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."delete_expired_payment_slips"() TO "service_role";
REVOKE ALL ON FUNCTION "public"."explode_recipe_bom"("target_recipe_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."explode_recipe_bom"("target_recipe_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."explode_recipe_bom"("target_recipe_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."generate_order_number"() TO "anon";
GRANT ALL ON FUNCTION "public"."generate_order_number"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_order_number"() TO "service_role";
GRANT ALL ON FUNCTION "public"."get_customer_dashboard_overview"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_customer_dashboard_overview"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_customer_dashboard_overview"() TO "service_role";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "service_role";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "service_role";
GRANT ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."orders_broadcast_changes"() TO "anon";
GRANT ALL ON FUNCTION "public"."orders_broadcast_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."orders_broadcast_changes"() TO "service_role";
GRANT ALL ON FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "postgres";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "anon";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "service_role";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "service_role";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "postgres";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "anon";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "service_role";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "postgres";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "anon";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "service_role";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() TO "service_role";
GRANT ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() TO "service_role";
GRANT ALL ON FUNCTION "public"."trg_sync_order_customer"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_sync_order_customer"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_sync_order_customer"() TO "service_role";
GRANT ALL ON FUNCTION "public"."update_market_list_counts"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_market_list_counts"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_market_list_counts"() TO "service_role";
GRANT ALL ON FUNCTION "public"."update_order_requests_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_order_requests_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_order_requests_updated_at"() TO "service_role";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "service_role";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";

-- 6. Storage and cron as they were.
update storage.buckets set public = true where id = 'payment-slips';
create policy "allow-all 1xgod7k_0" on storage.objects for select to public using (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_1" on storage.objects for insert to public with check (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_2" on storage.objects for delete to public using (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_3" on storage.objects for update to public using (bucket_id = 'menu_items');
create policy "Allow anonymous uploads to payment-slips" on storage.objects for insert to anon, authenticated with check (bucket_id = 'payment-slips');
create policy "Allow anonymous update to payment-slips" on storage.objects for update to anon, authenticated using (bucket_id = 'payment-slips') with check (bucket_id = 'payment-slips');
select cron.unschedule('purge-old-print-jobs') where exists (select 1 from cron.job where jobname = 'purge-old-print-jobs');
select cron.schedule('daily-order-maintenance', '0 17 * * *', $$SELECT daily_order_maintenance();$$);
select cron.schedule('purge-expired-payment-slips', '0 * * * *', $$SELECT delete_expired_payment_slips();$$);

commit;
