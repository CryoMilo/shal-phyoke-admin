-- Baseline: live production schema of project wazdjgkqktpujssfnsht, captured 2026-12-06 with
-- supabase db dump --linked (schema only). Already applied in production; do not re-run there.
-- Storage buckets/policies and cron jobs are not in this dump: see supabase/snapshots/2026-12-06-platform.sql.



SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."expense_category" AS ENUM (
    'ingredients',
    'utilities',
    'rent',
    'salaries',
    'equipment',
    'packaging',
    'delivery',
    'marketing',
    'maintenance',
    'other',
    'gas'
);


ALTER TYPE "public"."expense_category" OWNER TO "postgres";


CREATE TYPE "public"."income_category" AS ENUM (
    'dine_in',
    'takeaway',
    'delivery',
    'subscription',
    'other'
);


ALTER TYPE "public"."income_category" OWNER TO "postgres";


CREATE TYPE "public"."ingredient_category" AS ENUM (
    'meat',
    'vegetable',
    'dry goods',
    'dairy',
    'spices',
    'condiments',
    'others'
);


ALTER TYPE "public"."ingredient_category" OWNER TO "postgres";


CREATE TYPE "public"."menu_category" AS ENUM (
    'Salad',
    'Other',
    'Rice',
    'Noodles',
    'Drink',
    'Extra',
    'Combo',
    'Snack',
    'Discontinued'
);


ALTER TYPE "public"."menu_category" OWNER TO "postgres";


CREATE TYPE "public"."menu_tags" AS ENUM (
    'night',
    'day',
    'recommend',
    'best-seller',
    'signature',
    'popular',
    'must-try',
    'new'
);


ALTER TYPE "public"."menu_tags" OWNER TO "postgres";


CREATE TYPE "public"."order_type" AS ENUM (
    'dine_in',
    'takeaway',
    'delivery'
);


ALTER TYPE "public"."order_type" OWNER TO "postgres";


CREATE TYPE "public"."payment_method" AS ENUM (
    'unpaid',
    'cash',
    'qr'
);


ALTER TYPE "public"."payment_method" OWNER TO "postgres";


CREATE TYPE "public"."payment_status" AS ENUM (
    'unpaid',
    'paid'
);


ALTER TYPE "public"."payment_status" OWNER TO "postgres";


CREATE TYPE "public"."pos_order_status" AS ENUM (
    'pending',
    'preparing',
    'ready',
    'completed',
    'cancelled',
    'refunded'
);


ALTER TYPE "public"."pos_order_status" OWNER TO "postgres";


CREATE TYPE "public"."serve_type" AS ENUM (
    'Dine-in',
    'Pick-up',
    'Delivery'
);


ALTER TYPE "public"."serve_type" OWNER TO "postgres";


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


