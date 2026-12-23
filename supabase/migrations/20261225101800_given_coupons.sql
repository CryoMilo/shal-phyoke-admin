-- Stamps follow the customer, not the chat (only app orders earn them), and admins give coupons to chosen
-- customers, used only in the Order App (design 2026-12-24-customer-single-source-design.md).

create table public.customer_coupons (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers on delete cascade,
  amount numeric not null check (amount > 0 and amount <= 9999),
  note text check (char_length(note) <= 80),
  expires_on date,
  given_by text not null,
  used_order uuid references public.orders on delete set null,
  created_at timestamptz not null default now()
);
create index customer_coupons_customer_idx on public.customer_coupons (customer_id);
create index customer_coupons_used_idx on public.customer_coupons (used_order) where used_order is not null;
alter table public.customer_coupons enable row level security;
revoke all on public.customer_coupons from anon, authenticated;

alter table public.bot_orders add column given_coupon uuid references public.customer_coupons on delete set null;

-- The one rule for a given coupon: this customer's, not past its end date (Bangkok), and not used, or used on an
-- order that was really cancelled (an order combined into another still carries the discount). Its amount, or null.
-- p_paying: the request was sent with the discounted total (Pillow marks it placed before placing), so the end date no longer counts.
create function public.coupon_amount(p_coupon uuid, p_customer uuid, p_paying boolean default false) returns numeric
language sql stable security definer set search_path = '' as $$
  select c.amount from public.customer_coupons c
  where c.id = p_coupon and c.customer_id = p_customer
    and (p_paying or c.expires_on is null or c.expires_on >= (now() at time zone 'Asia/Bangkok')::date)
    and (c.used_order is null or exists (select 1 from public.orders u where u.id = c.used_order
                                         and u.pos_order_status = 'cancelled' and u.combined_into is null));
$$;

create function public.coupons_free(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'amount', c.amount, 'note', c.note, 'expires_on', c.expires_on,
                                               'given_by', c.given_by) order by c.created_at desc), '[]')
  from public.customer_coupons c
  where c.customer_id = p_customer and public.coupon_amount(c.id, p_customer) is not null;
$$;

