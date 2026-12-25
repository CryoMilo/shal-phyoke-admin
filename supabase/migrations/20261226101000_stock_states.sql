-- Counted and cooked-again items (design docs/overhaul/2026-12-25-stock-check-design.md): two switches per shared item, what
-- state it is in, the answers from the Stock Check card, and food kept for an app order only once it is approved.

alter table public.shared_items
  add column counted boolean not null default false,
  add column refill boolean not null default false,
  add column cook_at timestamptz,      -- when the new batch was started
  add column cook_until timestamptz,   -- when it should be ready
  add column no_more boolean not null default false,
  add column asked_at timestamptz,     -- when the shop was asked ("Ran out" or "Ready"), for the card's clock
  add column sounded int not null default 0;
alter table public.stock_holds
  add column created_at timestamptz not null default now(),
  add column old_batch boolean not null default false; -- kept before the batch now cooking or on sale: not part of its count

-- Not counted any more: nothing of the count stays behind.
create function public.shared_items_uncount() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.stock_count := null; new.stock_set_at := null; new.cook_at := null; new.cook_until := null;
  new.no_more := false; new.asked_at := null; new.sounded := 0;
  return new;
end;
$$;
create trigger shared_items_uncount before update on public.shared_items
  for each row when (old.counted and not new.counted) execute function public.shared_items_uncount();

-- What a dish draws on: its counted shared items, or the dish itself when it has none and is checked for stock.
create or replace function public.stock_sources(p_menu_item uuid)
returns table (kind text, source_id uuid, uses int)
language sql stable security definer set search_path = '' as $$
  select 'shared', l.shared_item_id, l.uses
  from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id and s.counted
  where l.menu_item_id = p_menu_item
  union all
  select 'dish', m.id, 1 from public.menu_items m
  where m.id = p_menu_item and m.requires_stock_check
    and not exists (select 1 from public.menu_item_shared_items l where l.menu_item_id = m.id);
$$;

-- One row per counted source. p_draft sees its own kept food as still available.
-- state: ok; out (0, cooked again, not answered yet); cooking (until cook_until, or overdue); done (0 for the day).
drop function public.stock_left(uuid);
create function public.stock_left(p_draft uuid default null)
returns table (kind text, source_id uuid, name text, count int, "left" int, held_until timestamptz, state text, cook_until timestamptz, kept int)
language sql stable security definer set search_path = '' as $$
  with src as (
    select 'shared'::text as kind, s.id, s.name_burmese as name, s.stock_count, s.stock_set_at, s.refill and not s.no_more as again, s.cook_until
    from public.shared_items s where s.counted and s.stock_count is not null
    union all
    select 'dish', m.id, m.name_burmese, m.stock_count, m.stock_set_at, false, null from public.menu_items m where m.stock_count is not null
  ),
  held as (
    select h.kind, h.source_id, max(h.until) as until, sum(h.qty)::int as kept,
           coalesce(sum(h.qty) filter (where h.draft_id is distinct from p_draft), 0)::int as others
    from public.stock_holds h where h.until > now() and not h.old_batch group by 1, 2
  ),
  calc as (
    select src.*, h.until, coalesce(h.kept, 0) as kept,
      case when src.cook_until is not null then 0
           else greatest(0, src.stock_count - public.stock_sold(src.kind, src.id, src.stock_set_at) - coalesce(h.others, 0)) end as n
    from src left join held h on h.kind = src.kind and h.source_id = src.id
  )
  select c.kind, c.id, c.name, c.stock_count, c.n::int, c.until,
    case when c.cook_until is not null then 'cooking' when c.n > 0 then 'ok' when c.again then 'out' else 'done' end,
    c.cook_until, c.kept
  from calc c;
$$;

-- The shop speaker: once when an item runs out or its time is up, then each minute, 3 in all. The card stays until answered.
-- Runs after every order and each minute; it must never stop an order, so its own trouble is only logged.
create function public.stock_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_open boolean;
  v_play boolean := false;
begin
  for r in
    select s.id, s.asked_at, s.sounded, l.state, l.cook_until
    from public.shared_items s left join public.stock_left(null) l on l.kind = 'shared' and l.source_id = s.id
    where s.counted order by s.id
  loop
    v_open := coalesce(r.state = 'out' or (r.state = 'cooking' and r.cook_until <= now()), false);
    if not v_open then
      if r.asked_at is not null then
        update public.shared_items set asked_at = null, sounded = 0 where id = r.id;
      end if;
    elsif r.asked_at is null then
      update public.shared_items set asked_at = now(), sounded = 1 where id = r.id;
      v_play := true;
    elsif r.sounded < 3 and now() >= r.asked_at + make_interval(mins => r.sounded) then
      update public.shared_items set sounded = sounded + 1 where id = r.id;
      v_play := true;
    end if;
  end loop;
  if v_play then
    perform public.shop_sound('stock_check', 'Stock check');
  end if;