ALTER FUNCTION "public"."calculate_monthly_employee_bonuses"("p_bonus_month" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_recipe_cycle"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
  cycle_found boolean;
BEGIN
  IF NEW.component_type = 'sub_recipe' THEN
    WITH RECURSIVE graph_walk AS (
      SELECT rc.sub_recipe_id
      FROM public.recipe_components rc
      WHERE rc.parent_recipe_id = NEW.sub_recipe_id AND rc.component_type = 'sub_recipe'
      UNION
      SELECT rc.sub_recipe_id
      FROM public.recipe_components rc
      INNER JOIN graph_walk gw ON gw.sub_recipe_id = rc.parent_recipe_id
      WHERE rc.component_type = 'sub_recipe'
    )
    SELECT EXISTS (
      SELECT 1 FROM graph_walk WHERE sub_recipe_id = NEW.parent_recipe_id
    ) INTO cycle_found;

    IF cycle_found THEN
      RAISE EXCEPTION 'Circular recipe dependency detected: Sub-recipe cannot directly or indirectly consume its parent recipe.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_recipe_cycle"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."delete_expired_payment_slips"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."explode_recipe_bom"("target_recipe_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_order_number"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
declare
  vendor_code text;
  date_str text;
  seq_num integer;
begin
  -- Get vendor code (first 2 letters uppercase)
  select upper(substring(name from 1 for 2)) into vendor_code
  from vendors where id = NEW.vendor_id;
  
  -- Format date as DDMMYY
  date_str := to_char(NEW.created_at, 'DDMMYY');
  
  -- Get sequence number for this vendor/date
  select coalesce(
    max(cast(substring(order_number from 8) as integer)), 0
  ) + 1 into seq_num
  from market_lists
  where order_number like vendor_code || '-' || date_str || '-%';
  
  -- Generate order number: MK-210324-001
  NEW.order_number := vendor_code || '-' || date_str || '-' || lpad(seq_num::text, 3, '0');
  
  return NEW;
end;
$$;


ALTER FUNCTION "public"."generate_order_number"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."get_customer_dashboard_overview"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  SELECT COALESCE((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin', false);
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_staff"() RETURNS boolean
    LANGUAGE "sql" STABLE
    AS $$
  SELECT COALESCE((auth.jwt() -> 'user_metadata' ->> 'role') IN ('staff', 'admin'), false);
$$;


ALTER FUNCTION "public"."is_staff"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    AS $_$
DECLARE
  cleaned text;
  low text;
BEGIN
  IF raw_addr IS NULL THEN
    RETURN NULL;
  END IF;

  -- Collapse newlines, tabs, and multiple spaces
  cleaned := TRIM(REGEXP_REPLACE(raw_addr, '\s+', ' ', 'g'));
  IF cleaned = '' THEN
    RETURN NULL;
  END IF;

  low := LOWER(cleaned);

  RETURN CASE
    -- Rich Park family (Rich park, Richpark, Rich Park, Rich park (COD))
    WHEN low ~ '^rich\s*park(\s*\(\s*cod\s*\))?$' THEN 'Rich Park'
    -- The Rich
    WHEN low ~ '^the\s*rich$' THEN 'The Rich'
    -- Lumpini A / B / General
    WHEN low ~ '^(lumpini|iumpini)\s*a(\s*\(\s*cod\s*\))?$' THEN 'Lumpini A'
    WHEN low ~ '^lumpini\s*b(\s*\(\s*cod\s*\))?$' THEN 'Lumpini B'
    WHEN low ~ '^lumpini$' THEN 'Lumpini'
    WHEN low ~ '^lumpini\s*ville\s*ramkhamh(ae|ea)ng$' THEN 'Lumpini Ville Ramkhamhaeng'
    WHEN low ~ '^lumpini\s*ville\s*ramkhamh(ae|ea)ng\s*44$' THEN 'Lumpini Ville Ramkhamhaeng 44'
    -- Rye A / B
    WHEN low ~ '^rye\s*a$' THEN 'Rye A'
    WHEN low ~ '^rye\s*b$' THEN 'Rye B'
    -- Asakan
    WHEN low ~ '^as(a)?k(a)?n$' THEN 'Asakan'
    -- Blitz A / B / C (Bliz A, Blitz A, Blitz - A, Bliz Building A, etc.)
    WHEN low ~ '^bli(t)?z\s*(building\s*|-?\s*)?a$' THEN 'Blitz A'
    WHEN low ~ '^bli(t)?z\s*(building\s*|-?\s*)?b$' THEN 'Blitz B'
    WHEN low ~ '^bli(t)?z\s*(building\s*|-?\s*)?c$' THEN 'Blitz C'
    -- Iris A - G
    WHEN low ~ '^iris\s*(building\s*)?a$' THEN 'Iris A'
    WHEN low ~ '^iris\s*(building\s*)?b$' THEN 'Iris B'
    WHEN low ~ '^iris\s*(building\s*)?c$' THEN 'Iris C'
    WHEN low ~ '^iris\s*(building\s*)?d$' THEN 'Iris D'
    WHEN low ~ '^iris\s*(building\s*)?e$' THEN 'Iris E'
    WHEN low ~ '^iris\s*(building\s*)?f$' THEN 'Iris F'
    WHEN low ~ '^iris\s*(building\s*)?g$' THEN 'Iris G'
    -- Major Condos, Hotels & Apartments
    WHEN low ~ '^the\s*livin\s*ramkhamh(ae|ea)ng$' THEN 'The Livin Ramkhamhaeng'
    WHEN low ~ '^sunday\s*platinum(\s*suite)?$' THEN 'Sunday Platinum'
    WHEN low ~ '^supalai\s*ver(a|e)?n(a)?da(\s*ramkhamhaeng)?$' THEN 'Supalai Veranda Ramkhamhaeng'
    WHEN low ~ '^floraville(\s*condo\s*tower)?\s*c-d$' THEN 'Floraville C-D'
    WHEN low ~ '^sas(a|na|nan)?phan(\s*mansion)?$' THEN 'Sasnaphan Mansion'
    WHEN low ~ '^atmo(s|z)\s*oasis(\s*on\s*nut)?$' THEN 'Atmoz Oasis On Nut'
    WHEN low ~ '^black\s*room\s*musi(c)?(\s*production)?$' THEN 'Blackroom Music Production'
    WHEN low ~ '^dcondo\s*ramkhamh(ae|ea)ng\s*64$' THEN 'Dcondo Ramkhamhaeng 64'
    WHEN low ~ '^unio\s*ramkhamh(ae|ea)ng\s*serithai$' THEN 'Unio Ramkhamhaeng Serithai'
    WHEN low ~ '^me(tr|rt)is\s*rama\s*9$' THEN 'Metris Rama 9'
    WHEN low ~ '^nue\s*nob(le|el)$' THEN 'Nue Noble'
    WHEN low ~ '^wel(l)?\s*place\s*apartment(s)?$' THEN 'Well Place Apartment'
    WHEN low ~ '^theerawan(\s*place)?$' THEN 'Theerawan Place'
    WHEN low ~ '^warapas\s*mansion$' THEN 'Warapas Mansion'
    WHEN low ~ '^samarnsub\s*apartment$' THEN 'Samarnsub Apartment'
    WHEN low ~ '^sanya\s*living$' THEN 'Sanya Living'
    WHEN low ~ '^wind\s*and\s*view$' THEN 'Wind and View'
    WHEN low ~ '^the\s*room\s*resort$' THEN 'The Room Resort'
    WHEN low ~ '^romance\s*hotel(\s*bang\s*na)?$' THEN 'Romance Hotel'
    WHEN low ~ '^mh\s*home$' THEN 'MH Home'
    WHEN low ~ '^suki\s*teenoi$' THEN 'Suki Teenoi'
    WHEN low ~ '^icondo$' THEN 'iCondo'
    WHEN low ~ '^ideo(\s*ramkhamhaeng)?$' THEN 'Ideo Ramkhamhaeng'
    WHEN low ~ '^yotsuba(\s*japan(ese|ses))?$' THEN 'Yotsuba Japanese'
    WHEN low ~ '^the\s*base\s*rama\s*9$' THEN 'The Base Rama 9'
    WHEN low ~ '^the\s*inspire(d)?\s*place(\s*abac\s*rama\s*9)?$' THEN 'The Inspire Place ABAC Rama 9'
    WHEN low ~ '^nasa\s*vega(s)?$' THEN 'Nasa Vegas'
    WHEN low ~ '^z(ay|ya)n\s*hotel$' THEN 'Zayn Hotel'
    WHEN low ~ '^nirun\s*condo\s*(building\s*)?e$' THEN 'Nirun Condo Building E'
    WHEN low ~ '^nirun\s*condo\s*(building\s*)?h$' THEN 'Nirun Condo Building H'
    WHEN low ~ '^(a\s*s?pace(\s*condo|\s*building\s*a)?|space\s*condo)$' THEN 'A Space Condo'
    WHEN low ~ '^buddy\s*mansion$' THEN 'Buddy Mansion'
    WHEN low ~ '^niche\s*mono(\s*ramkhamhaeng)?$' THEN 'Niche Mono Ramkhamhaeng'
    WHEN low ~ '^the\s*leaf(\s*condo)?$' THEN 'The Leaf Condo'
    WHEN low ~ '^the\s*tree(e)?$' THEN 'The Tree'
    WHEN low ~ '^u\s*delight(\s*condo)?$' THEN 'U Delight'
    WHEN low ~ '^regal\s*srinak(a)?rin(\s*40)?$' THEN 'Regal Srinakarin 40'
    WHEN low ~ '^1995/2\s*phattanaka(r)?n\s*43\s*alley$' THEN '1995/2 Phatthanakan 43 Alley'
    WHEN low ~ '^738[,\s]+738/1\s*phat(t)?hanakan(\s*rd)?$' THEN '738, 738/1 Phatthanakan Rd'
    WHEN low ~ '^pridi(\s*bkk)?$' THEN 'Pridi'
    WHEN low ~ '^origin\s*plu(g|s)(\s*&\s*play\s*ramkhamhaeng)?$' THEN 'Origin Plug & Play Ramkhamhaeng'
    -- Delivery channels stored in address
    WHEN low ~ '^(lal(a)?move|lalomve)(\s*ord(r)?er)?$' THEN 'Lalamove'
    WHEN low ~ '^pick\s*up$' THEN 'Pick Up'
    WHEN low ~ '^online$' THEN 'Online'
    ELSE cleaned
  END;
END;
$_$;


ALTER FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") OWNER TO "postgres";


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


ALTER FUNCTION "public"."orders_broadcast_changes"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") OWNER TO "postgres";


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


ALTER FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_order_number"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
  date_prefix TEXT;
  sequence_num INTEGER;
BEGIN
  -- Generate order number: ORD-20240309-001
  date_prefix := 'ORD-' || TO_CHAR(NEW.created_at, 'YYYYMMDD');
  
  -- Get next sequence number
  SELECT COALESCE(MAX(CAST(SUBSTRING(order_number FROM 16) AS INTEGER)), 0) + 1
  INTO sequence_num
  FROM orders
  WHERE order_number LIKE date_prefix || '-%';
  
  NEW.order_number := date_prefix || '-' || LPAD(sequence_num::TEXT, 3, '0');
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_order_number"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."trg_recalc_customer_after_order"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_sanitize_customer_before_write"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  -- Clean name: collapse multiple spaces/dots and Title Case
  IF NEW.name IS NOT NULL THEN
    NEW.name := INITCAP(TRIM(REGEXP_REPLACE(NEW.name, '[\s\.]+', ' ', 'g')));
  END IF;

  -- Clean address using canonical mapping function
  IF NEW.delivery_address IS NOT NULL THEN
    NEW.delivery_address := public.normalize_delivery_address(NEW.delivery_address);
  END IF;

  -- Clean phone: strip spaces and hyphens
  IF NEW.phone IS NOT NULL THEN
    NEW.phone := NULLIF(REGEXP_REPLACE(NEW.phone, '[^0-9\+]', '', 'g'), '');
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_sanitize_customer_before_write"() OWNER TO "postgres";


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


ALTER FUNCTION "public"."trg_sync_order_customer"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_market_list_counts"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if TG_OP = 'INSERT' then
    update market_lists
    set total_items = (
      select count(*) from market_list_items where market_list_id = NEW.market_list_id
    )
    where id = NEW.market_list_id;
  elsif TG_OP = 'DELETE' then
    update market_lists
    set total_items = (
      select count(*) from market_list_items where market_list_id = OLD.market_list_id
    )
    where id = OLD.market_list_id;
  end if;
  return NEW;
end;
$$;


ALTER FUNCTION "public"."update_market_list_counts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_order_requests_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_order_requests_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."additional_income" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "category" "public"."income_category" NOT NULL,
    "description" "text" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "payment_method" "public"."payment_method" DEFAULT 'cash'::"public"."payment_method" NOT NULL,
    "notes" "text",
    "recorded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."additional_income" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."app_settings" (
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."app_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bonus_config" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pool_percentage" numeric DEFAULT 10.0 NOT NULL,
    "allowed_absences" numeric DEFAULT 4.0 NOT NULL,
    "penalty_tiers" "jsonb" DEFAULT '{"2": 50, "3": 75, "4": 100}'::"jsonb" NOT NULL,
    "effective_from" "date" NOT NULL,
    "effective_to" "date",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    CONSTRAINT "bonus_config_allowed_absences_check" CHECK (("allowed_absences" >= (0)::numeric)),
    CONSTRAINT "bonus_config_pool_percentage_check" CHECK ((("pool_percentage" >= (0)::numeric) AND ("pool_percentage" <= (100)::numeric)))
);


ALTER TABLE "public"."bonus_config" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "phone" "text",
    "delivery_address" "text",
    "default_notes" "text",
    "total_orders" integer DEFAULT 0 NOT NULL,
    "total_spent" numeric DEFAULT 0 NOT NULL,
    "first_order_at" timestamp with time zone,
    "last_order_at" timestamp with time zone,
    "frequent_notes" "jsonb" DEFAULT '[]'::"jsonb",
    "favorite_items" "jsonb" DEFAULT '[]'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "building_info" "text"
);


ALTER TABLE "public"."customers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."daily_cash" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "opening_balance" numeric(10,2) DEFAULT 0 NOT NULL,
    "closing_balance" numeric(10,2) DEFAULT 0 NOT NULL,
    "cash_sales" numeric(10,2) DEFAULT 0 NOT NULL,
    "card_sales" numeric(10,2) DEFAULT 0 NOT NULL,
    "online_sales" numeric(10,2) DEFAULT 0 NOT NULL,
    "cash_collected" numeric(10,2) DEFAULT 0 NOT NULL,
    "cash_deposited" numeric(10,2) DEFAULT 0 NOT NULL,
    "cash_shortage" numeric(10,2) GENERATED ALWAYS AS (("cash_collected" - "cash_deposited")) STORED,
    "notes" "text",
    "verified_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."daily_cash" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."daily_expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "category" "text" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "paid_by" "text" DEFAULT 'cash_drawer'::"text" NOT NULL,
    "notes" "text",
    "recorded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "description" "text"
);


