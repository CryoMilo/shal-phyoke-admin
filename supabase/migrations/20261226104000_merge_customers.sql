-- One customer per person: two names are merged, never just linked (approved mockup, Damian, 2026-12-25).
alter table public.customers
  add column other_names text,                        -- names from before a merge, joined with ' · ': search and POS orders still find them
  add column name_kept boolean not null default false; -- an admin kept this name over the Order App's: app orders don't rename it

-- Pairs an admin said are two people.
create table public.customer_not_same (
  a uuid not null references public.customers (id) on delete cascade,
  b uuid not null references public.customers (id) on delete cascade,
  primary key (a, b),
  check (a < b)
);
create index customer_not_same_b_idx on public.customer_not_same (b);
alter table public.customer_not_same enable row level security; -- no policies: only the functions below use it
revoke all on public.customer_not_same from public, anon, authenticated;

-- p_list plus one name, each once, without the name in use.
create function public.names_with(p_list text, p_add text, p_current text) returns text
language sql immutable set search_path to '' as $$
  select string_agg(n, ' · ' order by i) from (
    select distinct on (lower(n)) n, i
    from unnest(string_to_array(p_list, ' · ') || array[regexp_replace(trim(replace(p_add, '·', ' ')), '\s+', ' ', 'g')]) with ordinality u(n, i)
    where n <> '' and lower(n) is distinct from lower(regexp_replace(trim(p_current), '\s+', ' ', 'g'))
    order by lower(n), i) x;
$$;

-- Same letters: case, spaces and dots don't count (as idx_customers_unique_normalized_identity).
create function public.name_key(p_name text) returns text
language sql immutable set search_path to '' as $$
  select nullif(lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9\u1000-\u109F]', '', 'g')), '');
$$;