-- A customer's stamps: their app orders that were not cancelled, from any chat they used.
create function public.stamp_status_of(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (select value from public.app_settings where key = 'order_page'),
  placed as (
    -- Each app order counts once: for the customer its chat is on now, else for the customer it was placed for
    -- (a chat moved off another customer takes its stamps along).
    select d.coupon, o.subtotal from public.bot_orders d join public.orders o on o.id = d.order_id
    where p_customer is not null and d.source = 'page' and o.pos_order_status <> 'cancelled'
      and coalesce((select c.id from public.customers c where c.messenger_psid = d.psid), o.customer_id) = p_customer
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
    'value', ((select value from s) ->> 'coupon_value')::numeric)
  from n;
$$;

-- The chat's stamps are its customer's; a chat with no customer yet has none.
create or replace function public.stamp_status(p_psid text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.stamp_status_of((select c.id from public.customers c where c.messenger_psid = p_psid));
$$;

create function public.give_coupon(p_customer uuid, p_amount numeric, p_note text, p_expires date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <> trunc(p_amount) or p_amount < 1 or p_amount > 9999 then
    raise exception 'amount' using errcode = '22023';
  end if;
  if p_expires < (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'expires' using errcode = '22023';
  end if;
  insert into public.customer_coupons (customer_id, amount, note, expires_on, given_by)
  values (p_customer, p_amount, nullif(left(trim(coalesce(p_note, '')), 80), ''), p_expires,
          coalesce(nullif(auth.jwt() -> 'app_metadata' ->> 'username', ''), split_part(auth.jwt() ->> 'email', '@', 1), 'admin'))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.customer_coupons_of(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return jsonb_build_object('given', public.coupons_free(p_customer), 'stamp', public.stamp_status_of(p_customer));
end;
$$;

revoke execute on function public.coupon_amount(uuid, uuid, boolean), public.coupons_free(uuid), public.stamp_status_of(uuid) from public, anon, authenticated;
grant execute on function public.coupon_amount(uuid, uuid, boolean), public.coupons_free(uuid), public.stamp_status_of(uuid) to service_role;
revoke execute on function public.give_coupon(uuid, numeric, text, date), public.customer_coupons_of(uuid) from public, anon;
grant execute on function public.give_coupon(uuid, numeric, text, date), public.customer_coupons_of(uuid) to authenticated, service_role;

create or replace function public.bot_place_order(p_draft uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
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
      -- A chat order carries the Facebook name, so it never renames. A name someone else has keeps the old one.
      if d.source = 'page' and nullif(regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g'), '') is not null then
        begin
          update public.customers set name = regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g')
          where id = v_customer and name is distinct from regexp_replace(trim(d.messenger_name), '\s+', ' ', 'g');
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
    delete from public.stock_holds where draft_id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token,
                            'addon_to_number', v_first);
end;
$$;

create or replace function public.draft_quote(p_draft uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.bot_orders;
begin
  select * into d from public.bot_orders where id = p_draft;
  if d.id is null or jsonb_array_length(d.items) <= (select count(*) from jsonb_array_elements(d.sold_out)) then
    return null;
  end if;
  return public.quote_lines(jsonb_build_object(
    'lines', (select jsonb_agg(i.value order by i.ordinality) from jsonb_array_elements(d.items) with ordinality i
              where not d.sold_out @> to_jsonb(i.ordinality - 1)),
    'delivery_fee', coalesce(d.fee, 0),
    'discount_amount', case when d.given_coupon is not null
                              then coalesce(public.coupon_amount(d.given_coupon, (select c.id from public.customers c where c.messenger_psid = d.psid), d.status <> 'collecting'), 0)
                            when d.coupon then (select (value ->> 'coupon_value')::numeric from public.app_settings where key = 'order_page') else 0 end
                       + coalesce(d.discount, 0)));
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function public.order_page_state(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_psid text := public.order_page_psid(p_token);
  d public.bot_orders;
  v_cust public.customers;
  v_order public.orders;
  v_track text;
begin
  if v_psid is null then
    return null;
  end if;
  select * into d from public.bot_orders where psid = v_psid order by created_at desc limit 1;
  select * into v_cust from public.customers where messenger_psid = v_psid;
  if d.order_id is not null then
    select * into v_order from public.orders where id = d.order_id;
    select token into v_track from public.order_links where order_id = d.order_id;
  end if;
  return jsonb_build_object(
    'draft', case when d.id is null then null else jsonb_build_object(
      'id', d.id, 'status', d.status, 'source', d.source, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'address', d.address, 'phone', d.phone, 'fee', d.fee, 'pay', d.pay, 'coupon', d.coupon, 'given_coupon', d.given_coupon,
      'stock_done', d.stock_done, 'fee_done', d.fee_done, 'wait_started_at', d.wait_started_at, 'slip_at', d.slip_at, 'reminded_at', d.reminded_at, 'notes', d.notes,
      'stage_at', d.stage_at, 'ask_cancel', d.ask_cancel, 'extended', d.extended, 'cancel_reason', d.cancel_reason,
      -- the customer learns who cancelled only as customer / Pillow / shop, never an admin's name
      'cancelled_by', case when d.cancelled_by in ('customer', 'Pillow') then d.cancelled_by when d.cancelled_by is not null then 'shop' end,
      'slip', d.slip_url is not null, 'created_at', d.created_at,
      'hold_until', (select max(h.until) from public.stock_holds h where h.draft_id = d.id and h.until > now()),
      'held', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(s.name_burmese, m.name_burmese), 'qty', h.qty, 'until', h.until)), '[]')
               from public.stock_holds h left join public.shared_items s on h.kind = 'shared' and s.id = h.source_id
               left join public.menu_items m on h.kind = 'dish' and m.id = h.source_id
               where h.draft_id = d.id and h.until > now()),
      'order_number', v_order.order_number, 'track_token', v_track) end,
    'id', d.id,
    'quote', case when d.id is null then null else public.draft_quote(d.id) end,
    -- The linked customer's name, so a returning customer need not type it (Damian, 2026-12-23).
    'name', case when lower(trim(v_cust.name)) in ('', 'messenger customer') then null else trim(v_cust.name) end,
    'saved_place', case when v_cust.id is null then null else jsonb_build_object('address', v_cust.delivery_address, 'phone', v_cust.phone) end,
    'usual_notes', coalesce((
      select jsonb_agg(t) from (
        select p as t from public.orders o cross join lateral unnest(string_to_array(o.notes, ' · ')) p
        where o.customer_id = v_cust.id and o.created_at > now() - interval '90 days'
          and trim(p) <> '' and p <> 'COD' and p !~ '^Add to #'
          and not exists (select 1 from public.app_settings a, jsonb_array_elements(a.value -> 'ticks') k
                          where a.key = 'order_page' and k.value ->> 'my' = p)
        group by p order by max(o.created_at) desc limit 6) x), '[]'),
    'dish_notes', coalesce((
      select jsonb_object_agg(menu_item_id, notes) from (
        select l.menu_item_id, jsonb_agg(distinct trim(l.note)) as notes
        from public.order_lines l join public.orders o on o.id = l.order_id
        where o.customer_id = v_cust.id and l.kind = 'item' and l.note is not null and trim(l.note) <> ''
          and o.created_at > now() - interval '90 days'
        group by l.menu_item_id) x), '{}'),
    'ticks', coalesce((select value -> 'ticks' from public.app_settings where key = 'order_page'), '[]'),
    'stamps', public.stamp_status(v_psid),
    -- Coupons an admin gave this customer, still free to use (app only).
    'given', case when v_cust.id is null then '[]'::jsonb
                  else (select coalesce(jsonb_agg(g - 'given_by'), '[]') from jsonb_array_elements(public.coupons_free(v_cust.id)) g) end);
end;
$$;

create or replace function public.order_page_history(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_psid text := public.order_page_psid(p_token);
begin
  if v_psid is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc) from (
      select d.created_at, jsonb_build_object(
        'id', d.id,
        'order_number', o.order_number,
        'at', to_char(d.created_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI'),
        'fulfilment', d.fulfilment,
        'total', o.total_amount,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
            'menu_item_id', i.value ->> 'menu_item_id',
            'quantity', (i.value ->> 'quantity')::int,
            'note', i.value ->> 'note',
            'extras', coalesce((select jsonb_agg(jsonb_build_object('menu_item_id', e ->> 'menu_item_id', 'quantity', coalesce((e ->> 'quantity')::int, 1)))
                                from jsonb_array_elements(coalesce(i.value -> 'extras', '[]')) e), '[]'),
            'choices', coalesce((select jsonb_agg(jsonb_build_object('step_id', c ->> 'step_id', 'menu_item_id', c ->> 'menu_item_id'))
                                 from jsonb_array_elements(coalesce(i.value -> 'choices', '[]')) c), '[]'),
            'name', i.value ->> 'name',
            'english', i.value ->> 'english') order by i.ordinality)
          from jsonb_array_elements(d.items) with ordinality i
          where not coalesce(d.sold_out, '[]') @> to_jsonb(i.ordinality - 1)), '[]')) as j
      from public.bot_orders d
      join public.orders o on o.id = d.order_id
      where d.status in ('placed', 'delivered') and o.pos_order_status <> 'cancelled'
        and (d.psid = v_psid or o.customer_id = (select c.id from public.customers c where c.messenger_psid = v_psid))
      order by d.created_at desc
      limit 20) x), '[]');
