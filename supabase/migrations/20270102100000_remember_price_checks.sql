-- A price check wrote a trial order and rolled it back on every refresh of a waiting customer's page and of the request list.
-- The food price of a cart is now remembered, and worked out again only when the cart or a dish in it changes.
-- Fee, coupon and discount are still added live, and a real order is still priced from scratch.

-- Unlogged: nothing here needs to survive a crash, so it adds nothing to the write-ahead log.
create unlogged table public.quote_cache (
  key text primary key,
  food jsonb not null,
  made_at timestamptz not null default now()
);
alter table public.quote_cache enable row level security;
revoke all on public.quote_cache from public, anon, authenticated, service_role;

-- The cart and every menu row its price can depend on, as one fingerprint. Whole rows, so a new column can't be forgotten.
create function public.quote_key(p_lines jsonb, p_approved boolean)
 returns text
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with dish as (select distinct (l ->> 'menu_item_id')::uuid as id from jsonb_array_elements(p_lines) l),
  ex as (select e.* from public.menu_item_extras e where e.menu_item_id in (select id from dish)),
  st as (select s.* from public.combo_steps s where s.combo_id in (select id from dish)),
  op as (select o.* from public.combo_step_options o where o.step_id in (select id from st)),
  it as (select m.* from public.menu_items m where m.id in (
    select id from dish union select extra_item_id from ex union select menu_item_id from op))
  select md5(concat_ws('|', p_lines, p_approved,
    (select string_agg(it::text, ',' order by it.id) from it),
    (select string_agg(ex::text, ',' order by ex::text) from ex),
    (select string_agg(st::text, ',' order by st.id) from st),
    (select string_agg(op::text, ',' order by op::text) from op)));
$function$;
revoke execute on function public.quote_key(jsonb, boolean) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.quote_lines(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := gen_random_uuid();
  v_approved boolean := coalesce((p ->> 'approved')::boolean, false);
  v_key text;
  v_food jsonb;
  v_out jsonb;
  v_sub numeric(10,2);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_disc numeric(10,2);
begin
  if jsonb_typeof(p -> 'lines') = 'array' then
    v_key := public.quote_key(p -> 'lines', v_approved);
    select food into v_food from public.quote_cache where key = v_key;
  end if;
  if v_food is null then
    begin
      insert into public.orders (id, order_number, client_request_id, order_type, payment_status, created_by_name)
      values (v_id, 'quote-' || v_id, v_id, 'takeaway', 'unpaid', 'quote');
      perform public.write_order_lines(v_id, jsonb_build_object('lines', p -> 'lines', 'delivery_fee', 0), v_approved);
      select subtotal into v_sub from public.orders where id = v_id;
      select coalesce(jsonb_agg(jsonb_build_object(
               'index', l.position - 1, 'menu_item_id', l.menu_item_id, 'name_burmese', l.name_burmese, 'name_english', l.name_english,
               'quantity', l.quantity, 'unit_price', l.unit_price, 'note', l.note,
               'line_total', l.line_total + coalesce((select sum(c.line_total) from public.order_lines c where c.parent_line_id = l.id), 0),
               'extras', coalesce((select jsonb_agg(jsonb_build_object('name_burmese', c.name_burmese, 'name_english', c.name_english,
                                     'quantity', c.quantity, 'price', c.unit_price, 'kind', c.kind) order by c.position)
                                   from public.order_lines c where c.parent_line_id = l.id), '[]'::jsonb))
             order by l.position), '[]'::jsonb)
      into v_out
      from public.order_lines l where l.order_id = v_id and l.parent_line_id is null;
      raise exception using errcode = 'QT001';
    exception when sqlstate 'QT001' then
      null; -- rolled back; the numbers stay in the variables
    end;
    v_food := jsonb_build_object('lines', v_out, 'subtotal', v_sub);
    -- Keep it only if the menu did not change meanwhile. The try-lock: two pages with one cart never wait for each other.
    if public.quote_key(p -> 'lines', v_approved) = v_key and pg_try_advisory_xact_lock(hashtextextended(v_key, 0)) then
      insert into public.quote_cache (key, food) values (v_key, v_food) on conflict do nothing;
    end if;
  end if;
  v_sub := (v_food ->> 'subtotal')::numeric;
  v_disc := least(coalesce((p ->> 'discount_amount')::numeric, 0), v_sub);
  return v_food || jsonb_build_object('discount', v_disc, 'delivery_fee', v_fee, 'total', v_sub - v_disc + v_fee);
end;
$function$;

-- Every night at 03:35 Bangkok, prices older than 2 days go.
select cron.schedule('purge-old-price-checks', '35 20 * * *', $$delete from public.quote_cache where made_at < now() - interval '2 days'$$);
