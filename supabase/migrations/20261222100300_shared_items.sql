-- Shared items (Damian, 2026-12-20): something several dishes use, like the dough stick or drumsticks.
-- While one is out, every dish that uses it can't be ordered. The dishes' own switches are never touched:
-- the app and Pillow work out "held off" when they read the menu.
create table public.shared_items (
  id uuid primary key default gen_random_uuid(),
  name_burmese text not null check (trim(name_burmese) <> ''),
  name_english text,
  in_stock boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.menu_item_shared_items (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  shared_item_id uuid not null references public.shared_items (id) on delete cascade,
  primary key (menu_item_id, shared_item_id)
);
create index menu_item_shared_items_shared_idx on public.menu_item_shared_items (shared_item_id);

alter table public.shared_items enable row level security;
alter table public.menu_item_shared_items enable row level security;
revoke all on public.shared_items, public.menu_item_shared_items from anon;

-- Same as menu_items: every shop account reads; whoever can use the menu writes.
create policy "shared_items: shop select" on public.shared_items for select to authenticated using ((select public.is_shop()));
create policy "shared_items: menu write" on public.shared_items for all to authenticated
  using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));
create policy "menu_item_shared_items: shop select" on public.menu_item_shared_items for select to authenticated using ((select public.is_shop()));
create policy "menu_item_shared_items: menu write" on public.menu_item_shared_items for all to authenticated
  using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));

-- Open phones refetch the menu when a shared item is switched or a dish link changes.
create trigger menu_broadcast_shop after insert or update or delete on public.shared_items
  for each statement execute function public.menu_broadcast_shop();
create trigger menu_broadcast_shop after insert or update or delete on public.menu_item_shared_items
  for each statement execute function public.menu_broadcast_shop();