end;
$$;

-- A merge keeps the merged customer's given coupons (body from 20261222100500, one line added).
create or replace function public.link_messenger(p_customer uuid, p_psid text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dup public.customers%rowtype;
  v_name text;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer) then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;

  if p_psid is null then
    update public.customers set messenger_psid = null, messenger_name = null, updated_at = now() where id = p_customer;
    return;
  end if;

  select * into v_dup from public.customers where messenger_psid = p_psid and id <> p_customer;
  v_name := coalesce(v_dup.messenger_name,
    (select b.messenger_name from public.bot_orders b where b.psid = p_psid and b.messenger_name is not null order by b.created_at desc limit 1));

  if v_dup.id is not null then
    -- Merging deletes a customer, which only admins may do (customers: admin delete).
    if not (select public.is_admin()) then
      raise exception 'Only an admin can merge customers' using errcode = '42501';
    end if;
    update public.orders set customer_id = p_customer where customer_id = v_dup.id;
    update public.customer_coupons set customer_id = p_customer where customer_id = v_dup.id; -- not lost to the delete
    delete from public.customers where id = v_dup.id;
  end if;

  update public.customers set messenger_psid = p_psid, messenger_name = v_name, updated_at = now() where id = p_customer;
  perform public.recalculate_customer_metrics(p_customer); -- totals, and the address of the latest order
end;
$$;