ALTER TABLE "public"."daily_expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."delivery_pager_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid",
    "customer_name" "text" NOT NULL,
    "customer_phone" "text",
    "customer_address" "text",
    "rider_plate" "text",
    "amount_to_pay" numeric DEFAULT 0,
    "instructions" "jsonb" DEFAULT '[]'::"jsonb",
    "custom_note" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "printed_at" timestamp with time zone,
    "is_prepaid" boolean DEFAULT true,
    "building_info" "text",
    CONSTRAINT "delivery_pager_jobs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'printing'::"text", 'done'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."delivery_pager_jobs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."delivery_trips" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "employee_id" "uuid" NOT NULL,
    "trip_fee" numeric(10,2) DEFAULT 20.00 NOT NULL,
    "order_count" integer DEFAULT 1 NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."delivery_trips" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."employee_absences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "employee_id" "uuid" NOT NULL,
    "absence_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "points" numeric DEFAULT 1.0 NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "employee_absences_points_check" CHECK (("points" = ANY (ARRAY[0.5, 1.0])))
);


ALTER TABLE "public"."employee_absences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."employee_bonus_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "employee_id" "uuid" NOT NULL,
    "bonus_month" "date" NOT NULL,
    "total_bonus_pool" numeric NOT NULL,
    "employee_share_percentage" numeric NOT NULL,
    "base_bonus_amount" numeric NOT NULL,
    "absence_points" numeric DEFAULT 0 NOT NULL,
    "penalty_percentage" numeric DEFAULT 0,
    "final_bonus_amount" numeric NOT NULL,
    "bonus_paid" boolean DEFAULT false,
    "paid_date" "date",
    "config_snapshot" "jsonb" NOT NULL,
    "calculated_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "employee_bonus_log_absence_points_check" CHECK (("absence_points" >= (0)::numeric)),
    CONSTRAINT "employee_bonus_log_base_bonus_amount_check" CHECK (("base_bonus_amount" >= (0)::numeric)),
    CONSTRAINT "employee_bonus_log_employee_share_percentage_check" CHECK (("employee_share_percentage" >= (0)::numeric)),
    CONSTRAINT "employee_bonus_log_final_bonus_amount_check" CHECK (("final_bonus_amount" >= (0)::numeric)),
    CONSTRAINT "employee_bonus_log_penalty_percentage_check" CHECK (("penalty_percentage" = ANY (ARRAY[(0)::numeric, (50)::numeric, (75)::numeric, (100)::numeric]))),
    CONSTRAINT "employee_bonus_log_total_bonus_pool_check" CHECK (("total_bonus_pool" >= (0)::numeric))
);


ALTER TABLE "public"."employee_bonus_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."employees" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "phone" "text" NOT NULL,
    "address" "text",
    "position" "text",
    "daily_rate" numeric,
    "salary" numeric,
    "hire_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "pay_type_check" CHECK ((("daily_rate" IS NOT NULL) OR ("salary" IS NOT NULL)))
);


ALTER TABLE "public"."employees" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name_english" "text" NOT NULL,
    "category" "text" DEFAULT 'Other'::"text" NOT NULL,
    "default_vendor_id" "uuid",
    "unit" "text" DEFAULT 'piece'::"text" NOT NULL,
    "image_url" "text",
    "is_regular" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "quantity" numeric(10,2) DEFAULT 0,
    "threshold" numeric(10,2) DEFAULT 0,
    "name_burmese" "text" NOT NULL,
    "base_unit" "text" DEFAULT 'g'::"text" NOT NULL,
    "base_quantity_per_unit" numeric DEFAULT 1 NOT NULL,
    "cost_per_unit" numeric DEFAULT 0 NOT NULL,
    "order_cycle_days" integer DEFAULT 1 NOT NULL
);


ALTER TABLE "public"."inventory_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory_stock_audits" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "audit_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "inventory_item_id" "uuid" NOT NULL,
    "theoretical_closing_qty" numeric NOT NULL,
    "actual_closing_qty" numeric NOT NULL,
    "variance_qty" numeric GENERATED ALWAYS AS (("actual_closing_qty" - "theoretical_closing_qty")) STORED,
    "variance_cost" numeric DEFAULT 0 NOT NULL,
    "waste_reason" "text",
    "audited_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."inventory_stock_audits" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."item_unit_conversions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "inventory_item_id" "uuid" NOT NULL,
    "unit_code" "text" NOT NULL,
    "multiplier_to_base" numeric NOT NULL,
    "units_per_purchase_pack" numeric,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "item_unit_conversions_multiplier_to_base_check" CHECK (("multiplier_to_base" > (0)::numeric))
);


