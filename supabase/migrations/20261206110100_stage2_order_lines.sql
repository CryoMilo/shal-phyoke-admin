-- Phase 3 stage 2: one row per sold item, extra and combo member (design 5.1, option A).

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  parent_line_id uuid references public.order_lines (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id) on delete restrict,
  kind text not null check (kind in ('item', 'extra', 'combo_member')),
  position smallint not null,
  quantity integer not null check (quantity > 0),          -- for child lines: per one parent
  unit_price numeric(10,2) not null check (unit_price >= 0), -- snapshot at the moment of sale
  line_total numeric(10,2) not null check (line_total >= 0),
  discount_share numeric(10,2) not null default 0 check (discount_share >= 0),
  name_burmese text not null,
  name_english text,
  note text,
  constraint order_lines_kind_parent check ((kind = 'item') = (parent_line_id is null)),
  constraint order_lines_combo_member_free check (kind <> 'combo_member' or unit_price = 0),
  constraint order_lines_position_unique unique nulls not distinct (order_id, parent_line_id, position)
);
create index order_lines_order_id_idx on public.order_lines (order_id);
create index order_lines_parent_line_id_idx on public.order_lines (parent_line_id);
create index order_lines_menu_item_order_idx on public.order_lines (menu_item_id, order_id);

alter table public.order_lines enable row level security;
-- Read only. The order functions (security definer) are the only writers.
create policy "order_lines: pos select" on public.order_lines for select to authenticated
  using ((select public.can_use('pos')));

-- A child line hangs off an item line of the same order (one level deep). A combo member's parent
-- is a combo it belongs to. Whether an extra was linked to its parent is checked at sale time in
-- write_order_lines, because extras can be unlinked later and history must stay valid.
create function public.order_lines_parent_check() returns trigger
language plpgsql set search_path = '' as $$
declare
  parent public.order_lines;
begin
  if new.parent_line_id is null then
    return new;
  end if;
  select * into parent from public.order_lines where id = new.parent_line_id;
  if parent.order_id is distinct from new.order_id then
    raise exception 'parent line belongs to another order' using errcode = '23514';
  end if;
  if parent.kind <> 'item' then
    raise exception 'a % line can only hang off an item line', new.kind using errcode = '23514';
  end if;
  if new.kind = 'combo_member' and not exists (
    select 1 from public.combo_members
    where combo_id = parent.menu_item_id and member_item_id = new.menu_item_id
  ) then
    raise exception 'menu item % is not a member of combo %', new.menu_item_id, parent.menu_item_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.order_lines_parent_check() from public, anon, authenticated;
create constraint trigger order_lines_parent_check after insert or update on public.order_lines
  deferrable initially immediate
  for each row execute function public.order_lines_parent_check();

-- Attribution and idempotency on orders. served_by was never written by the app.
alter table public.orders rename column served_by to created_by;
alter table public.orders
  drop constraint orders_served_by_fkey,
  add constraint orders_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null,
  add column created_by_name text,
  add column client_request_id uuid unique;
create index orders_created_by_idx on public.orders (created_by);