-- Merges two saved customers into one and returns its id. p_name: the one whose name stays.
create function public.merge_customers(p_a uuid, p_b uuid, p_name uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  s public.customers; -- stays
  o public.customers; -- goes
  l public.customers; -- ordered last
  e public.customers; -- the other of the two
  v_name text;
  v_lost text;
begin
  if not (select public.is_admin()) then
    raise exception 'Only an admin can merge customers' using errcode = '42501';
  end if;
  perform 1 from public.customers where id in (p_a, p_b) order by id for update;
  select * into s from public.customers where id in (p_a, p_b) order by (messenger_psid is null), (id <> p_a) limit 1;
  select * into o from public.customers where id in (p_a, p_b) and id <> s.id;
  if s.id is null or o.id is null then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;
  if p_name is null or p_name not in (s.id, o.id) then
    raise exception 'pick one of the two names' using errcode = '22023';
  end if;
  if o.messenger_psid is not null then
    raise exception 'both_messenger' using errcode = 'P0001';
  end if;
  if coalesce(o.last_order_at, '-infinity') > coalesce(s.last_order_at, '-infinity') then l := o; e := s; else l := s; e := o; end if;
  v_name := case when p_name = s.id then s.name else o.name end;
  v_lost := case when p_name = s.id then o.name else s.name end;

  -- Out of the way first: each moved order updates the address, which must not clash with a second row of the same name.
  update public.customers set name = 'Merging ' || id where id = o.id;
  update public.orders set customer_id = s.id where customer_id = o.id;
  update public.customer_coupons set customer_id = s.id where customer_id = o.id; -- not lost to the delete
  -- Requests that list the merged name as a possible match: point at the one that stays, or stop asking.
  update public.bot_orders b set
    matches = m.ids, match_done = coalesce(b.match_done, false) or cardinality(m.ids) = 0
  from (select d.id, case when s.messenger_psid is not null then array_remove(d.matches, o.id)
                          when s.id = any(d.matches) then array_remove(d.matches, o.id)
                          else array_replace(d.matches, o.id, s.id) end as ids
        from public.bot_orders d where o.id = any(d.matches)) m
  where b.id = m.id;
  delete from public.customers where id = o.id;

  update public.customers set
    name = v_name,
    other_names = public.names_with(concat_ws(' · ', s.other_names, o.other_names), v_lost, v_name),
    name_kept = case when p_name = s.id then s.name_kept else s.messenger_psid is not null or o.name_kept end,
    phone = case when s.messenger_psid is not null then coalesce(nullif(s.phone, ''), o.phone) else coalesce(nullif(l.phone, ''), e.phone) end,
    delivery_address = coalesce(nullif(l.delivery_address, ''), e.delivery_address),
    building_info = coalesce(nullif(l.building_info, ''), e.building_info),
    default_notes = coalesce(nullif(l.default_notes, ''), e.default_notes),
    last_delivery_fee = coalesce(l.last_delivery_fee, e.last_delivery_fee)
  where id = s.id;
  perform public.recalculate_customer_metrics(s.id);
  return s.id;
exception when unique_violation then
  raise exception 'name_taken' using errcode = 'P0001';
end;
$$;

-- Puts a chat that has no customer yet on a saved one. p_keep_old: their saved name stays, else the app's.
create function public.attach_chat(p_customer uuid, p_psid text, p_app_name text, p_keep_old boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare
  c public.customers;
  v_app text := nullif(regexp_replace(trim(p_app_name), '\s+', ' ', 'g'), '');
  v_name text;
  v_constraint text;
begin
  select * into c from public.customers where id = p_customer for update;
  if c.id is null then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;
  if c.messenger_psid is not null and c.messenger_psid <> p_psid then
    raise exception 'taken' using errcode = 'P0001';
  end if;
  v_name := case when p_keep_old then c.name else coalesce(v_app, c.name) end;
  update public.customers set messenger_psid = p_psid, messenger_name = coalesce(v_app, messenger_name),
    name = v_name, name_kept = p_keep_old,
    other_names = public.names_with(other_names, case when p_keep_old then v_app else c.name end, v_name)
  where id = c.id;
exception when unique_violation then
  get stacked diagnostics v_constraint = constraint_name;
  raise exception '%', case when v_constraint = 'customers_messenger_psid_key' then 'taken' else 'name_taken' end using errcode = 'P0001';
end;
$$;

-- A chat goes on a customer; a customer the chat already has is merged in. p_psid null unlinks (a wrong person).
drop function public.link_messenger(uuid, text);
create function public.link_messenger(p_customer uuid, p_psid text, p_keep_old boolean default false) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_own uuid;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer) then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;
  if p_psid is null then
    update public.customers set messenger_psid = null, messenger_name = null, name_kept = false where id = p_customer;
    return;
  end if;
  select id into v_own from public.customers where messenger_psid = p_psid;
  if v_own = p_customer then
    return;
  elsif v_own is not null then
    perform public.merge_customers(v_own, p_customer, case when p_keep_old then p_customer else v_own end);
  else
    perform public.attach_chat(p_customer, p_psid,
      (select b.messenger_name from public.bot_orders b where b.psid = p_psid and b.messenger_name is not null order by b.created_at desc limit 1), p_keep_old);
  end if;
end;
$$;

drop function public.match_decide(uuid, uuid);
create function public.match_decide(p_draft uuid, p_customer uuid, p_keep_old boolean default false) returns void
language plpgsql security definer set search_path to '' as $$
declare
  d public.bot_orders;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  if p_customer is not null then
    if not (p_customer = any(d.matches)) then
      raise exception 'not_a_match' using errcode = '22023';
    end if;
    perform public.attach_chat(p_customer, d.psid, d.messenger_name, p_keep_old);
  end if;
  update public.bot_orders set match_done = true, updated_at = now() where id = d.id;
end;
$$;

-- Who a first app order may be: two of the same phone, name (also an old one) and place.
-- One alone is not enough: the app's customer types all three, and a merge shows them the saved history.
create or replace function public.customer_matches(p_name text, p_address text, p_phone text) returns uuid[]
language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(x.id order by x.same_phone desc, x.last_order_at desc nulls last), '{}') from (
    select c.id, c.last_order_at, k.same_phone from public.customers c
    cross join lateral (select
      length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 8
        and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g') as same_phone,
      public.name_key(p_name) is not null and (public.name_key(c.name) = public.name_key(p_name)
        or exists (select 1 from unnest(string_to_array(c.other_names, ' · ')) n where public.name_key(n) = public.name_key(p_name))) as same_name,
      coalesce(nullif(lower(trim(split_part(c.delivery_address, ',', 1))), '') = nullif(lower(trim(split_part(p_address, ',', 1))), ''), false) as same_place) k
    where c.messenger_psid is null and k.same_phone::int + k.same_name::int + k.same_place::int >= 2
    order by k.same_phone desc, c.last_order_at desc nulls last
    limit 3) x;
$$;