ALTER TABLE "public"."item_unit_conversions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."kitchen_prep_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "log_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "recipe_id" "uuid" NOT NULL,
    "batches_produced" numeric DEFAULT 1 NOT NULL,
    "quantity_produced" numeric NOT NULL,
    "unit" "text" NOT NULL,
    "waste_quantity" numeric DEFAULT 0 NOT NULL,
    "waste_reason" "text",
    "recorded_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."kitchen_prep_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."market_list" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "inventory_item_id" "uuid",
    "custom_item_name" "text",
    "vendor_id" "uuid",
    "quantity" numeric(10,2) DEFAULT 1 NOT NULL,
    "unit" "text" NOT NULL,
    "notes" "text",
    "added_by" "uuid",
    "added_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "is_ordered" boolean DEFAULT false,
    "order_id" "uuid",
    "ordered_at" timestamp with time zone,
    CONSTRAINT "market_list_item_check" CHECK ((("inventory_item_id" IS NOT NULL) OR ("custom_item_name" IS NOT NULL)))
);


ALTER TABLE "public"."market_list" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."measurement_units" (
    "code" "text" NOT NULL,
    "name_burmese" "text" NOT NULL,
    "name_english" "text" NOT NULL,
    "unit_category" "text" NOT NULL,
    "base_unit_code" "text",
    "default_base_multiplier" numeric,
    CONSTRAINT "measurement_units_unit_category_check" CHECK (("unit_category" = ANY (ARRAY['weight'::"text", 'volume'::"text", 'count'::"text", 'packaging'::"text", 'informal'::"text", 'batch'::"text"])))
);


ALTER TABLE "public"."measurement_units" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."menu_item_extras" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "menu_item_id" "uuid",
    "extra_item_id" "uuid",
    "additional_price" numeric DEFAULT 0 NOT NULL,
    "sort_order" integer DEFAULT 0,
    "is_default" boolean DEFAULT false,
    "max_quantity" integer DEFAULT 1,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."menu_item_extras" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."menu_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name_burmese" "text" NOT NULL,
    "name_english" "text" NOT NULL,
    "name_thai" "text",
    "price" numeric(10,2) NOT NULL,
    "taste_profile" "text",
    "category" "public"."menu_category" NOT NULL,
    "image_url" "text",
    "description" "text",
    "sensitive_ingredients" "text"[],
    "is_active" boolean DEFAULT true,
    "is_regular" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "is_combo" boolean DEFAULT false NOT NULL,
    "combo_type" "text",
    "combo_members" "jsonb",
    "combo_slots" "jsonb",
    "combo_note_summary" "text",
    "is_vegan" boolean DEFAULT false NOT NULL,
    "quick_note_ids" "uuid"[] DEFAULT '{}'::"uuid"[],
    "aliases" "jsonb" DEFAULT '[]'::"jsonb",
    "requires_addon" boolean DEFAULT false NOT NULL,
    "tags" "public"."menu_tags"[],
    "requires_stock_check" boolean DEFAULT false,
    CONSTRAINT "menu_items_combo_type_check" CHECK (("combo_type" = ANY (ARRAY['fixed'::"text", 'rotating'::"text"])))
);


ALTER TABLE "public"."menu_items" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."menu_items_with_extras" AS
SELECT
    NULL::"uuid" AS "id",
    NULL::"text" AS "name_burmese",
    NULL::"text" AS "name_english",
    NULL::"text" AS "name_thai",
    NULL::numeric(10,2) AS "price",
    NULL::"text" AS "taste_profile",
    NULL::"public"."menu_category" AS "category",
    NULL::"text" AS "image_url",
    NULL::"text" AS "description",
    NULL::"text"[] AS "sensitive_ingredients",
    NULL::boolean AS "is_active",
    NULL::boolean AS "is_regular",
    NULL::boolean AS "is_combo",
    NULL::"text" AS "combo_type",
    NULL::"jsonb" AS "combo_members",
    NULL::"jsonb" AS "combo_slots",
    NULL::"text" AS "combo_note_summary",
    NULL::boolean AS "is_vegan",
    NULL::"jsonb" AS "aliases",
    NULL::boolean AS "requires_addon",
    NULL::timestamp with time zone AS "created_at",
    NULL::"jsonb" AS "available_extras";


ALTER VIEW "public"."menu_items_with_extras" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."monthly_overheads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "month" "date" NOT NULL,
    "category" "public"."expense_category" NOT NULL,
    "description" "text" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "due_date" "date",
    "paid_date" "date",
    "is_recurring" boolean DEFAULT false NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."monthly_overheads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."monthly_sales" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sale_date" "date" NOT NULL,
    "sale_timestamp" timestamp with time zone NOT NULL,
    "menu_item_id" "uuid" NOT NULL,
    "menu_item_name_burmese" "text" NOT NULL,
    "menu_item_name_english" "text",
    "menu_item_category" "public"."menu_category",
    "menu_item_price" numeric(10,2) NOT NULL,
    "quantity_sold" integer DEFAULT 0 NOT NULL,
    "total_revenue" numeric(10,2) DEFAULT 0 NOT NULL,
    "order_id" "uuid" NOT NULL,
    "order_number" "text" NOT NULL,
    "order_type" "public"."order_type",
    "payment_method" "public"."payment_method",
    "payment_status" "public"."payment_status",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "item_notes" "text",
    "delivery_fee" numeric
);


ALTER TABLE "public"."monthly_sales" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."order_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "request_number" "text" NOT NULL,
    "session_token" "text" NOT NULL,
    "customer_id" "uuid",
    "customer_name" "text" NOT NULL,
    "customer_phone" "text" NOT NULL,
    "delivery_address" "text" NOT NULL,
    "clean_address" "text",
    "clean_building_info" "text",
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "item_notes" "jsonb" DEFAULT '{}'::"jsonb",
    "item_extra_prices" "jsonb" DEFAULT '{}'::"jsonb",
    "subtotal" numeric(10,2) DEFAULT 0 NOT NULL,
    "delivery_fee" numeric(10,2) DEFAULT 0 NOT NULL,
    "total_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "notes" "text",
    "has_uncertain_items" boolean DEFAULT false,
    "stock_status" "text" DEFAULT 'pending_check'::"text" NOT NULL,
    "stock_rejection_reason" "text",
    "stock_checked_at" timestamp with time zone,
    "payment_type" "text",
    "payment_slip_url" "text",
    "payment_submitted_at" timestamp with time zone,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "final_order_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:30:00'::interval),
    CONSTRAINT "order_requests_payment_type_check" CHECK (("payment_type" = ANY (ARRAY['promptpay'::"text", 'truemoney'::"text", 'cod'::"text"]))),
    CONSTRAINT "order_requests_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'stock_checking'::"text", 'awaiting_payment'::"text", 'paid_pending_approval'::"text", 'converted_to_order'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "order_requests_stock_status_check" CHECK (("stock_status" = ANY (ARRAY['pending_check'::"text", 'stock_confirmed'::"text", 'change_requested'::"text", 'rejected'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."order_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text" NOT NULL,
    "order_type" "public"."order_type" DEFAULT 'dine_in'::"public"."order_type" NOT NULL,
    "customer_name" "text",
    "customer_phone" "text",
    "delivery_address" "text",
    "table_number" integer,
    "order_items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "subtotal" numeric(10,2) DEFAULT 0 NOT NULL,
    "discount_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "total_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "payment_method" "public"."payment_method" DEFAULT 'unpaid'::"public"."payment_method",
    "payment_status" "public"."payment_status" DEFAULT 'unpaid'::"public"."payment_status" NOT NULL,
    "pos_order_status" "public"."pos_order_status" DEFAULT 'pending'::"public"."pos_order_status" NOT NULL,
    "notes" "text",
    "item_notes" "jsonb" DEFAULT '{}'::"jsonb",
    "served_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "selected_extras" "jsonb" DEFAULT '[]'::"jsonb",
    "item_extra_prices" "jsonb" DEFAULT '{}'::"jsonb",
    "delivery_fee" numeric,
    "order_source" "text" DEFAULT 'pos'::"text",
    "session_token" "text",
    "customer_id" "uuid",
    "delivery_provider" "text",
    "delivery_trip_id" "uuid",
    "delivery_fee_paid" boolean DEFAULT false NOT NULL,
    CONSTRAINT "orders_delivery_provider_check" CHECK (("delivery_provider" = ANY (ARRAY['in_house'::"text", 'bolt'::"text"]))),
    CONSTRAINT "orders_order_source_check" CHECK (("order_source" = ANY (ARRAY['pos'::"text", 'qr'::"text"])))
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."print_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "order_no" "text" NOT NULL,
    "table_no" "text",
    "items" "jsonb" NOT NULL,
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "printed_at" timestamp with time zone,
    "customer_name" "text",
    "delivery_address" "text",
    "customer_phone" "text",
    "payment_method" "public"."payment_method",
    "discount_amount" numeric,
    "subtotal" numeric,
    "total_amount" numeric,
    "delivery_fee" numeric,
    CONSTRAINT "print_jobs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'printing'::"text", 'done'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."print_jobs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."procurement_order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid",
    "market_list_item_id" "uuid",
    "inventory_item_id" "uuid",
    "custom_item_name" "text",
    "vendor_id" "uuid",
    "quantity" numeric(10,2) NOT NULL,
    "unit" "text" NOT NULL,
    "notes" "text",
    "received" boolean DEFAULT false,
    "received_quantity" numeric(10,2),
    "is_missed" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "unit_price" numeric DEFAULT 0,
    "total_price" numeric DEFAULT 0
);