exception when others then
  raise warning 'stock_tick: %', sqlerrm;
end;
$$;

-- Set (or clear, with null) how many are left. While a batch cooks, the count is that batch: what was ordered since it was
-- started comes off it.
drop function public.set_stock(text, uuid, int, uuid, int);
create function public.set_stock(p_kind text, p_id uuid, p_count int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and public.jwt_role() not in ('staff', 'admin') then
    raise exception 'only staff and admins set stock' using errcode = '42501';
  end if;
  if p_kind = 'shared' then
    -- Counting the whole shelf, not a new batch: food kept from an older batch is in the count again.
    update public.stock_holds h set old_batch = false
    from public.shared_items s where s.id = p_id and s.cook_at is null and h.kind = 'shared' and h.source_id = p_id and h.old_batch;
    update public.shared_items
    set stock_count = p_count, stock_set_at = case when p_count is null then null else coalesce(cook_at, now()) end,
        cook_at = null, cook_until = null, no_more = false, asked_at = null, sounded = 0, updated_at = now()
    where id = p_id;
  elsif p_kind = 'dish' then
    update public.menu_items set stock_count = p_count, stock_set_at = case when p_count is null then null else now() end where id = p_id;
  else
    raise exception 'unknown stock kind %', p_kind using errcode = 'P0001';
  end if;
  perform public.stock_tick();
end;
$$;

-- An answer from the Stock Check card (or Menu management: 'set'). False: someone answered first.
create function public.stock_answer(p_id uuid, p_action text, p_n int default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
begin
  perform 1 from public.shared_items where id = p_id and counted for update;
  if not found then
    return false;
  end if;
  select state into v_state from public.stock_left(null) where kind = 'shared' and source_id = p_id;
  if p_action = 'cook' then
    if p_n is null or p_n not in (5, 10, 15, 20, 30, 45, 60) then
      raise exception 'not a cooking time: %', p_n using errcode = 'P0001';
    end if;
    if v_state is distinct from 'out' then return false; end if;
    update public.shared_items set cook_at = now(), cook_until = now() + make_interval(mins => p_n), asked_at = null, sounded = 0, updated_at = now() where id = p_id;
    update public.stock_holds set old_batch = true where kind = 'shared' and source_id = p_id;
  elsif p_action = 'done' then
    if v_state is distinct from 'out' then return false; end if;
    update public.shared_items set no_more = true, asked_at = null, sounded = 0, updated_at = now() where id = p_id;
  elsif p_action = 'more' then
    if v_state is distinct from 'cooking' then return false; end if;
    update public.shared_items set cook_until = greatest(cook_until, now()) + interval '5 minutes', asked_at = null, sounded = 0, updated_at = now() where id = p_id;
  elsif p_action = 'ready' then
    if v_state is distinct from 'cooking' then return false; end if;
    update public.shared_items set cook_until = least(cook_until, now()), updated_at = now() where id = p_id;
  elsif p_action = 'count' then
    if p_n is null then
      raise exception 'a count is a number' using errcode = 'P0001';
    end if;
    if v_state in ('ok', 'done') then return false; end if;
    perform public.set_stock('shared', p_id, p_n);
  elsif p_action = 'set' then
    perform public.set_stock('shared', p_id, p_n);
  else
    raise exception 'unknown answer %', p_action using errcode = 'P0001';
  end if;
  perform public.stock_tick();
  return true;
end;
$$;

-- Approve: check and keep in one step. The rows are locked, so of two orders for the last ones exactly one gets them.
-- Returns [] when kept, or what is short with nothing kept. A cooking item is kept from the batch to come; an uncounted one isn't kept.
drop function public.keep_holds(uuid, jsonb, int);
create function public.hold_stock(p_draft uuid, p_needs jsonb, p_minutes int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_short jsonb;
begin
  perform 1 from public.shared_items where id in (select (n ->> 'source_id')::uuid from jsonb_array_elements(coalesce(p_needs, '[]')) n where n ->> 'kind' = 'shared') order by id for update;
  -- no key: an order being saved holds its dishes' keys, and a plain update lock could deadlock with it.
  perform 1 from public.menu_items where id in (select (n ->> 'source_id')::uuid from jsonb_array_elements(coalesce(p_needs, '[]')) n where n ->> 'kind' = 'dish') order by id for no key update;
  select coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'source_id', l.source_id, 'name', l.name, 'need', (n ->> 'qty')::int, 'left', l."left")), '[]')
  into v_short
  from jsonb_array_elements(coalesce(p_needs, '[]')) n
  join public.stock_left(p_draft) l on l.kind = n ->> 'kind' and l.source_id = (n ->> 'source_id')::uuid
  where l.state <> 'cooking' and (n ->> 'qty')::int > l."left";
  if v_short <> '[]' then
    return v_short;
  end if;
  delete from public.stock_holds where draft_id = p_draft;
  insert into public.stock_holds (kind, source_id, draft_id, qty, until)
  select l.kind, l.source_id, p_draft, (n ->> 'qty')::int, now() + make_interval(mins => p_minutes)
  from jsonb_array_elements(coalesce(p_needs, '[]')) n
  join public.stock_left(p_draft) l on l.kind = n ->> 'kind' and l.source_id = (n ->> 'source_id')::uuid
  where (n ->> 'qty')::int > 0;
  perform public.stock_tick();
  return '[]';
