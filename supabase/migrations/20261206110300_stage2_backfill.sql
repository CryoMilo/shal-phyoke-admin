-- Phase 3 stage 2: order history as lines (design 5.10), and a sync trigger so pages that still
-- write the JSON (until they reload) keep their orders' lines right. Stage 3 drops the trigger,
-- the function and the JSON.

-- Old extras were stored only as a price inside the item (and their names inside the note), so they
-- can't be identified. They're counted against this one archived item, which keeps revenue exact.
insert into public.menu_items (id, name_burmese, name_english, price, category, is_active, archived_at)
values ('00000000-0000-0000-0000-0000000e0001', 'Unrecorded extra (before 2026-12)',
        'Unrecorded extra (before 2026-12)', 0, 'Extra', false, now())
on conflict (id) do nothing;

-- p_allow_placeholders: only the one-time backfill may create placeholder menu items for deleted ones.
-- The live trigger runs with owner rights on JSON a device wrote, so there an unknown item is refused.
create function public.order_lines_from_legacy(p_order_id uuid, p_allow_placeholders boolean default false) returns void
language plpgsql set search_path = '' as $$
declare
  o public.orders;
  e jsonb;
  n int;
  v_qty int;
  v_price numeric(10,2);
  v_extra numeric(10,2);
  v_item_id uuid;
  v_line_id uuid;
begin
  select * into o from public.orders where id = p_order_id;
  delete from public.order_lines where order_id = p_order_id;
  if jsonb_typeof(o.order_items) is distinct from 'array' then
    return;
  end if;

  for e, n in select value, ordinality from jsonb_array_elements(o.order_items) with ordinality loop
    v_item_id := (e ->> 'id')::uuid;
    v_qty := greatest(1, coalesce((e ->> 'quantity')::int, (e ->> 'qty')::int, 1));
    v_price := greatest(0, coalesce((e ->> 'price')::numeric, 0));
    v_extra := greatest(0, coalesce((e ->> 'extra_price')::numeric,
                                    (o.item_extra_prices ->> (e ->> 'cart_id'))::numeric, 0));

    if not p_allow_placeholders then
      if not exists (select 1 from public.menu_items where id = v_item_id) then
        raise exception 'Menu item % no longer exists. Reload the page and try again.', v_item_id;
      end if;
    end if;

    -- A line whose menu item was deleted gets an archived placeholder with that id (backfill only).
    insert into public.menu_items (id, name_burmese, name_english, price, category, is_active, archived_at)
    values (v_item_id, coalesce(nullif(e ->> 'name_burmese', ''), e ->> 'name_english', 'Item'),
            coalesce(e ->> 'name_english', e ->> 'name_burmese', 'Item'), v_price,
            case when e ->> 'category' in ('Salad', 'Rice', 'Noodles', 'Drink', 'Extra', 'Snack')
                 then (e ->> 'category')::public.menu_category else 'Rice' end,
            false, now())
    on conflict (id) do nothing;

    insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total,
                                    name_burmese, name_english, note)
    values (p_order_id, 'item', n, v_item_id, v_qty, v_price, v_price * v_qty,
            coalesce(nullif(e ->> 'name_burmese', ''), e ->> 'name_english', 'Item'), e ->> 'name_english',
            nullif(trim(coalesce(o.item_notes ->> (e ->> 'cart_id'), e ->> 'note')), ''))
    returning id into v_line_id;

    if v_extra > 0 then
      insert into public.order_lines (order_id, parent_line_id, kind, position, menu_item_id, quantity, unit_price,
                                      line_total, name_burmese, name_english)
      values (p_order_id, v_line_id, 'extra', 1, '00000000-0000-0000-0000-0000000e0001', 1, v_extra, v_extra * v_qty,
              'Unrecorded extra (before 2026-12)', 'Unrecorded extra (before 2026-12)');
    end if;
  end loop;

  perform public.apply_discount_shares(p_order_id);
end;
$$;
revoke execute on function public.order_lines_from_legacy(uuid, boolean) from public, anon, authenticated;