ALTER TABLE "public"."procurement_order_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."procurement_orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text",
    "vendor_id" "uuid",
    "status" "text" DEFAULT 'ordered'::"text" NOT NULL,
    "estimated_arrival" timestamp with time zone,
    "notes" "text",
    "total_items" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "confirmed_at" timestamp with time zone DEFAULT "now"(),
    "arrived_at" timestamp with time zone
);


ALTER TABLE "public"."procurement_orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."quick_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "label" "text" NOT NULL,
    "type" "text" NOT NULL,
    "options" "jsonb" DEFAULT '["No", "Low", "Med", "High"]'::"jsonb",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."quick_notes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."recipe_components" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parent_recipe_id" "uuid" NOT NULL,
    "component_type" "text" NOT NULL,
    "inventory_item_id" "uuid",
    "sub_recipe_id" "uuid",
    "quantity" numeric NOT NULL,
    "unit" "text" NOT NULL,
    "waste_percentage" numeric DEFAULT 0 NOT NULL,
    "sort_order" integer DEFAULT 0,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "recipe_components_component_type_check" CHECK (("component_type" = ANY (ARRAY['inventory_item'::"text", 'sub_recipe'::"text"]))),
    CONSTRAINT "recipe_components_no_self_loop" CHECK (("parent_recipe_id" <> "sub_recipe_id")),
    CONSTRAINT "recipe_components_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "recipe_components_target_check" CHECK (((("component_type" = 'inventory_item'::"text") AND ("inventory_item_id" IS NOT NULL) AND ("sub_recipe_id" IS NULL)) OR (("component_type" = 'sub_recipe'::"text") AND ("sub_recipe_id" IS NOT NULL) AND ("inventory_item_id" IS NULL)))),
    CONSTRAINT "recipe_components_waste_percentage_check" CHECK ((("waste_percentage" >= (0)::numeric) AND ("waste_percentage" < (100)::numeric)))
);


ALTER TABLE "public"."recipe_components" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."recipes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name_burmese" "text" NOT NULL,
    "name_english" "text" NOT NULL,
    "recipe_type" "text" NOT NULL,
    "menu_item_id" "uuid",
    "yield_quantity" numeric DEFAULT 1 NOT NULL,
    "yield_unit" "text" DEFAULT 'portion'::"text" NOT NULL,
    "image_url" "text",
    "prep_time_minutes" integer DEFAULT 15,
    "shelf_life_days" integer DEFAULT 1,
    "instructions_burmese" "text",
    "instructions_english" "text",
    "notes" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "recipes_recipe_type_check" CHECK (("recipe_type" = ANY (ARRAY['menu_prep'::"text", 'branch_prep'::"text"]))),
    CONSTRAINT "recipes_yield_quantity_check" CHECK (("yield_quantity" > (0)::numeric))
);


ALTER TABLE "public"."recipes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."table_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "table_number" integer NOT NULL,
    "session_token" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "last_activity" timestamp with time zone DEFAULT "now"(),
    "expires_at" timestamp with time zone,
    "total_bills" integer DEFAULT 0,
    "total_amount" numeric DEFAULT 0,
    CONSTRAINT "table_sessions_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'expired'::"text", 'abandoned'::"text"])))
);


ALTER TABLE "public"."table_sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."vendors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "line_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."vendors" OWNER TO "postgres";


ALTER TABLE ONLY "public"."additional_income"
    ADD CONSTRAINT "additional_income_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."bonus_config"
    ADD CONSTRAINT "bonus_config_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customers"
    ADD CONSTRAINT "customers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."daily_cash"
    ADD CONSTRAINT "daily_cash_date_key" UNIQUE ("date");



ALTER TABLE ONLY "public"."daily_cash"
    ADD CONSTRAINT "daily_cash_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."daily_expenses"
    ADD CONSTRAINT "daily_expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."delivery_pager_jobs"
    ADD CONSTRAINT "delivery_pager_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."delivery_trips"
    ADD CONSTRAINT "delivery_trips_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."employee_absences"
    ADD CONSTRAINT "employee_absences_employee_id_absence_date_key" UNIQUE ("employee_id", "absence_date");



ALTER TABLE ONLY "public"."employee_absences"
    ADD CONSTRAINT "employee_absences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."employee_bonus_log"
    ADD CONSTRAINT "employee_bonus_log_employee_id_bonus_month_key" UNIQUE ("employee_id", "bonus_month");



ALTER TABLE ONLY "public"."employee_bonus_log"
    ADD CONSTRAINT "employee_bonus_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."employees"
    ADD CONSTRAINT "employees_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_items"
    ADD CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_stock_audits"
    ADD CONSTRAINT "inventory_stock_audits_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."item_unit_conversions"
    ADD CONSTRAINT "item_unit_conversions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."item_unit_conversions"
    ADD CONSTRAINT "item_unit_conversions_unique" UNIQUE ("inventory_item_id", "unit_code");



ALTER TABLE ONLY "public"."kitchen_prep_logs"
    ADD CONSTRAINT "kitchen_prep_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."market_list"
    ADD CONSTRAINT "market_list_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."measurement_units"
    ADD CONSTRAINT "measurement_units_pkey" PRIMARY KEY ("code");



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_menu_item_id_extra_item_id_key" UNIQUE ("menu_item_id", "extra_item_id");



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."menu_items"
    ADD CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."monthly_overheads"
    ADD CONSTRAINT "monthly_overheads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."monthly_sales"
    ADD CONSTRAINT "monthly_sales_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_requests"
    ADD CONSTRAINT "order_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_requests"
    ADD CONSTRAINT "order_requests_request_number_key" UNIQUE ("request_number");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."print_jobs"
    ADD CONSTRAINT "print_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."procurement_order_items"
    ADD CONSTRAINT "procurement_order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."procurement_orders"
    ADD CONSTRAINT "procurement_orders_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."procurement_orders"
    ADD CONSTRAINT "procurement_orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quick_notes"
    ADD CONSTRAINT "quick_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."recipe_components"
    ADD CONSTRAINT "recipe_components_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."recipes"
    ADD CONSTRAINT "recipes_menu_item_id_key" UNIQUE ("menu_item_id");



