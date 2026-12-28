-- What was sold since a count, in one query (2026-12-28). It asked stock_sources and stock_order_live once per dish sold, for every
-- counted item, so stock_left, stock_safe, stock_board and order_page_menu got slower through the day: 29.9 ms to 0.8 ms on a day
-- with 278 moves. Same answers. What a dish uses must stay in step with stock_sources (stock_sold.test.sql compares them).
create or replace function public.stock_sold(p_kind text, p_id uuid, p_since timestamptz) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(m.qty * w.uses), 0)::int
  from (
    select l.menu_item_id, l.uses from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id and s.counted
    where p_kind = 'shared' and l.shared_item_id = p_id
    union all
    select d.id, 1 from public.menu_items d
    where p_kind = 'dish' and d.id = p_id and d.requires_stock_check
      and not exists (select 1 from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id and s.counted where l.menu_item_id = d.id)
  ) w
  join public.stock_moves m on m.menu_item_id = w.menu_item_id and m.at >= p_since
  join public.orders o on o.id = m.order_id
  where case when o.combined_into is null then o.pos_order_status <> 'cancelled' else public.stock_order_live(o.id) end;
$$;
