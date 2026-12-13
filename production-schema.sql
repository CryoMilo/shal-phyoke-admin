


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


CREATE OR REPLACE FUNCTION "public"."can_use"("module" "text") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select public.is_staff()
      or (public.jwt_role() = 'device'
          and coalesce(auth.jwt() -> 'app_metadata' -> 'allowed_modules', '[]'::jsonb) ? module)
$$;


ALTER FUNCTION "public"."can_use"("module" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_customer_dashboard_overview"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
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
    SET "search_path" TO ''
    AS $$
  select public.jwt_role() = 'admin'
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_shop"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select public.jwt_role() in ('staff', 'admin', 'device')
$$;


ALTER FUNCTION "public"."is_shop"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_staff"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select public.jwt_role() in ('staff', 'admin')
$$;


ALTER FUNCTION "public"."is_staff"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."jwt_role"() RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select case
    when coalesce((auth.jwt() -> 'app_metadata' ->> 'must_change_pin')::boolean, false) then ''
    else coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
  end
$$;


ALTER FUNCTION "public"."jwt_role"() OWNER TO "postgres";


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
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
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
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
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


CREATE OR REPLACE FUNCTION "public"."revoke_user_sessions"("target" "uuid") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  delete from auth.sessions where user_id = target
$$;


ALTER FUNCTION "public"."revoke_user_sessions"("target" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer DEFAULT 8) RETURNS TABLE("id" "uuid", "name" "text", "phone" "text", "delivery_address" "text", "default_notes" "text", "total_orders" integer, "building_info" "text")
    LANGUAGE "plpgsql" STABLE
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


CREATE OR REPLACE FUNCTION "public"."shop_account_attempt"("account_id" "uuid") RETURNS integer
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  update public.shop_accounts a
     set failed_attempts = a.failed_attempts + 1
   where a.id = account_id
     and (a.locked_until is null or a.locked_until <= now())
     and a.failed_attempts < 5
  returning a.failed_attempts
$$;


ALTER FUNCTION "public"."shop_account_attempt"("account_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."shop_account_lock"("account_id" "uuid") RETURNS timestamp with time zone
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  update public.shop_accounts a
     set failed_attempts = 0, locked_until = now() + interval '15 minutes'
   where a.id = account_id
  returning a.locked_until
$$;


ALTER FUNCTION "public"."shop_account_lock"("account_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_recalc_customer_after_order"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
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
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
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


CREATE TABLE IF NOT EXISTS "public"."app_settings" (
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."app_settings" OWNER TO "postgres";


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


CREATE TABLE IF NOT EXISTS "public"."shop_accounts" (
    "id" "uuid" NOT NULL,
    "username" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "employee_id" "uuid",
    "allowed_modules" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "failed_attempts" integer DEFAULT 0 NOT NULL,
    "locked_until" timestamp with time zone,
    "last_login_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "shop_accounts_device_modules" CHECK ((("kind" = 'staff'::"text") OR (("allowed_modules" <@ ARRAY['pos'::"text", 'menu'::"text"]) AND ("cardinality"("allowed_modules") > 0)))),
    CONSTRAINT "shop_accounts_kind_check" CHECK (("kind" = ANY (ARRAY['staff'::"text", 'device'::"text"]))),
    CONSTRAINT "shop_accounts_username_check" CHECK (("username" ~ '^[a-z0-9._-]{3,20}$'::"text"))
);


ALTER TABLE "public"."shop_accounts" OWNER TO "postgres";


ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."customers"
    ADD CONSTRAINT "customers_pkey" PRIMARY KEY ("id");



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



ALTER TABLE ONLY "public"."employees"
    ADD CONSTRAINT "employees_pkey" PRIMARY KEY ("id");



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



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."print_jobs"
    ADD CONSTRAINT "print_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quick_notes"
    ADD CONSTRAINT "quick_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shop_accounts"
    ADD CONSTRAINT "shop_accounts_employee_id_key" UNIQUE ("employee_id");



ALTER TABLE ONLY "public"."shop_accounts"
    ADD CONSTRAINT "shop_accounts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shop_accounts"
    ADD CONSTRAINT "shop_accounts_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."monthly_sales"
    ADD CONSTRAINT "unique_sale_item_order_notes" UNIQUE ("order_id", "menu_item_id", "sale_timestamp", "item_notes");



CREATE INDEX "idx_customers_last_order_at" ON "public"."customers" USING "btree" ("last_order_at" DESC NULLS LAST);



CREATE INDEX "idx_customers_lower_name" ON "public"."customers" USING "btree" ("lower"(TRIM(BOTH FROM "name")));



CREATE INDEX "idx_customers_phone" ON "public"."customers" USING "btree" ("phone");



CREATE INDEX "idx_customers_total_orders" ON "public"."customers" USING "btree" ("total_orders" DESC);



CREATE INDEX "idx_customers_total_spent" ON "public"."customers" USING "btree" ("total_spent" DESC);



CREATE UNIQUE INDEX "idx_customers_unique_normalized_identity" ON "public"."customers" USING "btree" ("lower"("regexp_replace"("name", '[^a-zA-Z0-9\u1000-\u109F]'::"text", ''::"text", 'g'::"text")), COALESCE("lower"("delivery_address"), ''::"text"));



CREATE INDEX "idx_daily_expenses_category" ON "public"."daily_expenses" USING "btree" ("category");



CREATE INDEX "idx_daily_expenses_date" ON "public"."daily_expenses" USING "btree" ("date" DESC);



CREATE INDEX "idx_daily_expenses_paid_by" ON "public"."daily_expenses" USING "btree" ("paid_by");



CREATE INDEX "idx_delivery_trips_employee_created" ON "public"."delivery_trips" USING "btree" ("employee_id", "created_at");



CREATE INDEX "idx_employee_absences_employee_date" ON "public"."employee_absences" USING "btree" ("employee_id", "absence_date");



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



CREATE INDEX "idx_orders_created_at" ON "public"."orders" USING "btree" ("created_at");



CREATE INDEX "idx_orders_customer_id" ON "public"."orders" USING "btree" ("customer_id");



CREATE INDEX "idx_orders_delivery_trip_id" ON "public"."orders" USING "btree" ("delivery_trip_id");



CREATE INDEX "idx_orders_order_number" ON "public"."orders" USING "btree" ("order_number");



CREATE INDEX "idx_orders_payment_status" ON "public"."orders" USING "btree" ("payment_status");



CREATE INDEX "idx_orders_status" ON "public"."orders" USING "btree" ("pos_order_status");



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



CREATE OR REPLACE TRIGGER "trg_orders_after_recalc_customer" AFTER INSERT OR UPDATE OF "customer_id", "total_amount", "pos_order_status", "notes", "order_items" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."trg_recalc_customer_after_order"();



CREATE OR REPLACE TRIGGER "trg_orders_before_sync_customer" BEFORE INSERT OR UPDATE OF "customer_name", "customer_phone", "delivery_address", "notes" ON "public"."orders" FOR EACH ROW EXECUTE FUNCTION "public"."trg_sync_order_customer"();



CREATE OR REPLACE TRIGGER "update_menu_item_extras_updated_at" BEFORE UPDATE ON "public"."menu_item_extras" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."daily_expenses"
    ADD CONSTRAINT "daily_expenses_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."delivery_pager_jobs"
    ADD CONSTRAINT "delivery_pager_jobs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."delivery_trips"
    ADD CONSTRAINT "delivery_trips_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."employee_absences"
    ADD CONSTRAINT "employee_absences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_extra_item_id_fkey" FOREIGN KEY ("extra_item_id") REFERENCES "public"."menu_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."menu_item_extras"
    ADD CONSTRAINT "menu_item_extras_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."monthly_sales"
    ADD CONSTRAINT "monthly_sales_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_items"("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_delivery_trip_id_fkey" FOREIGN KEY ("delivery_trip_id") REFERENCES "public"."delivery_trips"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_served_by_fkey" FOREIGN KEY ("served_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."shop_accounts"
    ADD CONSTRAINT "shop_accounts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."shop_accounts"
    ADD CONSTRAINT "shop_accounts_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE "public"."app_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "app_settings: admin all" ON "public"."app_settings" TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "app_settings: shop select" ON "public"."app_settings" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_shop"() AS "is_shop"));



ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "customers: admin delete" ON "public"."customers" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "customers: pos insert" ON "public"."customers" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "customers: pos select" ON "public"."customers" FOR SELECT TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "customers: pos update" ON "public"."customers" FOR UPDATE TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."daily_expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "daily_expenses: staff all" ON "public"."daily_expenses" TO "authenticated" USING (( SELECT "public"."is_staff"() AS "is_staff")) WITH CHECK (( SELECT "public"."is_staff"() AS "is_staff"));



ALTER TABLE "public"."delivery_pager_jobs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "delivery_pager_jobs: pos insert" ON "public"."delivery_pager_jobs" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "delivery_pager_jobs: pos select" ON "public"."delivery_pager_jobs" FOR SELECT TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."delivery_trips" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "delivery_trips: pos all" ON "public"."delivery_trips" TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."employee_absences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "employee_absences: admin all" ON "public"."employee_absences" TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "employee_absences: staff insert" ON "public"."employee_absences" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_staff"() AS "is_staff"));



CREATE POLICY "employee_absences: staff select" ON "public"."employee_absences" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_staff"() AS "is_staff"));



ALTER TABLE "public"."employees" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "employees: admin all" ON "public"."employees" TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "employees: pos select" ON "public"."employees" FOR SELECT TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."menu_item_extras" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "menu_item_extras: menu write" ON "public"."menu_item_extras" TO "authenticated" USING (( SELECT "public"."can_use"('menu'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('menu'::"text") AS "can_use"));



CREATE POLICY "menu_item_extras: shop select" ON "public"."menu_item_extras" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_shop"() AS "is_shop"));



ALTER TABLE "public"."menu_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "menu_items: menu write" ON "public"."menu_items" TO "authenticated" USING (( SELECT "public"."can_use"('menu'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('menu'::"text") AS "can_use"));



CREATE POLICY "menu_items: shop select" ON "public"."menu_items" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_shop"() AS "is_shop"));



ALTER TABLE "public"."monthly_overheads" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "monthly_overheads: admin all" ON "public"."monthly_overheads" TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."monthly_sales" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "monthly_sales: admin delete" ON "public"."monthly_sales" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "monthly_sales: pos insert" ON "public"."monthly_sales" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "monthly_sales: pos select" ON "public"."monthly_sales" FOR SELECT TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "monthly_sales: pos update" ON "public"."monthly_sales" FOR UPDATE TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "orders: admin delete" ON "public"."orders" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "orders: pos insert" ON "public"."orders" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "orders: pos select" ON "public"."orders" FOR SELECT TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



CREATE POLICY "orders: pos update" ON "public"."orders" FOR UPDATE TO "authenticated" USING (( SELECT "public"."can_use"('pos'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."print_jobs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "print_jobs: pos insert" ON "public"."print_jobs" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."can_use"('pos'::"text") AS "can_use"));



ALTER TABLE "public"."quick_notes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "quick_notes: menu write" ON "public"."quick_notes" TO "authenticated" USING (( SELECT "public"."can_use"('menu'::"text") AS "can_use")) WITH CHECK (( SELECT "public"."can_use"('menu'::"text") AS "can_use"));



CREATE POLICY "quick_notes: shop select" ON "public"."quick_notes" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_shop"() AS "is_shop"));



ALTER TABLE "public"."shop_accounts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "shop_accounts: admin select" ON "public"."shop_accounts" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."delivery_pager_jobs";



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











































































































































































REVOKE ALL ON FUNCTION "public"."can_use"("module" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."can_use"("module" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_use"("module" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_customer_dashboard_overview"() FROM PUBLIC;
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



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_shop"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_shop"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_shop"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_staff"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_staff"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_staff"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."jwt_role"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."jwt_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."jwt_role"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."normalize_delivery_address"("raw_addr" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."orders_broadcast_changes"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."orders_broadcast_changes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."orders_broadcast_changes"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."recalculate_customer_metrics"("p_customer_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."revoke_user_sessions"("target" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."revoke_user_sessions"("target" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_customers"("p_query" "text", "p_limit" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "postgres";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "anon";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_order_number"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."shop_account_attempt"("account_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."shop_account_attempt"("account_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."shop_account_lock"("account_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."shop_account_lock"("account_id" "uuid") TO "service_role";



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



REVOKE ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_recalc_customer_after_order"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_sanitize_customer_before_write"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."trg_sync_order_customer"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."trg_sync_order_customer"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_sync_order_customer"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_updated_at_column"() FROM PUBLIC;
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
























GRANT ALL ON TABLE "public"."app_settings" TO "anon";
GRANT ALL ON TABLE "public"."app_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."app_settings" TO "service_role";



GRANT ALL ON TABLE "public"."customers" TO "anon";
GRANT ALL ON TABLE "public"."customers" TO "authenticated";
GRANT ALL ON TABLE "public"."customers" TO "service_role";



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



GRANT ALL ON TABLE "public"."employees" TO "anon";
GRANT ALL ON TABLE "public"."employees" TO "authenticated";
GRANT ALL ON TABLE "public"."employees" TO "service_role";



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



GRANT ALL ON TABLE "public"."orders" TO "anon";
GRANT ALL ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT ALL ON TABLE "public"."print_jobs" TO "anon";
GRANT ALL ON TABLE "public"."print_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."print_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."quick_notes" TO "anon";
GRANT ALL ON TABLE "public"."quick_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."quick_notes" TO "service_role";



GRANT ALL ON TABLE "public"."shop_accounts" TO "service_role";
GRANT SELECT ON TABLE "public"."shop_accounts" TO "authenticated";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