ALTER TABLE ONLY "public"."recipes"
    ADD CONSTRAINT "recipes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."table_sessions"
    ADD CONSTRAINT "table_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."table_sessions"
    ADD CONSTRAINT "table_sessions_session_token_key" UNIQUE ("session_token");



ALTER TABLE ONLY "public"."monthly_sales"
    ADD CONSTRAINT "unique_sale_item_order_notes" UNIQUE ("order_id", "menu_item_id", "sale_timestamp", "item_notes");



ALTER TABLE ONLY "public"."employee_bonus_log"
    ADD CONSTRAINT "uq_employee_bonus_log_emp_month" UNIQUE ("employee_id", "bonus_month");



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_additional_income_date" ON "public"."additional_income" USING "btree" ("date" DESC);



CREATE UNIQUE INDEX "idx_bonus_config_active" ON "public"."bonus_config" USING "btree" ("effective_from") WHERE ("effective_to" IS NULL);



CREATE INDEX "idx_bonus_log_employee_month" ON "public"."employee_bonus_log" USING "btree" ("employee_id", "bonus_month" DESC);



CREATE INDEX "idx_customers_last_order_at" ON "public"."customers" USING "btree" ("last_order_at" DESC NULLS LAST);



CREATE INDEX "idx_customers_lower_name" ON "public"."customers" USING "btree" ("lower"(TRIM(BOTH FROM "name")));



CREATE INDEX "idx_customers_phone" ON "public"."customers" USING "btree" ("phone");



CREATE INDEX "idx_customers_total_orders" ON "public"."customers" USING "btree" ("total_orders" DESC);



CREATE INDEX "idx_customers_total_spent" ON "public"."customers" USING "btree" ("total_spent" DESC);



CREATE UNIQUE INDEX "idx_customers_unique_normalized_identity" ON "public"."customers" USING "btree" ("lower"("regexp_replace"("name", '[^a-zA-Z0-9\u1000-\u109F]'::"text", ''::"text", 'g'::"text")), COALESCE("lower"("delivery_address"), ''::"text"));



CREATE INDEX "idx_daily_cash_date" ON "public"."daily_cash" USING "btree" ("date" DESC);



CREATE INDEX "idx_daily_expenses_category" ON "public"."daily_expenses" USING "btree" ("category");



CREATE INDEX "idx_daily_expenses_date" ON "public"."daily_expenses" USING "btree" ("date" DESC);



CREATE INDEX "idx_daily_expenses_paid_by" ON "public"."daily_expenses" USING "btree" ("paid_by");



CREATE INDEX "idx_delivery_trips_employee_created" ON "public"."delivery_trips" USING "btree" ("employee_id", "created_at");



CREATE INDEX "idx_employee_absences_employee_date" ON "public"."employee_absences" USING "btree" ("employee_id", "absence_date");



CREATE INDEX "idx_inventory_items_stock" ON "public"."inventory_items" USING "btree" ("quantity", "threshold");



CREATE INDEX "idx_inventory_stock_audits_date" ON "public"."inventory_stock_audits" USING "btree" ("audit_date");



CREATE INDEX "idx_item_unit_conversions_item" ON "public"."item_unit_conversions" USING "btree" ("inventory_item_id");



CREATE INDEX "idx_kitchen_prep_logs_date" ON "public"."kitchen_prep_logs" USING "btree" ("log_date");



CREATE INDEX "idx_market_list_added_at" ON "public"."market_list" USING "btree" ("added_at" DESC);



CREATE INDEX "idx_market_list_is_ordered" ON "public"."market_list" USING "btree" ("is_ordered");



CREATE INDEX "idx_market_list_vendor" ON "public"."market_list" USING "btree" ("vendor_id");



CREATE INDEX "idx_menu_item_extras_extra_item_id" ON "public"."menu_item_extras" USING "btree" ("extra_item_id");



CREATE INDEX "idx_menu_item_extras_menu_item_id" ON "public"."menu_item_extras" USING "btree" ("menu_item_id");



CREATE INDEX "idx_menu_items_aliases" ON "public"."menu_items" USING "gin" ("aliases");



CREATE INDEX "idx_menu_items_category" ON "public"."menu_items" USING "btree" ("category");



CREATE INDEX "idx_menu_items_created_at" ON "public"."menu_items" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_menu_items_is_active" ON "public"."menu_items" USING "btree" ("is_active");



CREATE INDEX "idx_menu_items_is_regular" ON "public"."menu_items" USING "btree" ("is_regular");



CREATE INDEX "idx_menu_items_quick_note_ids" ON "public"."menu_items" USING "gin" ("quick_note_ids");



CREATE INDEX "idx_monthly_overheads_month" ON "public"."monthly_overheads" USING "btree" ("month" DESC);



CREATE INDEX "idx_monthly_sales_date" ON "public"."monthly_sales" USING "btree" ("sale_date" DESC);



CREATE INDEX "idx_monthly_sales_item_date" ON "public"."monthly_sales" USING "btree" ("menu_item_id", "sale_date" DESC);



CREATE INDEX "idx_monthly_sales_timestamp" ON "public"."monthly_sales" USING "btree" ("sale_timestamp" DESC);



CREATE INDEX "idx_order_requests_session" ON "public"."order_requests" USING "btree" ("session_token");



CREATE INDEX "idx_order_requests_status" ON "public"."order_requests" USING "btree" ("status");



CREATE INDEX "idx_order_requests_stock_status" ON "public"."order_requests" USING "btree" ("stock_status");



CREATE INDEX "idx_orders_created_at" ON "public"."orders" USING "btree" ("created_at");



CREATE INDEX "idx_orders_customer_id" ON "public"."orders" USING "btree" ("customer_id");



CREATE INDEX "idx_orders_delivery_trip_id" ON "public"."orders" USING "btree" ("delivery_trip_id");



CREATE INDEX "idx_orders_order_number" ON "public"."orders" USING "btree" ("order_number");



CREATE INDEX "idx_orders_payment_status" ON "public"."orders" USING "btree" ("payment_status");



CREATE INDEX "idx_orders_status" ON "public"."orders" USING "btree" ("pos_order_status");



CREATE INDEX "idx_procurement_order_items_order" ON "public"."procurement_order_items" USING "btree" ("order_id");



CREATE INDEX "idx_procurement_orders_created" ON "public"."procurement_orders" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_procurement_orders_status" ON "public"."procurement_orders" USING "btree" ("status");



CREATE INDEX "idx_procurement_orders_vendor" ON "public"."procurement_orders" USING "btree" ("vendor_id");



CREATE INDEX "idx_recipe_components_inv_item" ON "public"."recipe_components" USING "btree" ("inventory_item_id");



CREATE INDEX "idx_recipe_components_parent" ON "public"."recipe_components" USING "btree" ("parent_recipe_id");



CREATE INDEX "idx_recipe_components_sub_recipe" ON "public"."recipe_components" USING "btree" ("sub_recipe_id");



CREATE INDEX "idx_recipes_menu_item" ON "public"."recipes" USING "btree" ("menu_item_id");



CREATE INDEX "idx_recipes_type" ON "public"."recipes" USING "btree" ("recipe_type");