-- Pairs that may be one person: the same name or phone. The Messenger one comes first.
create function public.customer_lookalikes() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return coalesce((
    with k as (
      select c.id, public.name_key(c.name) as nm, nullif(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), '') as ph,
             c.messenger_psid is not null as chat, c.last_order_at,
             jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'delivery_address', c.delivery_address, 'building_info', c.building_info,
               'default_notes', c.default_notes, 'total_orders', c.total_orders, 'total_spent', c.total_spent, 'last_order_at', c.last_order_at,
               'last_delivery_fee', c.last_delivery_fee, 'messenger_psid', c.messenger_psid, 'messenger_name', c.messenger_name, 'other_names', c.other_names) as j
      from public.customers c),
    pairs as (
      select a.id as x, b.id as y from k a join k b on a.nm = b.nm and a.id < b.id
      union
      select a.id, b.id from k a join k b on a.ph = b.ph and length(a.ph) >= 8 and a.id < b.id)
    select jsonb_agg(case when b.chat and not a.chat then jsonb_build_object('a', b.j, 'b', a.j) else jsonb_build_object('a', a.j, 'b', b.j) end
                     order by greatest(a.last_order_at, b.last_order_at) desc nulls last)
    from pairs p join k a on a.id = p.x join k b on b.id = p.y
    where not (a.chat and b.chat) and not exists (select 1 from public.customer_not_same n where n.a = p.x and n.b = p.y)), '[]');
end;
$$;

create function public.customers_not_same(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  insert into public.customer_not_same (a, b) values (least(p_a, p_b), greatest(p_a, p_b)) on conflict do nothing;
end;
$$;

revoke execute on function public.names_with(text, text, text), public.name_key(text), public.attach_chat(uuid, text, text, boolean),
  public.match_decide(uuid, uuid, boolean), public.merge_customers(uuid, uuid, uuid), public.link_messenger(uuid, text, boolean),
  public.customer_lookalikes(), public.customers_not_same(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_customers(uuid, uuid, uuid), public.link_messenger(uuid, text, boolean),
  public.customer_lookalikes(), public.customers_not_same(uuid, uuid) to authenticated, service_role;
grant execute on function public.match_decide(uuid, uuid, boolean) to service_role;

-- An app order never replaces a kept name. The name it replaces is not remembered: app names are typed by the
-- customer, so only a merge by an admin may add an old name that POS orders match on. Only the rename changed.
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
            case when d.coupon then (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page') else coalesce(v_gift.amount, 0) end
            + coalesce(d.discount, 0))));
      end if;
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end,
                                         case when d.coupon then 'Stamp coupon' end,
                                         case when v_gift.id is not null then 'Coupon ฿' || trim(to_char(v_gift.amount, 'FM999990.##')) end,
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

-- A POS order under an old name finds the merged customer. Only that step is new.
CREATE OR REPLACE FUNCTION public.trg_sync_order_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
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

        -- Then a name they had before a merge (2026-12-25)
        IF v_customer_id IS NULL AND v_clean_name != '' THEN
            SELECT CASE WHEN count(*) = 1 THEN (array_agg(id))[1] END INTO v_customer_id -- two people with that old name: neither
            FROM public.customers
            WHERE other_names IS NOT NULL
              AND lower(v_clean_name) = ANY (string_to_array(lower(other_names), ' · '));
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
$function$;

