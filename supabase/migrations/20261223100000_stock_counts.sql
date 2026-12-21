-- Stock counts (Damian, 2026-12-21). A stock-check dish draws on its shared items, or on itself when it has none.
-- Staff set how many are left; every order since then lowers it (POS and order page alike), cancelled orders don't.
-- "Left" is worked out, not stored, so edited or cancelled orders stay right. A number typed for one customer
-- holds that much for 5 minutes; the 07:00 job clears counts and holds.

alter table public.menu_items add column stock_count int check (stock_count >= 0), add column stock_set_at timestamptz;
alter table public.shared_items add column stock_count int check (stock_count >= 0), add column stock_set_at timestamptz;
alter table public.menu_item_shared_items add column uses int not null default 1 check (uses > 0);

create table public.stock_holds (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dish', 'shared')),
  source_id uuid not null,
  draft_id uuid not null references public.bot_orders (id) on delete cascade,
  qty int not null check (qty > 0),
  until timestamptz not null
);
create index stock_holds_source_idx on public.stock_holds (kind, source_id);
create index stock_holds_draft_idx on public.stock_holds (draft_id);
alter table public.stock_holds enable row level security;
revoke all on public.stock_holds from anon, authenticated;

-- What a dish draws on: its shared items, or the dish itself when it has none and is checked for stock.
create function public.stock_sources(p_menu_item uuid)
returns table (kind text, source_id uuid, uses int)
language sql stable security definer set search_path = '' as $$
  select 'shared', l.shared_item_id, l.uses from public.menu_item_shared_items l where l.menu_item_id = p_menu_item
  union all
  select 'dish', m.id, 1 from public.menu_items m
  where m.id = p_menu_item and m.requires_stock_check
    and not exists (select 1 from public.menu_item_shared_items l where l.menu_item_id = m.id);
$$;

-- One row per counted source. p_draft sees its own holds as still available.
create function public.stock_left(p_draft uuid default null)
returns table (kind text, source_id uuid, name text, count int, "left" int, held_until timestamptz)
language sql stable security definer set search_path = '' as $$
  with src as (
    select 'shared'::text as kind, s.id, s.name_burmese as name, s.stock_count, s.stock_set_at from public.shared_items s where s.stock_count is not null
    union all
    select 'dish', m.id, m.name_burmese, m.stock_count, m.stock_set_at from public.menu_items m where m.stock_count is not null
  ),
  sold as (
    -- each line's real quantity: a child line's quantity is per one parent
    select l.menu_item_id, l.quantity * coalesce(p.quantity, 1) as qty, o.created_at
    from public.order_lines l
    join public.orders o on o.id = l.order_id and o.pos_order_status <> 'cancelled'
    left join public.order_lines p on p.id = l.parent_line_id
  )
  select src.kind, src.id, src.name, src.stock_count,
    greatest(0, src.stock_count
      - coalesce((select sum(sold.qty * ss.uses) from sold cross join lateral public.stock_sources(sold.menu_item_id) ss
                  where ss.kind = src.kind and ss.source_id = src.id and sold.created_at >= src.stock_set_at), 0)
      - coalesce((select sum(h.qty) from public.stock_holds h
                  where h.kind = src.kind and h.source_id = src.id and h.until > now() and h.draft_id is distinct from p_draft), 0))::int,
    (select max(h.until) from public.stock_holds h where h.kind = src.kind and h.source_id = src.id and h.until > now())
  from src;
$$;

-- Set (or clear, with null) how many are left. With a draft, hold that much for it for 5 minutes.
create function public.set_stock(p_kind text, p_id uuid, p_count int, p_draft uuid default null, p_need int default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'only admins set stock' using errcode = '42501';
  end if;
  if p_kind = 'shared' then
    update public.shared_items set stock_count = p_count, stock_set_at = case when p_count is null then null else now() end, updated_at = now() where id = p_id;
  elsif p_kind = 'dish' then
    update public.menu_items set stock_count = p_count, stock_set_at = case when p_count is null then null else now() end where id = p_id;
  else
    raise exception 'unknown stock kind %', p_kind using errcode = 'P0001';
  end if;
  delete from public.stock_holds where kind = p_kind and source_id = p_id and until <= now();
  if p_draft is not null and coalesce(least(p_count, coalesce(p_need, p_count)), 0) > 0 then
    delete from public.stock_holds where kind = p_kind and source_id = p_id and draft_id = p_draft;
    insert into public.stock_holds (kind, source_id, draft_id, qty, until)
    values (p_kind, p_id, p_draft, least(p_count, coalesce(p_need, p_count)), now() + interval '5 minutes');
  end if;
end;
$$;

create function public.release_holds(p_draft uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.stock_holds where draft_id = p_draft;
$$;

revoke execute on function public.stock_sources(uuid), public.stock_left(uuid), public.set_stock(text, uuid, int, uuid, int), public.release_holds(uuid) from public, anon, authenticated;
grant execute on function public.stock_sources(uuid), public.stock_left(uuid), public.set_stock(text, uuid, int, uuid, int) to authenticated, service_role;
grant execute on function public.release_holds(uuid) to service_role;

-- 00:00 UTC = 07:00 Bangkok. Same job name, so this replaces the command (keeps the 20261222100600 lines).
select cron.schedule('activate-menu-items-daily', '0 0 * * *', $$
  update public.menu_items set is_active = true where is_active = false and archived_at is null;
  update public.shared_items set in_stock = true, updated_at = now() where not in_stock;
  update public.menu_items set stock_count = null, stock_set_at = null where stock_count is not null;
  update public.shared_items set stock_count = null, stock_set_at = null where stock_count is not null;
  delete from public.stock_holds;
$$);