CREATE OR REPLACE VIEW "public"."menu_items_with_extras" AS
 SELECT "mi"."id",
    "mi"."name_burmese",
    "mi"."name_english",
    "mi"."name_thai",
    "mi"."price",
    "mi"."taste_profile",
    "mi"."category",
    "mi"."image_url",
    "mi"."description",
    "mi"."sensitive_ingredients",
    "mi"."is_active",
    "mi"."is_regular",
    "mi"."is_combo",
    "mi"."combo_type",
    "mi"."combo_members",
    "mi"."combo_slots",
    "mi"."combo_note_summary",
    "mi"."is_vegan",
    "mi"."aliases",
    "mi"."requires_addon",
    "mi"."created_at",
    "jsonb_agg"("jsonb_build_object"('id', "mie"."id", 'extra_item_id', "mie"."extra_item_id", 'name_burmese', "e"."name_burmese", 'name_english', "e"."name_english", 'additional_price', "mie"."additional_price", 'max_quantity', "mie"."max_quantity", 'is_default', "mie"."is_default") ORDER BY "mie"."sort_order") FILTER (WHERE ("mie"."extra_item_id" IS NOT NULL)) AS "available_extras"
   FROM (("public"."menu_items" "mi"
     LEFT JOIN "public"."menu_item_extras" "mie" ON ((("mi"."id" = "mie"."menu_item_id") AND ("mie"."is_active" = true))))
     LEFT JOIN "public"."menu_items" "e" ON (("mie"."extra_item_id" = "e"."id")))
  GROUP BY "mi"."id";



CREATE OR REPLACE TRIGGER "orders_broadcast_trigger" AFTER INSERT OR DELETE OR UPDATE ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."orders_broadcast_changes"();



CREATE OR REPLACE TRIGGER "sanitize_customer_before_write" BEFORE INSERT OR UPDATE ON "public"."customers" FOR EACH ROW EXECUTE FUNCTION "public"."trg_sanitize_customer_before_write"();



CREATE OR REPLACE TRIGGER "set_order_number_before_insert" BEFORE INSERT ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."set_order_number"();



CREATE OR REPLACE TRIGGER "trg_order_requests_updated_at" BEFORE UPDATE ON "public"."order_requests" FOR EACH ROW EXECUTE FUNCTION "public"."update_order_requests_updated_at"();



CREATE OR REPLACE TRIGGER "trg_orders_after_recalc_customer" AFTER INSERT OR UPDATE OF "customer_id", "total_amount", "pos_order_status", "notes", "order_items" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."trg_recalc_customer_after_order"();



CREATE OR REPLACE TRIGGER "trg_orders_before_sync_customer" BEFORE INSERT OR UPDATE OF "customer_name", "customer_phone", "delivery_address", "notes" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."trg_sync_order_customer"();



CREATE OR REPLACE TRIGGER "trg_prevent_recipe_cycle" BEFORE INSERT OR UPDATE ON "public"."recipe_components" FOR EACH ROW EXECUTE FUNCTION "public"."check_recipe_cycle"();



