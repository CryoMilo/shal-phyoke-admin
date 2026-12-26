-- Coupons take a fixed amount or a percent off the food, never the delivery fee (Damian, 2026-12-26).
-- app_settings.order_page.coupon_percent: true makes the stamp card's coupon_value a percent.

alter table public.customer_coupons add column percent boolean not null default false,
  add constraint customer_coupons_percent_check check (not percent or amount <= 100);
-- The percent of the coupon an order used, kept with coupon_value when it is placed; null for a fixed one.
alter table public.bot_orders add column coupon_percent numeric;

-- The one rule for what a coupon takes off: whole baht, never more than the food.
create function public.coupon_off(p_amount numeric, p_percent boolean, p_food numeric) returns numeric
language sql immutable set search_path = '' as $$
  -- No coupon is null here, and least() skips nulls: without the coalesce it would take off all the food.
  select least(p_food, coalesce(case when p_percent then round(p_food * p_amount / 100) else p_amount end, 0));
$$;
revoke execute on function public.coupon_off(numeric, boolean, numeric) from public, anon, authenticated;
grant execute on function public.coupon_off(numeric, boolean, numeric) to service_role;

CREATE OR REPLACE FUNCTION public.coupons_free(p_customer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'amount', c.amount, 'percent', c.percent, 'note', c.note, 'expires_on', c.expires_on,
                                               'given_by', c.given_by) order by c.created_at desc), '[]')
  from public.customer_coupons c
  where c.customer_id = p_customer and public.coupon_amount(c.id, p_customer) is not null;
$function$;