-- Security definer: old pages sign in as staff or devices, who can't call the conversion themselves.
create function public.orders_sync_legacy_lines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.order_lines_from_legacy(new.id);
  return null;
end;
$$;
revoke execute on function public.orders_sync_legacy_lines() from public, anon, authenticated;

-- Only orders written the old way carry JSON; create_order leaves order_items '[]'.
create trigger orders_sync_legacy_lines
  after insert or update of order_items, item_notes, item_extra_prices on public.orders
  for each row when (new.order_items <> '[]'::jsonb)
  execute function public.orders_sync_legacy_lines();

-- Backfill every existing order, in batches.
do $$
declare
  ids uuid[];
begin
  loop
    select array_agg(id) into ids from (
      select o.id from public.orders o
      where o.order_items <> '[]'::jsonb
        and not exists (select 1 from public.order_lines l where l.order_id = o.id)
      limit 2000) b;
    exit when ids is null;
    perform public.order_lines_from_legacy(x, true) from unnest(ids) x;
  end loop;
end;
$$;

-- Reconciliation: line totals must equal each order's stored subtotal. 6 orders already didn't match
-- their own items on 2026-12-06 (logged in phase3-runbook.md); any more means the backfill is wrong.
do $$
declare
  bad uuid[];
begin
  select array_agg(o.id) into bad
  from public.orders o
  join (select order_id, sum(line_total) s from public.order_lines group by 1) t on t.order_id = o.id
  where t.s <> o.subtotal;
  raise notice 'orders whose lines do not add up to the subtotal: % %', coalesce(cardinality(bad), 0), bad;
  if coalesce(cardinality(bad), 0) > 6 then
    raise exception 'backfill reconciliation failed: % orders mismatch', cardinality(bad);
  end if;
end;
$$;

-- Customer favourites read the lines instead of the JSON (design 5.6). Everything else unchanged.
create or replace function public.recalculate_customer_metrics(p_customer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_total_orders int;
  v_total_spent numeric;
  v_first_order timestamptz;
  v_last_order timestamptz;
  v_latest_address text;
  v_latest_notes text;
  v_frequent_notes jsonb;
  v_favorite_items jsonb;
begin
  if p_customer_id is null then
    return;
  end if;

  select count(*),
         coalesce(sum(case when pos_order_status = 'completed' then total_amount else 0 end), 0),
         min(created_at), max(created_at)
  into v_total_orders, v_total_spent, v_first_order, v_last_order
  from public.orders
  where customer_id = p_customer_id and pos_order_status != 'cancelled';

  select delivery_address, notes into v_latest_address, v_latest_notes
  from public.orders
  where customer_id = p_customer_id
    and (delivery_address is not null and trim(delivery_address) != ''
         or notes is not null and trim(notes) != '')
  order by created_at desc
  limit 1;

  select coalesce(jsonb_agg(sub), '[]'::jsonb) into v_frequent_notes
  from (
    select trim(notes) as note, count(*) as count
    from public.orders
    where customer_id = p_customer_id and notes is not null and trim(notes) != ''
      and pos_order_status != 'cancelled'
    group by trim(notes)
    order by count desc
    limit 5
  ) sub;

  select coalesce(jsonb_agg(sub), '[]'::jsonb) into v_favorite_items
  from (
    select coalesce(nullif(l.name_burmese, ''), l.name_english, 'Item') as name, sum(l.quantity) as count
    from public.orders o
    join public.order_lines l on l.order_id = o.id and l.kind = 'item'
    where o.customer_id = p_customer_id and o.pos_order_status != 'cancelled'
    group by 1
    order by count desc
    limit 5
  ) sub;

  update public.customers
  set total_orders = coalesce(v_total_orders, 0),
      total_spent = coalesce(v_total_spent, 0),
      first_order_at = v_first_order,
      last_order_at = v_last_order,
      delivery_address = coalesce(v_latest_address, delivery_address),
      default_notes = coalesce(v_latest_notes, default_notes),
      frequent_notes = v_frequent_notes,
      favorite_items = v_favorite_items,
      updated_at = now()
  where id = p_customer_id;
end;
$$;