end;
$$;

revoke execute on function public.stock_left(uuid), public.set_stock(text, uuid, int), public.stock_answer(uuid, text, int), public.hold_stock(uuid, jsonb, int),
  public.stock_tick(), public.shared_items_uncount() from public, anon, authenticated;
grant execute on function public.stock_left(uuid), public.set_stock(text, uuid, int) to authenticated, service_role;
grant execute on function public.stock_answer(uuid, text, int), public.hold_stock(uuid, jsonb, int) to service_role;

-- As before, plus the speaker check at the end: a sale can take the last one.
CREATE OR REPLACE FUNCTION public.write_order_lines(p_order_id uuid, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  p_lines jsonb := p -> 'lines';
  v_discount numeric(10,2) := coalesce((p ->> 'discount_amount')::numeric, 0);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_line jsonb;
  v_extra jsonb;
  v_choices jsonb;
  v_pos int := 0;
  v_child_pos int;
  v_item public.menu_items;
  v_extra_item public.menu_items;
  v_extra_id uuid;
  v_extra_price numeric(10,2);
  v_qty int;
  v_extra_qty int;
  v_parent_id uuid;
  v_subtotal numeric(10,2);
  v_text text;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'an order needs at least one line' using errcode = 'P0001';
  end if;

  -- The stock ledger gets the old lines as minus and the new ones as plus, so only the difference counts.
  perform public.log_stock_moves(p_order_id, -1);
  delete from public.order_lines where order_id = p_order_id;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_pos := v_pos + 1;
    v_qty := (v_line ->> 'quantity')::int;
    if v_qty is null or v_qty <= 0 then
      raise exception 'quantity must be at least 1' using errcode = 'P0001';
    end if;
    select * into v_item from public.menu_items where id = (v_line ->> 'menu_item_id')::uuid;
    if v_item.id is null or not coalesce(v_item.is_active, false) or v_item.archived_at is not null then
      raise exception 'item not available: %', coalesce(v_item.name_english, v_line ->> 'menu_item_id')
        using errcode = 'P0001';
    end if;

    insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total,
                                    name_burmese, name_english, note)
    values (p_order_id, 'item', v_pos, v_item.id, v_qty, v_item.price, v_item.price * v_qty,
            v_item.name_burmese, v_item.name_english, nullif(trim(v_line ->> 'note'), ''))
    returning id into v_parent_id;

    v_child_pos := 0;
    for v_extra in select value from jsonb_array_elements(coalesce(v_line -> 'extras', '[]'::jsonb)) loop
      v_child_pos := v_child_pos + 1;
      v_extra_qty := (v_extra ->> 'quantity')::int;
      if v_extra_qty is null or v_extra_qty <= 0 then
        raise exception 'quantity must be at least 1' using errcode = 'P0001';
      end if;
      v_extra_id := null;
      select x.id, e.additional_price into v_extra_id, v_extra_price
      from public.menu_items x
      join public.menu_item_extras e on e.extra_item_id = x.id and e.menu_item_id = v_item.id and e.is_active
      where x.id = (v_extra ->> 'menu_item_id')::uuid and coalesce(x.is_active, false) and x.archived_at is null;
      if v_extra_id is null then
        raise exception 'extra not available for %', v_item.name_english using errcode = 'P0001';
      end if;
      select * into v_extra_item from public.menu_items where id = v_extra_id;
      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english)
      values (p_order_id, v_parent_id, 'extra', v_child_pos, v_extra_item.id, v_extra_qty, v_extra_price,
              v_extra_price * v_extra_qty * v_qty, v_extra_item.name_burmese, v_extra_item.name_english);
    end loop;

    if v_item.is_combo then
      v_choices := v_line -> 'choices';
      if jsonb_typeof(v_choices) is distinct from 'array' or jsonb_array_length(v_choices) = 0 then
        -- Defaults: each step's available default options (a one-option step needs no default flag).
        select coalesce(jsonb_agg(jsonb_build_object('step_id', s.id, 'menu_item_id', o.menu_item_id)
                                  order by s.position, o.position), '[]'::jsonb)
        into v_choices
        from public.combo_steps s
        cross join lateral (
          select o.menu_item_id, o.position
          from public.combo_step_options o join public.menu_items m on m.id = o.menu_item_id
          where o.step_id = s.id and coalesce(m.is_active, false) and m.archived_at is null
            and (o.is_default or (select count(*) from public.combo_step_options a where a.step_id = s.id) = 1)
          order by o.position
          limit s.max_pick
        ) o
        where s.combo_id = v_item.id;
      end if;

      -- Every pick is an option of a step of this combo, once.
      if exists (
           select 1 from jsonb_array_elements(v_choices) c
           where not exists (
             select 1 from public.combo_step_options o join public.combo_steps s on s.id = o.step_id
             where s.combo_id = v_item.id and s.id::text = c.value ->> 'step_id'
               and o.menu_item_id::text = c.value ->> 'menu_item_id'))
         or (select count(*) from jsonb_array_elements(v_choices))
            <> (select count(distinct (c.value ->> 'step_id', c.value ->> 'menu_item_id'))
                from jsonb_array_elements(v_choices) c) then
        raise exception 'This combo changed. Pick again.' using errcode = 'P0001';
      end if;

      -- A picked dish that is sold out or archived.
      select coalesce(nullif(m.name_english, ''), m.name_burmese) into v_text
      from jsonb_array_elements(v_choices) c
      join public.menu_items m on m.id::text = c.value ->> 'menu_item_id'
      where not coalesce(m.is_active, false) or m.archived_at is not null
      limit 1;
      if v_text is not null then
        raise exception 'item not available: %', v_text using errcode = 'P0001';
      end if;

      -- Each step's number of picks.
      select s.label into v_text
      from public.combo_steps s
      where s.combo_id = v_item.id
        and (select count(*) from jsonb_array_elements(v_choices) c where c.value ->> 'step_id' = s.id::text)
            not between s.min_pick and s.max_pick
      order by s.position
      limit 1;
      if v_text is not null then
        raise exception 'Pick the right number of dishes for %', v_text using errcode = 'P0001';
      end if;

      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english, note, combo_step_id)
      select p_order_id, v_parent_id, 'combo_member',
             v_child_pos + row_number() over (order by s.position, o.position),
             m.id, o.quantity, o.extra_price, o.extra_price * v_qty, m.name_burmese, m.name_english,
             nullif(trim(c.value ->> 'note'), ''), s.id
      from jsonb_array_elements(v_choices) c
      join public.combo_steps s on s.id::text = c.value ->> 'step_id'
      join public.combo_step_options o on o.step_id = s.id and o.menu_item_id::text = c.value ->> 'menu_item_id'
      join public.menu_items m on m.id = o.menu_item_id;
    end if;
  end loop;

  perform public.log_stock_moves(p_order_id, 1);

  select coalesce(sum(line_total), 0) into v_subtotal from public.order_lines where order_id = p_order_id;
  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'discount must be between 0 and the subtotal (%)', v_subtotal using errcode = 'P0001';
  end if;
  if v_fee < 0 then
    raise exception 'delivery fee cannot be negative' using errcode = 'P0001';
  end if;
  update public.orders
  set subtotal = v_subtotal,
      discount_amount = v_discount,
      delivery_fee = v_fee,
      total_amount = v_subtotal - v_discount + v_fee
  where id = p_order_id;
  perform public.apply_discount_shares(p_order_id);
  perform public.stock_tick();
end;
$function$
;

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
$function$
;

select cron.schedule('stock-tick', '* * * * *', 'select public.stock_tick()');

-- 00:00 UTC = 07:00 Bangkok. Same job name, so this replaces the command.
select cron.schedule('activate-menu-items-daily', '0 0 * * *', $$
  update public.menu_items set is_active = true where is_active = false and archived_at is null;
  update public.shared_items set in_stock = true, updated_at = now() where not in_stock;
  update public.menu_items set stock_count = null, stock_set_at = null where stock_count is not null;
  update public.shared_items set stock_count = null, stock_set_at = null, cook_at = null, cook_until = null, no_more = false, asked_at = null, sounded = 0
    where stock_count is not null or cook_at is not null or no_more or asked_at is not null;
  delete from public.stock_holds;
  delete from public.stock_moves where at < now() - interval '2 days';
$$);