-- Search also reads the old names.
CREATE OR REPLACE FUNCTION public.search_customers(p_query text, p_limit integer DEFAULT 8)
 RETURNS TABLE(id uuid, name text, phone text, delivery_address text, default_notes text, total_orders integer, building_info text, last_delivery_fee numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select c.id, c.name, c.phone, c.delivery_address, c.default_notes, c.total_orders, c.building_info,
         c.last_delivery_fee
  from public.customers c
  where p_query is null or trim(p_query) = ''
     or c.name ilike '%' || trim(p_query) || '%'
     or c.phone ilike '%' || trim(p_query) || '%'
     or c.building_info ilike '%' || trim(p_query) || '%'
     or c.other_names ilike '%' || trim(p_query) || '%'
  order by case
             when lower(c.name) = lower(trim(p_query)) then 1
             when lower(c.name) like lower(trim(p_query)) || '%' then 2
             when c.phone like trim(p_query) || '%' then 3
             else 4
           end,
           c.total_orders desc, c.name asc
  limit p_limit
$function$;

-- The sheet shows the merge result, so both customers come with their totals.
CREATE OR REPLACE FUNCTION public.order_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'status', d.status, 'messenger_name', d.messenger_name, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'fee_done', d.fee_done,
      'fee_needed', d.fulfilment = 'delivery' and d.fee_done is not true, 'stock_done', d.stock_done,
      'asks', d.asks, 'count_with', d.count_with, 'count_at', d.count_at, 'stage_at', d.stage_at,
      'reminded_at', d.reminded_at, 'ask_cancel', d.ask_cancel, 'extended', d.extended, 'pay', d.pay,
      'slip_url', d.slip_url, 'coupon', d.coupon, 'discount', d.discount,
      'psid', d.psid, 'nudged_at', d.nudged_at,
      -- Old customers this chat may be (mockup M1): open until an admin links one or picks New customer.
      'match_open', d.match_done = false,
      'matches', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'address', c.delivery_address,
                                   'phone', c.phone, 'delivery_address', c.delivery_address, 'default_notes', c.default_notes,
                                   'total_orders', c.total_orders, 'total_spent', c.total_spent, 'other_names', c.other_names, 'messenger_psid', c.messenger_psid,
                                   'orders', c.total_orders, 'last_order_at', c.last_order_at) order by x.n)
                           from unnest(d.matches) with ordinality x(id, n) join public.customers c on c.id = x.id), '[]'),
      -- The customer this Messenger is on, for the sheet's link row (mockup L1–L3).
      'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'delivery_address', c.delivery_address, 'default_notes', c.default_notes,
                                   'total_orders', c.total_orders, 'total_spent', c.total_spent, 'other_names', c.other_names, 'messenger_psid', c.messenger_psid,
                                   'orders', c.total_orders, 'last_order_at', c.last_order_at)
                   from public.customers c where c.messenger_psid = d.psid limit 1), 'notes', d.notes, 'cancel_reason', d.cancel_reason, 'cancelled_by', d.cancelled_by,
      'approved_by', d.approved_by, 'quote', public.draft_quote(d.id), 'updated_at', d.updated_at,
      -- Items cooking now that this request needs, for the sheet's "Waits for the new batch".
      'cooking', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'qty', c.qty, 'until', c.until) order by c.until), '[]')
        from (select s.name_burmese as name, s.cook_until as until, sum(u.qty * ss.uses)::int as qty
              from jsonb_array_elements(d.items) with ordinality i(it, n)
              cross join lateral (
                select (it ->> 'menu_item_id')::uuid as id, (it ->> 'quantity')::int as qty
                union all select (e ->> 'menu_item_id')::uuid, (it ->> 'quantity')::int * (e ->> 'quantity')::int from jsonb_array_elements(coalesce(it -> 'extras', '[]')) e
                union all select (c ->> 'menu_item_id')::uuid, (it ->> 'quantity')::int from jsonb_array_elements(coalesce(it -> 'choices', '[]')) c) u
              cross join lateral public.stock_sources(u.id) ss
              join public.shared_items s on ss.kind = 'shared' and s.id = ss.source_id and s.cook_until is not null
              where not d.sold_out @> to_jsonb(i.n - 1)
              group by s.id) c),
      -- Each line as an order card shows it: extras and set choices by name, the line's note and total.
      'lines', (select coalesce(jsonb_agg(jsonb_build_object(
          'quantity', (it ->> 'quantity')::int, 'name', it ->> 'name', 'note', it ->> 'note',
          'total', (it ->> 'price')::numeric * (it ->> 'quantity')::int,
          'extras', coalesce((select jsonb_agg(m.name_burmese || case when (e.value ->> 'quantity')::int > 1 then ' x' || (e.value ->> 'quantity') else '' end order by e.ordinality)
            from jsonb_array_elements(coalesce(it -> 'extras', '[]')) with ordinality e join public.menu_items m on m.id = (e.value ->> 'menu_item_id')::uuid), '[]'),
          'members', coalesce((select jsonb_agg(m.name_burmese order by c.ordinality)
            from jsonb_array_elements(coalesce(it -> 'choices', '[]')) with ordinality c join public.menu_items m on m.id = (c.value ->> 'menu_item_id')::uuid), '[]'))
          order by i.ordinality), '[]')
        from jsonb_array_elements(d.items) with ordinality i(it, ordinality)
        where not d.sold_out @> to_jsonb(i.ordinality - 1)))
      order by d.created_at desc)
    from public.bot_orders d
    where d.source = 'page'
      and (d.status in ('approval_wait', 'pay_wait', 'slip_wait')
           or (d.status in ('cancelled', 'expired') and d.updated_at > now() - interval '2 minutes'))), '[]');
end;
$function$;
