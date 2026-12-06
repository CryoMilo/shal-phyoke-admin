-- Phase 4 data layer: menu changes reach every open phone live (design 4). One private shop:menu
-- message per statement on the menu tables; phones refetch the menu once per message burst.

create function public.menu_broadcast_shop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('table', tg_table_name, 'op', tg_op), tg_op, 'shop:menu', true);
  return null;
end;
$$;
revoke execute on function public.menu_broadcast_shop() from public, anon, authenticated;

create trigger menu_broadcast_shop after insert or update or delete on public.menu_items
  for each statement execute function public.menu_broadcast_shop();
create trigger menu_broadcast_shop after insert or update or delete on public.menu_item_extras
  for each statement execute function public.menu_broadcast_shop();
create trigger menu_broadcast_shop after insert or update or delete on public.combo_members
  for each statement execute function public.menu_broadcast_shop();
create trigger menu_broadcast_shop after insert or update or delete on public.quick_notes
  for each statement execute function public.menu_broadcast_shop();

create policy "shop menu: receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:menu' and ((select public.can_use('pos')) or (select public.can_use('menu'))));
