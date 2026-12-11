-- Phase 4: Customers as the delivery address book, the last delivery fee, and note suggestions
-- (docs/overhaul/phase4-customers-notes-design.md). Runs on stage 2 night with the other phase 4
-- migrations (needs order_lines).

-- ── The last delivery fee ───────────────────────────────────────────────
alter table public.customers add column last_delivery_fee numeric(10,2);

-- Same as stage2_backfill's version, plus last_delivery_fee: the fee of the customer's latest
-- delivery that had one (cancelled orders don't count).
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
  v_last_fee numeric;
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

  select delivery_fee into v_last_fee
  from public.orders
  where customer_id = p_customer_id and order_type = 'delivery' and delivery_fee > 0
    and pos_order_status != 'cancelled'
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
      last_delivery_fee = coalesce(v_last_fee, last_delivery_fee),
      updated_at = now()
  where id = p_customer_id;
end;
$$;

-- A fee typed after the order was saved updates the customer too.
drop trigger trg_orders_after_recalc_customer_update on public.orders;
create trigger trg_orders_after_recalc_customer_update
  after update of customer_id, pos_order_status, notes, delivery_fee on public.orders
  for each row when (old.customer_id is distinct from new.customer_id
                     or old.pos_order_status is distinct from new.pos_order_status
                     or old.notes is distinct from new.notes
                     or old.delivery_fee is distinct from new.delivery_fee)
  execute function public.trg_recalc_customer_after_order();

update public.customers c
set last_delivery_fee = f.delivery_fee
from (
  select distinct on (customer_id) customer_id, delivery_fee
  from public.orders
  where customer_id is not null and order_type = 'delivery' and delivery_fee > 0
    and pos_order_status != 'cancelled'
  order by customer_id, created_at desc
) f
where f.customer_id = c.id;

-- search_customers also returns the last fee and matches the building. Its return type changes,
-- so it's dropped and made again with the same rules (invoker, no anon).
drop function public.search_customers(text, integer);
create function public.search_customers(p_query text, p_limit integer default 8)
returns table (id uuid, name text, phone text, delivery_address text, default_notes text,
               total_orders integer, building_info text, last_delivery_fee numeric)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.name, c.phone, c.delivery_address, c.default_notes, c.total_orders, c.building_info,
         c.last_delivery_fee
  from public.customers c
  where p_query is null or trim(p_query) = ''
     or c.name ilike '%' || trim(p_query) || '%'
     or c.phone ilike '%' || trim(p_query) || '%'
     or c.building_info ilike '%' || trim(p_query) || '%'
  order by case
             when lower(c.name) = lower(trim(p_query)) then 1
             when lower(c.name) like lower(trim(p_query)) || '%' then 2
             when c.phone like trim(p_query) || '%' then 3
             else 4
           end,
           c.total_orders desc, c.name asc
  limit p_limit
$$;
revoke execute on function public.search_customers(text, integer) from public, anon;
grant execute on function public.search_customers(text, integer) to authenticated;

-- ── Hidden suggestions (shared with expenses) ──────────────────────────
create table public.suggestion_hidden (
  kind text not null check (kind in ('expense', 'order_note', 'item_note')),
  text text not null,
  hidden_at timestamptz not null default now(),
  primary key (kind, text)
);
alter table public.suggestion_hidden enable row level security;
create policy "suggestion_hidden: shop select" on public.suggestion_hidden for select to authenticated
  using ((select public.is_shop()));
-- Note kinds: whoever edits quick notes (the menu module). Expense names: admins.
create policy "suggestion_hidden: write" on public.suggestion_hidden for all to authenticated
  using (case when kind = 'expense' then (select public.is_admin()) else (select public.can_use('menu')) end)
  with check (case when kind = 'expense' then (select public.is_admin()) else (select public.can_use('menu')) end);

-- ── Note suggestions ────────────────────────────────────────────────────
-- Notes written in the last 90 days: order notes whole, item notes split on ", " (how the note
-- form joins them). The shop's lists need 3 uses; a customer's own need 1. Never suggested here:
-- "Takeaway", number-only notes, "Takeaway <n>", a saved customer's name, a hidden note. Quick-note
-- options and notes already typed are left out on the device. Reads under the caller's RLS.
create function public.note_suggestions(p_customer_id uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with general_raw as (
    select trim(o.notes) as text, o.customer_id, o.created_at
    from public.orders o
    where o.created_at > now() - interval '90 days' and o.notes is not null and trim(o.notes) <> ''
  ),
  item_raw as (
    select trim(p) as text, l.menu_item_id, o.customer_id, o.created_at
    from public.order_lines l
    join public.orders o on o.id = l.order_id
    cross join lateral unnest(string_to_array(l.note, ', ')) p
    where l.kind = 'item' and l.menu_item_id is not null and o.created_at > now() - interval '90 days' and l.note is not null
      and trim(p) <> ''
  ),
  ok as (
    select t.text, t.kind from (
      select text, 'order_note' as kind from general_raw
      union select text, 'item_note' from item_raw
    ) t
    where lower(t.text) <> 'takeaway'
      and t.text !~ '^[0-9\s.,#-]+$'
      and t.text !~* '^takeaway\s*[0-9]+$'
      and not exists (select 1 from public.customers c where lower(trim(c.name)) = lower(t.text))
      and not exists (select 1 from public.suggestion_hidden h where h.kind = t.kind and h.text = t.text)
  ),
  shop_general as (
    select g.text, count(*) as uses, max(g.created_at) as last_at
    from general_raw g join ok on ok.kind = 'order_note' and ok.text = g.text
    group by g.text having count(*) >= 3
    order by uses desc, last_at desc limit 30
  ),
  shop_items as (
    select menu_item_id, text, uses, last_at,
           row_number() over (partition by menu_item_id order by uses desc, last_at desc) as n
    from (
      select i.menu_item_id, i.text, count(*) as uses, max(i.created_at) as last_at
      from item_raw i join ok on ok.kind = 'item_note' and ok.text = i.text
      group by i.menu_item_id, i.text having count(*) >= 3
    ) x
  ),
  cust_general as (
    select g.text, count(*) as uses, max(g.created_at) as last_at
    from general_raw g join ok on ok.kind = 'order_note' and ok.text = g.text
    where g.customer_id = p_customer_id
    group by g.text order by uses desc, last_at desc limit 10
  ),
  cust_items as (
    select menu_item_id, text, uses, last_at,
           row_number() over (partition by menu_item_id order by uses desc, last_at desc) as n
    from (
      select i.menu_item_id, i.text, count(*) as uses, max(i.created_at) as last_at
      from item_raw i join ok on ok.kind = 'item_note' and ok.text = i.text
      where i.customer_id = p_customer_id
      group by i.menu_item_id, i.text
    ) x
  )
  select jsonb_build_object(
    'general', coalesce((select jsonb_agg(jsonb_build_object('text', text, 'uses', uses) order by uses desc, last_at desc) from shop_general), '[]'),
    'items', coalesce((select jsonb_object_agg(menu_item_id, l) from (
        select menu_item_id, jsonb_agg(jsonb_build_object('text', text, 'uses', uses) order by n) as l
        from shop_items where n <= 10 group by menu_item_id) s), '{}'),
    'customer', case when p_customer_id is null then null else jsonb_build_object(
      'general', coalesce((select jsonb_agg(jsonb_build_object('text', text, 'uses', uses) order by uses desc, last_at desc) from cust_general), '[]'),
      'items', coalesce((select jsonb_object_agg(menu_item_id, l) from (
          select menu_item_id, jsonb_agg(jsonb_build_object('text', text, 'uses', uses) order by n) as l
          from cust_items where n <= 5 group by menu_item_id) s), '{}')) end
  )
$$;
revoke execute on function public.note_suggestions(uuid) from public, anon;
grant execute on function public.note_suggestions(uuid) to authenticated;