CREATE OR REPLACE FUNCTION public.stamp_status_of(p_customer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with s as (select value from public.app_settings where key = 'order_page'),
  placed as (
    -- Each app order counts once: for the customer its chat is on now, else for the customer it was placed for
    -- (a chat moved off another customer takes its stamps along).
    -- Combined orders each keep their own food amount, so what is left over never adds up across orders, and a
    -- coupon used on one stays used. They count until the order holding them all is cancelled.
    select d.coupon, greatest(0, coalesce((b.source_before ->> 'subtotal')::numeric, o.subtotal)
             - coalesce((select sum((x.source_before ->> 'subtotal')::numeric) from public.order_combines x where x.target_id = o.id), 0)) as subtotal
    from public.bot_orders d join public.orders o on o.id = d.order_id
    left join public.order_combines b on b.source_id = o.id
    where p_customer is not null and d.source = 'page'
      and coalesce((select c.id from public.customers c where c.messenger_psid = d.psid), o.customer_id) = p_customer
      and (with recursive up as (
             select o.pos_order_status, o.combined_into
             union all
             select t.pos_order_status, t.combined_into from up join public.orders t on t.id = up.combined_into)
           select pos_order_status <> 'cancelled' from up where combined_into is null)
  ),
  n as (
    select coalesce(sum(floor(p.subtotal / ((select value from s) ->> 'stamp_per')::numeric)), 0)::int as stamps,
           count(*) filter (where p.coupon)::int as used
    from placed p
  )
  select jsonb_build_object(
    'stamps', n.stamps,
    'card', n.stamps % ((select value from s) ->> 'coupon_stamps')::int,
    'coupons', n.stamps / ((select value from s) ->> 'coupon_stamps')::int - n.used,
    'used', n.used,
    'per', ((select value from s) ->> 'coupon_stamps')::int,
    'value', ((select value from s) ->> 'coupon_value')::numeric,
    'percent', coalesce(((select value from s) ->> 'coupon_percent')::boolean, false))
  from n;
$function$;

-- One function, so a page still open from before the update keeps working without the type.
drop function public.give_coupon(uuid, numeric, text, date);
CREATE OR REPLACE FUNCTION public.give_coupon(p_customer uuid, p_amount numeric, p_note text, p_expires date, p_percent boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <> trunc(p_amount) or p_amount < 1 or p_amount > (case when p_percent then 100 else 9999 end) then
    raise exception 'amount' using errcode = '22023';
  end if;
  if p_expires < (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'expires' using errcode = '22023';
  end if;
  insert into public.customer_coupons (customer_id, amount, percent, note, expires_on, given_by)
  values (p_customer, p_amount, coalesce(p_percent, false), nullif(left(trim(coalesce(p_note, '')), 80), ''), p_expires,
          coalesce(nullif(auth.jwt() -> 'app_metadata' ->> 'username', ''), split_part(auth.jwt() ->> 'email', '@', 1), 'admin'))
  returning id into v_id;
  return v_id;
end;
$function$;
revoke execute on function public.give_coupon(uuid, numeric, text, date, boolean) from public, anon;
grant execute on function public.give_coupon(uuid, numeric, text, date, boolean) to authenticated, service_role;

-- Kept when the order is made, so a later change of the setting or of the order's coupon never rewrites it.
create or replace function public.keep_coupon_value() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_amount numeric;
  v_percent boolean;
begin
  if new.given_coupon is not null then
    select c.amount, c.percent into v_amount, v_percent from public.customer_coupons c where c.id = new.given_coupon;
  else
    select (s.value ->> 'coupon_value')::numeric, coalesce((s.value ->> 'coupon_percent')::boolean, false) into v_amount, v_percent
    from public.app_settings s where s.key = 'order_page';
  end if;
  new.coupon_value := public.coupon_off(coalesce(v_amount, 0), coalesce(v_percent, false), (select o.subtotal from public.orders o where o.id = new.order_id));
  new.coupon_percent := case when v_percent then v_amount end;
  return new;
end $$;

-- The coupon in use plus the admin's discount, off the food. Once the order is made its own kept value counts:
-- a used coupon is no longer free, and the placed screen went back to the full price.
-- discount_percent: only when the whole discount is that percent.
create or replace function public.draft_quote(p_draft uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.bot_orders;
  q jsonb;
  v_food numeric;
  v_amount numeric := 0;
  v_percent boolean := false;
  v_off numeric;
begin
  select * into d from public.bot_orders where id = p_draft;
  if d.id is null or jsonb_array_length(d.items) <= (select count(*) from jsonb_array_elements(d.sold_out)) then
    return null;
  end if;
  q := public.quote_lines(jsonb_build_object(
    'lines', (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
              where not d.sold_out @> to_jsonb(i.ordinality - 1)),
    'delivery_fee', coalesce(d.fee, 0)));
  v_food := (q ->> 'subtotal')::numeric;
  if d.coupon_value is not null then
    v_off := d.coupon_value;
    v_percent := d.coupon_percent is not null;
    v_amount := d.coupon_percent;
  else
    if d.given_coupon is not null then
      select c.amount, c.percent into v_amount, v_percent from public.customer_coupons c
      where c.id = d.given_coupon
        and public.coupon_amount(c.id, (select k.id from public.customers k where k.messenger_psid = d.psid), d.status <> 'collecting') is not null;
    elsif d.coupon then
      select (s.value ->> 'coupon_value')::numeric, coalesce((s.value ->> 'coupon_percent')::boolean, false) into v_amount, v_percent
      from public.app_settings s where s.key = 'order_page';
    end if;
    v_off := public.coupon_off(coalesce(v_amount, 0), coalesce(v_percent, false), v_food);
  end if;
  v_off := least(v_food, v_off + coalesce(d.discount, 0));
  return q || jsonb_build_object('discount', v_off, 'total', v_food - v_off + (q ->> 'delivery_fee')::numeric,
    'discount_percent', case when v_percent and v_off > 0 and v_off = round(v_food * v_amount / 100) then v_amount end);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end $$;

CREATE OR REPLACE FUNCTION public.bot_place_order(p_draft uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.bot_orders;
  v_customer uuid;
  v_order public.orders;
  v_token text;
  v_first text;
  v_note text;
  v_lines jsonb;
  v_fee numeric;
  v_n int;
  v_gift public.customer_coupons;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  select order_number into v_first from public.orders where id = d.addon_to;

  if d.order_id is null then
    select id into v_customer from public.customers where messenger_psid = d.psid;
    if v_customer is null then
      begin
        insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
        values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'), nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
        returning id into v_customer;
      exception when unique_violation then
        -- Someone else already has this name and address (two "Aye Aye"s at Rich Park): "Aye Aye #2", "#3" (2026-12-24).
        for v_n in 2..9 loop
          begin
            insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
            values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' #' || v_n, nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
            returning id into v_customer;
            exit;
          exception when unique_violation then null;
          end;
        end loop;
        -- shortcut: a tenth namesake at one address falls back to the chat's last 4, fine until that ever happens.
        if v_customer is null then
          insert into public.customers (name, phone, delivery_address, messenger_psid, messenger_name)
          values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' ' || right(d.psid, 4), nullif(trim(d.phone), ''), nullif(trim(d.address), ''), d.psid, d.messenger_name)
          returning id into v_customer;
        end if;
      end;
    else
      if nullif(trim(d.phone), '') is not null then
        update public.customers set phone = trim(d.phone) where id = v_customer and coalesce(phone, '') = '';
      end if;
      -- An Order App order carries the name the customer saw or edited: keep the linked customer in step.
      -- A chat order carries the Facebook name, so it never renames. A name someone else has keeps the old one,
      -- and so does a name an admin chose to keep when merging.
      if d.source = 'page' and nullif(regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g'), '') is not null then
        begin
          update public.customers set name = regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g')
          where id = v_customer and not name_kept and name is distinct from regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g');
        exception when unique_violation then null;
        end;
      end if;
    end if;

    -- One coupon per order, only while the customer still has it (one placing at a time per customer).
    if d.coupon or d.given_coupon is not null then
      perform pg_advisory_xact_lock(hashtext('coupon:' || v_customer));
      if d.given_coupon is not null then
        select * into v_gift from public.customer_coupons c
        where c.id = d.given_coupon and public.coupon_amount(c.id, v_customer, d.status <> 'collecting') is not null;
        update public.bot_orders set coupon = false, given_coupon = v_gift.id where id = d.id returning * into d;
      elsif coalesce((public.stamp_status_of(v_customer) ->> 'coupons')::int, 0) < 1 then
        update public.bot_orders set coupon = false where id = d.id returning * into d;
      end if;
    end if;

    insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method, created_by_name)
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'pickup' end::public.order_type,
            case when d.pay = 'cod' then 'unpaid' else 'paid' end::public.payment_status,
            case when d.pay = 'cod' then null else 'qr' end::public.payment_method,
            case when d.source = 'page' then 'Pillow' else 'Messenger bot' end)
    on conflict (client_request_id) do nothing
    returning * into v_order;
    if v_order.id is null then
      select * into v_order from public.orders where client_request_id = d.id;
    else
      perform public.apply_order_fields(v_order.id, jsonb_build_object(
        'customer', jsonb_build_object('id', v_customer,
          'name', coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'),
          'phone', nullif(trim(d.phone), ''),
          'delivery_address', case when d.fulfilment = 'delivery' then d.address end)));
      -- Lines the shop marked sold out stay off the order.
      v_lines := (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
                  where not d.sold_out @> to_jsonb(i.ordinality - 1));
      v_fee := case when d.addon_to is not null then 0 else coalesce(d.fee, 0) end;
      perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee));
      if d.coupon or v_gift.id is not null or coalesce(d.discount, 0) > 0 then
        -- The coupon plus the admin's discount on the request, never more than the food.
        select * into v_order from public.orders where id = v_order.id;
        perform public.write_order_lines(v_order.id, jsonb_build_object('lines', v_lines, 'delivery_fee', v_fee,
          'discount_amount', least(v_order.subtotal,
            case when d.coupon then (select public.coupon_off((s.value ->> 'coupon_value')::numeric, coalesce((s.value ->> 'coupon_percent')::boolean, false), v_order.subtotal)
                                    from public.app_settings s where s.key = 'order_page')
                 else coalesce(public.coupon_off(v_gift.amount, v_gift.percent, v_order.subtotal), 0) end
            + coalesce(d.discount, 0))));
      end if;
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end,
                                         case when d.coupon then 'Stamp coupon' end,
                                         case when v_gift.id is not null then 'Coupon ' || case when v_gift.percent then v_gift.amount || '%' else '฿' || trim(to_char(v_gift.amount, 'FM999990.##')) end end,
                                         case when coalesce(d.discount, 0) > 0 then 'Discount ฿' || trim(to_char(d.discount, 'FM999990.##')) end,
                                         nullif(trim(d.notes), '')), '');
      if v_note is not null then
        update public.orders set notes = v_note where id = v_order.id returning * into v_order;
      end if;
      if v_gift.id is not null then
        update public.customer_coupons set used_order = v_order.id where id = v_gift.id;
      end if;
      perform public.enqueue_kitchen_ticket(v_order.id, false);
    end if;
    update public.bot_orders set order_id = v_order.id, status = 'placed', updated_at = now() where id = d.id;
    -- Kept from the old batch and paid while a new one cooks: it is that old food, so it must not come off the new batch.
    update public.stock_moves m set at = x.held_at
    from (select mm.id, min(h.created_at) as held_at
          from public.stock_moves mm
          cross join lateral public.stock_sources(mm.menu_item_id) ss
          join public.shared_items s on ss.kind = 'shared' and s.id = ss.source_id
          join public.stock_holds h on h.draft_id = d.id and h.kind = 'shared' and h.source_id = s.id and h.old_batch
          where mm.order_id = v_order.id group by mm.id) x
    where m.id = x.id;
    delete from public.stock_holds where draft_id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token,
                            'addon_to_number', v_first);
