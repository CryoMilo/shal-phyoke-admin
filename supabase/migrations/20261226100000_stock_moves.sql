-- The stock ledger (design docs/overhaul/2026-12-25-stock-check-design.md). "Left" used to look at when the order was made, so
-- dishes added later to an order opened before the count were never taken off. Now every write of an order's lines adds a row
-- per dish: the old lines as minus, the new ones as plus.

create table public.stock_moves (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  qty int not null,
  at timestamptz not null default now()
);
create index stock_moves_order_idx on public.stock_moves (order_id);
create index stock_moves_menu_item_idx on public.stock_moves (menu_item_id);
create index stock_moves_at_idx on public.stock_moves (at);
alter table public.stock_moves enable row level security;
revoke all on public.stock_moves from anon, authenticated;

-- An order's lines as they are now: a child line's quantity is per one parent.
create function public.log_stock_moves(p_order uuid, p_sign int) returns void
language sql security definer set search_path = '' as $$
  insert into public.stock_moves (order_id, menu_item_id, qty)
  select l.order_id, l.menu_item_id, p_sign * l.quantity * coalesce(p.quantity, 1)
  from public.order_lines l left join public.order_lines p on p.id = l.parent_line_id
  where l.order_id = p_order and l.menu_item_id is not null;
$$;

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
end;
$function$
;

-- Does this order still take its food? A combined order is closed as cancelled, but its dishes live on in the target.
create function public.stock_order_live(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive o as (
    select id, pos_order_status, combined_into, 1 as n from public.orders where id = p_order
    union all
    select t.id, t.pos_order_status, t.combined_into, o.n + 1 from o join public.orders t on t.id = o.combined_into where o.n < 6
  )
  select pos_order_status <> 'cancelled' from o order by n desc limit 1;
$$;

-- How much of one source was ordered since a moment.
create function public.stock_sold(p_kind text, p_id uuid, p_since timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(m.qty * ss.uses), 0)::int
  from public.stock_moves m
  cross join lateral public.stock_sources(m.menu_item_id) ss
  where m.at >= p_since and ss.kind = p_kind and ss.source_id = p_id and public.stock_order_live(m.order_id);
$$;

-- One row per counted source. p_draft sees its own holds as still available.
create or replace function public.stock_left(p_draft uuid default null)
returns table (kind text, source_id uuid, name text, count int, "left" int, held_until timestamptz)
language sql stable security definer set search_path = '' as $$
  with src as (
    select 'shared'::text as kind, s.id, s.name_burmese as name, s.stock_count, s.stock_set_at from public.shared_items s where s.stock_count is not null
    union all
    select 'dish', m.id, m.name_burmese, m.stock_count, m.stock_set_at from public.menu_items m where m.stock_count is not null
  )
  select src.kind, src.id, src.name, src.stock_count,
    greatest(0, src.stock_count - public.stock_sold(src.kind, src.id, src.stock_set_at)
      - coalesce((select sum(h.qty) from public.stock_holds h
                  where h.kind = src.kind and h.source_id = src.id and h.until > now() and h.draft_id is distinct from p_draft), 0))::int,
    (select max(h.until) from public.stock_holds h where h.kind = src.kind and h.source_id = src.id and h.until > now())
  from src;
$$;

revoke execute on function public.log_stock_moves(uuid, int), public.stock_order_live(uuid), public.stock_sold(text, uuid, timestamptz) from public, anon, authenticated;

-- Orders already here: the open ones, and the last 2 days.
insert into public.stock_moves (order_id, menu_item_id, qty, at)
select l.order_id, l.menu_item_id, l.quantity * coalesce(p.quantity, 1), o.created_at
from public.order_lines l
join public.orders o on o.id = l.order_id
left join public.order_lines p on p.id = l.parent_line_id
where l.menu_item_id is not null and (o.closed_at is null or o.created_at > now() - interval '2 days');
