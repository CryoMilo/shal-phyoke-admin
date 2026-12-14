-- Phase 3 stage 2: archive instead of delete, and combo members as rows (design 5.1, untangle fix 7).

alter table public.menu_items add column archived_at timestamptz;

create table public.combo_members (
  combo_id uuid not null references public.menu_items (id) on delete cascade,
  member_item_id uuid not null references public.menu_items (id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  position smallint not null,
  primary key (combo_id, member_item_id)
);
create index combo_members_member_item_id_idx on public.combo_members (member_item_id);

alter table public.combo_members enable row level security;
create policy "combo_members: shop select" on public.combo_members for select to authenticated
  using ((select public.is_shop()));
create policy "combo_members: menu write" on public.combo_members for all to authenticated
  using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));

create function public.combo_members_combo_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.menu_items where id = new.combo_id and is_combo) then
    raise exception 'menu item % is not a combo', new.combo_id using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.combo_members_combo_check() from public, anon, authenticated;
create constraint trigger combo_members_combo_check after insert or update on public.combo_members
  for each row execute function public.combo_members_combo_check();

-- Backfill from the JSON ([{menu_item_id, name_burmese}], no quantity → 1). Members that no longer
-- exist are skipped.
insert into public.combo_members (combo_id, member_item_id, quantity, position)
select m.id, (e.value ->> 'menu_item_id')::uuid, 1, e.ordinality::smallint
from public.menu_items m
cross join lateral jsonb_array_elements(m.combo_members) with ordinality e
where m.is_combo and jsonb_typeof(m.combo_members) = 'array'
  and exists (select 1 from public.menu_items x where x.id = (e.value ->> 'menu_item_id')::uuid)
on conflict do nothing;

-- The midnight job re-activates sold-out items; archived ones stay off.
select cron.schedule('activate-menu-items-daily', '0 0 * * *',
  $$update public.menu_items set is_active = true where is_active = false and archived_at is null$$);

-- Discontinued items: archived, back in the category they sold most under, else Rice.
-- (The list is in phase3-runbook.md for Damian to confirm before production.)
update public.menu_items m
set archived_at = now(),
    is_active = false,
    category = coalesce((
      select (i ->> 'category')::public.menu_category
      from public.orders o, jsonb_array_elements(o.order_items) i
      where i ->> 'id' = m.id::text
        and i ->> 'category' in ('Salad', 'Rice', 'Noodles', 'Drink', 'Extra', 'Snack')
      group by 1 order by count(*) desc limit 1), 'Rice')
where m.category = 'Discontinued';

-- Combo-category items: the category of their first member (plan call 6). Combos show by is_combo.
update public.menu_items m
set category = coalesce((
      select x.category from public.combo_members cm join public.menu_items x on x.id = cm.member_item_id
      where cm.combo_id = m.id and x.category not in ('Combo', 'Discontinued', 'Other')
      order by cm.position limit 1), 'Rice')
where m.category = 'Combo';