end;
$function$;

-- The coupon's percent for the status page, only while the discount is exactly that.
CREATE OR REPLACE FUNCTION public.get_order_status(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order uuid;
  o public.orders;
  v_rider text;
  v_building text;
begin
  if p_token is null or length(p_token) <> 32 then
    return null;
  end if;
  select order_id into v_order from public.order_links where token = p_token;
  if v_order is null then
    return null;
  end if;
  select * into o from public.orders where id = v_order;
  for i in 1..5 loop
    exit when o.combined_into is null;
    select * into o from public.orders where id = o.combined_into;
  end loop;
  -- A cancelled (or refunded) order's link ends at once; a done order's 2 hours later; any link after 24 hours.
  if o.pos_order_status = 'cancelled'
     or (o.closed_at is not null and o.closed_at < now() - interval '2 hours')
     or (o.closed_at is null and o.created_at < now() - interval '24 hours') then
    return jsonb_build_object('state', 'expired');
  end if;
  select e.name into v_rider from public.delivery_trips t join public.employees e on e.id = t.employee_id
  where t.id = o.delivery_trip_id;
  select building_info into v_building from public.customers where id = o.customer_id;
  return jsonb_build_object(
    'state', 'open',
    'order_number', o.order_number, 'order_type', o.order_type, 'status', o.pos_order_status,
    'payment_status', o.payment_status, 'payment_method', o.payment_method,
    'subtotal', o.subtotal, 'discount_amount', o.discount_amount,
    'discount_percent', (select b.coupon_percent from public.bot_orders b where b.order_id = o.id and o.discount_amount > 0
                           and o.discount_amount = round(o.subtotal * b.coupon_percent / 100) limit 1), 'delivery_fee', o.delivery_fee,
    'total_amount', o.total_amount, 'delivery_address', o.delivery_address,
    'building_info', v_building, 'provider', o.delivery_provider, 'ride_link', o.ride_link,
    'proof_path', o.proof_path, 'rider', v_rider, 'created_at', o.created_at, 'ready_at', o.ready_at,
    'out_for_delivery_at', o.out_for_delivery_at, 'closed_at', o.closed_at, 'delivered_at', o.delivered_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'parent_line_id', l.parent_line_id, 'kind', l.kind,
                'position', l.position, 'quantity', l.quantity, 'line_total', l.line_total,
                'name_burmese', l.name_burmese, 'name_english', l.name_english, 'note', l.note) order by l.position), '[]')
              from public.order_lines l where l.order_id = o.id),
    -- What this order waits for: items cooking now that it was ordered from after the cooking started.
    'cooking', case when o.pos_order_status = 'pending' then
      (select coalesce(jsonb_agg(jsonb_build_object('name', s.name_burmese, 'name_english', s.name_english, 'until', s.cook_until) order by s.cook_until), '[]')
       from public.shared_items s
       where s.counted and s.cook_until is not null
         and (select sum(m.qty) from public.stock_moves m
              join public.orders mo on mo.id = m.order_id and (mo.id = o.id or mo.combined_into = o.id)
              join public.menu_item_shared_items l on l.menu_item_id = m.menu_item_id and l.shared_item_id = s.id
              where m.at >= s.cook_at) > 0)
      else '[]'::jsonb end,
    -- The kitchen queue for the cooking estimate, in the shape the POS's waiting-time maths reads. No customer data.
    'kitchen', case when o.pos_order_status = 'pending' then
      (select coalesce(jsonb_agg(jsonb_build_object('pos_order_status', k.pos_order_status, 'created_at', k.created_at,
          'order_lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', kl.kind, 'quantity', kl.quantity,
              'name_burmese', kl.name_burmese, 'name_english', kl.name_english,
              'menu_items', jsonb_build_object('category', m.category))), '[]')
            from public.order_lines kl left join public.menu_items m on m.id = kl.menu_item_id where kl.order_id = k.id))), '[]')
       from public.orders k where k.pos_order_status = 'pending' and k.created_at > now() - interval '25 minutes')
    end);
end;
$function$;