CREATE OR REPLACE TRIGGER "update_menu_item_extras_updated_at" BEFORE UPDATE ON "public"."menu_item_extras" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."additional_income"
    ADD CONSTRAINT "additional_income_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."bonus_config"
    ADD CONSTRAINT "bonus_config_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."daily_cash"
    ADD CONSTRAINT "daily_cash_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."daily_expenses"
    ADD CONSTRAINT "daily_expenses_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."delivery_pager_jobs"
    ADD CONSTRAINT "delivery_pager_jobs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."delivery_trips"
    ADD CONSTRAINT "delivery_trips_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."employee_absences"
    ADD CONSTRAINT "employee_absences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."employee_bonus_log"
    ADD CONSTRAINT "employee_bonus_log_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inventory_items"
    ADD CONSTRAINT "inventory_items_default_vendor_id_fkey" FOREIGN KEY ("default_vendor_id") REFERENCES "public"."vendors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inventory_stock_audits"
    ADD CONSTRAINT "inventory_stock_audits_audited_by_fkey" FOREIGN KEY ("audited_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."inventory_stock_audits"
    ADD CONSTRAINT "inventory_stock_audits_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."item_unit_conversions"
    ADD CONSTRAINT "item_unit_conversions_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."item_unit_conversions"
    ADD CONSTRAINT "item_unit_conversions_unit_code_fkey" FOREIGN KEY ("unit_code") REFERENCES "public"."measurement_units"("code");



ALTER TABLE ONLY "public"."kitchen_prep_logs"
    ADD CONSTRAINT "kitchen_prep_logs_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."kitchen_prep_logs"
    ADD CONSTRAINT "kitchen_prep_logs_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."market_list"
    ADD CONSTRAINT "market_list_added_by_fkey" FOREIGN KEY ("added_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."market_list"
    ADD CONSTRAINT "market_list_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."market_list"
    ADD CONSTRAINT "market_list_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_extra_item_id_fkey" FOREIGN KEY ("extra_item_id") REFERENCES "public"."menu_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."monthly_sales"
    ADD CONSTRAINT "monthly_sales_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id");



ALTER TABLE ONLY "public"."order_requests"
    ADD CONSTRAINT "order_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_requests"
    ADD CONSTRAINT "order_requests_final_order_id_fkey" FOREIGN KEY ("final_order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_delivery_trip_id_fkey" FOREIGN KEY ("delivery_trip_id") REFERENCES "public"."delivery_trips"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_served_by_fkey" FOREIGN KEY ("served_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."procurement_order_items"
    ADD CONSTRAINT "procurement_order_items_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."procurement_order_items"
    ADD CONSTRAINT "procurement_order_items_market_list_item_id_fkey" FOREIGN KEY ("market_list_item_id") REFERENCES "public"."market_list"("id");



ALTER TABLE ONLY "public"."procurement_order_items"
    ADD CONSTRAINT "procurement_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."procurement_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."procurement_order_items"
    ADD CONSTRAINT "procurement_order_items_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."procurement_orders"
    ADD CONSTRAINT "procurement_orders_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."recipe_components"
    ADD CONSTRAINT "recipe_components_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."recipe_components"
    ADD CONSTRAINT "recipe_components_parent_recipe_id_fkey" FOREIGN KEY ("parent_recipe_id") REFERENCES "public"."recipes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."recipe_components"
    ADD CONSTRAINT "recipe_components_sub_recipe_id_fkey" FOREIGN KEY ("sub_recipe_id") REFERENCES "public"."recipes"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."recipe_components"
    ADD CONSTRAINT "recipe_components_unit_fkey" FOREIGN KEY ("unit") REFERENCES "public"."measurement_units"("code");



ALTER TABLE ONLY "public"."recipes"
    ADD CONSTRAINT "recipes_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."recipes"
    ADD CONSTRAINT "recipes_yield_unit_fkey" FOREIGN KEY ("yield_unit") REFERENCES "public"."measurement_units"("code");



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



ALTER TABLE "public"."additional_income" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."app_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bonus_config" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."daily_cash" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."daily_expenses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."employee_absences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."employee_bonus_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."employees" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inventory_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inventory_stock_audits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."item_unit_conversions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."kitchen_prep_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."market_list" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."measurement_units" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."menu_item_extras" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."menu_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."monthly_overheads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."monthly_sales" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."order_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."print_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."procurement_order_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."procurement_orders" ENABLE ROW LEVEL SECURITY;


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



ALTER TABLE "public"."quick_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."recipe_components" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."recipes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."table_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vendors" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."delivery_pager_jobs";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."order_requests";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."orders";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."print_jobs";






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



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
























GRANT ALL ON TABLE "public"."additional_income" TO "anon";
GRANT ALL ON TABLE "public"."additional_income" TO "authenticated";
GRANT ALL ON TABLE "public"."additional_income" TO "service_role";



GRANT ALL ON TABLE "public"."app_settings" TO "anon";
GRANT ALL ON TABLE "public"."app_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."app_settings" TO "service_role";



GRANT ALL ON TABLE "public"."bonus_config" TO "anon";
GRANT ALL ON TABLE "public"."bonus_config" TO "authenticated";
GRANT ALL ON TABLE "public"."bonus_config" TO "service_role";



GRANT ALL ON TABLE "public"."customers" TO "anon";
GRANT ALL ON TABLE "public"."customers" TO "authenticated";
GRANT ALL ON TABLE "public"."customers" TO "service_role";



GRANT ALL ON TABLE "public"."daily_cash" TO "anon";
GRANT ALL ON TABLE "public"."daily_cash" TO "authenticated";
GRANT ALL ON TABLE "public"."daily_cash" TO "service_role";



GRANT ALL ON TABLE "public"."daily_expenses" TO "anon";
GRANT ALL ON TABLE "public"."daily_expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."daily_expenses" TO "service_role";



GRANT ALL ON TABLE "public"."delivery_pager_jobs" TO "anon";
GRANT ALL ON TABLE "public"."delivery_pager_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."delivery_pager_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."delivery_trips" TO "anon";
GRANT ALL ON TABLE "public"."delivery_trips" TO "authenticated";
GRANT ALL ON TABLE "public"."delivery_trips" TO "service_role";



GRANT ALL ON TABLE "public"."employee_absences" TO "anon";
GRANT ALL ON TABLE "public"."employee_absences" TO "authenticated";
GRANT ALL ON TABLE "public"."employee_absences" TO "service_role";



GRANT ALL ON TABLE "public"."employee_bonus_log" TO "anon";
GRANT ALL ON TABLE "public"."employee_bonus_log" TO "authenticated";
GRANT ALL ON TABLE "public"."employee_bonus_log" TO "service_role";



GRANT ALL ON TABLE "public"."employees" TO "anon";
GRANT ALL ON TABLE "public"."employees" TO "authenticated";
GRANT ALL ON TABLE "public"."employees" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_items" TO "anon";
GRANT ALL ON TABLE "public"."inventory_items" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_items" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_stock_audits" TO "anon";
GRANT ALL ON TABLE "public"."inventory_stock_audits" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_stock_audits" TO "service_role";



GRANT ALL ON TABLE "public"."item_unit_conversions" TO "anon";
GRANT ALL ON TABLE "public"."item_unit_conversions" TO "authenticated";
GRANT ALL ON TABLE "public"."item_unit_conversions" TO "service_role";



GRANT ALL ON TABLE "public"."kitchen_prep_logs" TO "anon";
GRANT ALL ON TABLE "public"."kitchen_prep_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."kitchen_prep_logs" TO "service_role";



GRANT ALL ON TABLE "public"."market_list" TO "anon";
GRANT ALL ON TABLE "public"."market_list" TO "authenticated";
GRANT ALL ON TABLE "public"."market_list" TO "service_role";



GRANT ALL ON TABLE "public"."measurement_units" TO "anon";
GRANT ALL ON TABLE "public"."measurement_units" TO "authenticated";
GRANT ALL ON TABLE "public"."measurement_units" TO "service_role";



GRANT ALL ON TABLE "public"."menu_item_extras" TO "anon";
GRANT ALL ON TABLE "public"."menu_item_extras" TO "authenticated";
GRANT ALL ON TABLE "public"."menu_item_extras" TO "service_role";



GRANT ALL ON TABLE "public"."menu_items" TO "anon";
GRANT ALL ON TABLE "public"."menu_items" TO "authenticated";
GRANT ALL ON TABLE "public"."menu_items" TO "service_role";



GRANT ALL ON TABLE "public"."menu_items_with_extras" TO "anon";
GRANT ALL ON TABLE "public"."menu_items_with_extras" TO "authenticated";
GRANT ALL ON TABLE "public"."menu_items_with_extras" TO "service_role";



GRANT ALL ON TABLE "public"."monthly_overheads" TO "anon";
GRANT ALL ON TABLE "public"."monthly_overheads" TO "authenticated";
GRANT ALL ON TABLE "public"."monthly_overheads" TO "service_role";



GRANT ALL ON TABLE "public"."monthly_sales" TO "anon";
GRANT ALL ON TABLE "public"."monthly_sales" TO "authenticated";
GRANT ALL ON TABLE "public"."monthly_sales" TO "service_role";



GRANT ALL ON TABLE "public"."order_requests" TO "anon";
GRANT ALL ON TABLE "public"."order_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."order_requests" TO "service_role";



GRANT ALL ON TABLE "public"."orders" TO "anon";
GRANT ALL ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT ALL ON TABLE "public"."print_jobs" TO "anon";
GRANT ALL ON TABLE "public"."print_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."print_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."procurement_order_items" TO "anon";
GRANT ALL ON TABLE "public"."procurement_order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."procurement_order_items" TO "service_role";



GRANT ALL ON TABLE "public"."procurement_orders" TO "anon";
GRANT ALL ON TABLE "public"."procurement_orders" TO "authenticated";
GRANT ALL ON TABLE "public"."procurement_orders" TO "service_role";



GRANT ALL ON TABLE "public"."quick_notes" TO "anon";
GRANT ALL ON TABLE "public"."quick_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."quick_notes" TO "service_role";



GRANT ALL ON TABLE "public"."recipe_components" TO "anon";
GRANT ALL ON TABLE "public"."recipe_components" TO "authenticated";
GRANT ALL ON TABLE "public"."recipe_components" TO "service_role";



GRANT ALL ON TABLE "public"."recipes" TO "anon";
GRANT ALL ON TABLE "public"."recipes" TO "authenticated";
GRANT ALL ON TABLE "public"."recipes" TO "service_role";



GRANT ALL ON TABLE "public"."table_sessions" TO "anon";
GRANT ALL ON TABLE "public"."table_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."table_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."vendors" TO "anon";
GRANT ALL ON TABLE "public"."vendors" TO "authenticated";
GRANT ALL ON TABLE "public"."vendors" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































-- ---------------------------------------------------------------------------
-- Added by hand: production state that `db dump` leaves out (storage + cron),
-- copied from supabase/snapshots/2026-12-06-platform.sql so local replays match prod.
-- This baseline is never run on production (mark it applied there with `supabase migration repair`).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('menu_items', 'menu_items', true, 20971520, null),
  ('user_profiles', 'user_profiles', true, 20971520, null),
  ('payment-slips', 'payment-slips', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "allow-all 1xgod7k_0" on storage.objects for select to public using (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_1" on storage.objects for insert to public with check (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_2" on storage.objects for delete to public using (bucket_id = 'menu_items');
create policy "allow-all 1xgod7k_3" on storage.objects for update to public using (bucket_id = 'menu_items');
create policy "Allow anonymous uploads to payment-slips" on storage.objects for insert to anon, authenticated with check (bucket_id = 'payment-slips');
create policy "Allow anonymous update to payment-slips" on storage.objects for update to anon, authenticated using (bucket_id = 'payment-slips') with check (bucket_id = 'payment-slips');

select cron.schedule('daily-order-maintenance', '0 17 * * *', $$SELECT daily_order_maintenance();$$);
select cron.schedule('activate-menu-items-daily', '0 0 * * *', $$update public.menu_items set is_active = true where is_active = false;$$);
select cron.schedule('purge-expired-payment-slips', '0 * * * *', $$SELECT delete_expired_payment_slips();$$);
