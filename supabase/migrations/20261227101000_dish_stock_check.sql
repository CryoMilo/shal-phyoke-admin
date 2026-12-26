-- Stock check on ordinary dishes (mockup 2026-12-26-dish-stock-check.png): the switch is on every dish and set now, so a dish
-- whose shared items are all uncounted counts itself. Before, any shared item stopped it and nobody was asked.
create or replace function public.stock_sources(p_menu_item uuid)
returns table (kind text, source_id uuid, uses int)
language sql stable security definer set search_path = '' as $$
  select 'shared', l.shared_item_id, l.uses
  from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id and s.counted
  where l.menu_item_id = p_menu_item
  union all
  select 'dish', m.id, 1 from public.menu_items m
  where m.id = p_menu_item and m.requires_stock_check
    and not exists (select 1 from public.menu_item_shared_items l join public.shared_items s on s.id = l.shared_item_id and s.counted
                    where l.menu_item_id = m.id);
$$;

-- Switched off: the count goes too, or it would keep limiting sales (as shared_items_uncount does).
create function public.menu_items_uncount() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.stock_count := null; new.stock_set_at := null;
  return new;
end;
$$;
revoke execute on function public.menu_items_uncount() from public, anon, authenticated;
create trigger menu_items_uncount before update on public.menu_items
  for each row when (old.requires_stock_check and new.requires_stock_check is not true) execute function public.menu_items_uncount();
