-- Combos as steps (phase4-combos-design.md). A step offers one or more dishes; staff pick
-- min_pick..max_pick of them. A fixed dish is a step with one option. Replaces combo_members.

create table public.combo_steps (
  id uuid primary key default gen_random_uuid(),
  combo_id uuid not null references public.menu_items (id) on delete cascade,
  label text not null check (length(trim(label)) > 0),
  min_pick smallint not null default 1 check (min_pick >= 0),
  max_pick smallint not null default 1 check (max_pick >= 1),
  position smallint not null,
  constraint combo_steps_pick_range check (min_pick <= max_pick),
  -- Deferred, so save_combo_steps can reorder steps inside one call.
  constraint combo_steps_position_unique unique (combo_id, position) deferrable initially deferred
);

create table public.combo_step_options (
  step_id uuid not null references public.combo_steps (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id) on delete restrict,
  extra_price numeric(10,2) not null default 0 check (extra_price >= 0), -- per pick, per combo
  quantity smallint not null default 1 check (quantity >= 1),           -- dishes per pick
  is_default boolean not null default false,
  position smallint not null,
  primary key (step_id, menu_item_id)
);
create index combo_step_options_menu_item_id_idx on public.combo_step_options (menu_item_id);

alter table public.combo_steps enable row level security;
alter table public.combo_step_options enable row level security;
create policy "combo_steps: shop select" on public.combo_steps for select to authenticated
  using ((select public.is_shop()));
create policy "combo_steps: menu write" on public.combo_steps for all to authenticated
  using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));
create policy "combo_step_options: shop select" on public.combo_step_options for select to authenticated
  using ((select public.is_shop()));
create policy "combo_step_options: menu write" on public.combo_step_options for all to authenticated
  using ((select public.can_use('menu'))) with check ((select public.can_use('menu')));

create function public.combo_steps_combo_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.menu_items where id = new.combo_id and is_combo) then
    raise exception 'menu item % is not a combo', new.combo_id using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.combo_steps_combo_check() from public, anon, authenticated;
create constraint trigger combo_steps_combo_check after insert or update on public.combo_steps
  for each row execute function public.combo_steps_combo_check();

-- An option is a dish: never a combo, never the combo itself.
create function public.combo_step_options_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.menu_items where id = new.menu_item_id and is_combo) then
    raise exception 'a combo cannot be an option of a combo' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.combo_step_options_check() from public, anon, authenticated;
create constraint trigger combo_step_options_check after insert or update on public.combo_step_options
  for each row execute function public.combo_step_options_check();

create trigger menu_broadcast_shop after insert or update or delete on public.combo_steps
  for each statement execute function public.menu_broadcast_shop();
create trigger menu_broadcast_shop after insert or update or delete on public.combo_step_options
  for each statement execute function public.menu_broadcast_shop();

-- Every combo member becomes a one-option step, named after its dish.
with src as materialized (
  select gen_random_uuid() as step_id, cm.combo_id, cm.member_item_id, cm.quantity,
         row_number() over (partition by cm.combo_id order by cm.position, cm.member_item_id) as pos
  from public.combo_members cm
), steps as (
  insert into public.combo_steps (id, combo_id, label, min_pick, max_pick, position)
  select s.step_id, s.combo_id, coalesce(nullif(trim(m.name_burmese), ''), m.name_english, 'Dish'), 1, 1, s.pos
  from src s join public.menu_items m on m.id = s.member_item_id
  returning id
)
insert into public.combo_step_options (step_id, menu_item_id, quantity, is_default, position)
select s.step_id, s.member_item_id, s.quantity, true, 1
from src s where s.step_id in (select id from steps);

drop table public.combo_members;
drop function public.combo_members_combo_check();

-- Order lines: a picked dish remembers its step and may carry a charge.
alter table public.order_lines
  add column combo_step_id uuid references public.combo_steps (id) on delete set null,
  drop constraint order_lines_combo_member_free;
create index order_lines_combo_step_id_idx on public.order_lines (combo_step_id);

-- A combo member must be an option of a step of its combo. Checked only when a line is written
-- (not when discount shares or a deleted step touch it later), so history stays valid.
create or replace function public.order_lines_parent_check() returns trigger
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
    select 1 from public.combo_step_options o join public.combo_steps s on s.id = o.step_id
    where s.combo_id = parent.menu_item_id and o.menu_item_id = new.menu_item_id
      and (new.combo_step_id is null or s.id = new.combo_step_id)
  ) then
    raise exception 'menu item % is not an option of combo %', new.menu_item_id, parent.menu_item_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger order_lines_parent_check on public.order_lines;
create constraint trigger order_lines_parent_check
  after insert or update of parent_line_id, menu_item_id, kind on public.order_lines
  deferrable initially immediate
  for each row execute function public.order_lines_parent_check();

-- p: {lines: [{menu_item_id, quantity, note, extras: [{menu_item_id, quantity}],
--              choices?: [{step_id, menu_item_id, note}]}], discount_amount, delivery_fee}
-- A combo line without choices gets its default picks.
create or replace function public.write_order_lines(p_order_id uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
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
$$;

-- The print_jobs.items array. Unchanged fields keep today's meaning, so a bridge that hasn't been
-- updated prints what it prints today; `children` and `own_note` are for the updated bridge
-- (docs/overhaul/print-bridge-combo-notes.md). A combo option's charge counts like an extra's.
create or replace function public.kitchen_ticket_items(p_order_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(nullif(l.name_burmese, ''), l.name_english, 'Unknown Item'),
           'qty', l.quantity,
           'price', l.unit_price + coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'extra_price', coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'final_price', l.unit_price + coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'note', nullif(concat_ws(', ', x.extra_names, m.member_names, l.note), ''),
           'own_note', nullif(concat_ws(', ', x.extra_names, l.note), ''),
           'children', coalesce(m.children, '[]'::jsonb))
         order by l.position), '[]'::jsonb)
  from public.order_lines l
  left join lateral (
    select sum(c.unit_price * c.quantity) as extra_per_unit,
           string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english), ', ' order by c.position) as extra_names
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'extra'
  ) x on true
  left join lateral (
    select sum(c.unit_price) as charge_per_unit,
           string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english)
                        || case when c.quantity > 1 then ' x' || c.quantity else '' end
                        || case when c.note is not null then ' (' || c.note || ')' else '' end,
                      ' + ' order by c.position) as member_names,
           jsonb_agg(jsonb_build_object('name', coalesce(nullif(c.name_burmese, ''), c.name_english),
                                        'qty', c.quantity, 'note', c.note) order by c.position) as children
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'combo_member'
  ) m on true
  where l.order_id = p_order_id and l.kind = 'item'
$$;

-- Saves a combo's steps in one call. Steps keep their ids (order lines point at them); steps
-- left out are deleted; positions follow the array.
-- p_steps: [{id?, label, min_pick, max_pick, options: [{menu_item_id, extra_price, quantity, is_default}]}]
create function public.save_combo_steps(p_combo_id uuid, p_steps jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_step jsonb;
  v_n int;
  v_id uuid;
  v_keep uuid[] := '{}';
begin
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'Add at least one step' using errcode = 'P0001';
  end if;
  for v_step, v_n in select value, ordinality from jsonb_array_elements(p_steps) with ordinality loop
    if jsonb_array_length(coalesce(v_step -> 'options', '[]'::jsonb)) = 0 then
      raise exception '% has no dishes', v_step ->> 'label' using errcode = 'P0001';
    end if;
    if (v_step ->> 'max_pick')::int > jsonb_array_length(v_step -> 'options') then
      raise exception '% picks more than it offers', v_step ->> 'label' using errcode = 'P0001';
    end if;
    v_id := null;
    if v_step ->> 'id' is not null then
      update public.combo_steps
      set label = v_step ->> 'label', min_pick = (v_step ->> 'min_pick')::smallint,
          max_pick = (v_step ->> 'max_pick')::smallint, position = v_n
      where id = (v_step ->> 'id')::uuid and combo_id = p_combo_id
      returning id into v_id;
    end if;
    if v_id is null then
      insert into public.combo_steps (combo_id, label, min_pick, max_pick, position)
      values (p_combo_id, v_step ->> 'label', (v_step ->> 'min_pick')::smallint, (v_step ->> 'max_pick')::smallint, v_n)
      returning id into v_id;
    end if;
    v_keep := v_keep || v_id;
    delete from public.combo_step_options where step_id = v_id;
    insert into public.combo_step_options (step_id, menu_item_id, extra_price, quantity, is_default, position)
    select v_id, (o.value ->> 'menu_item_id')::uuid, coalesce((o.value ->> 'extra_price')::numeric, 0),
           coalesce((o.value ->> 'quantity')::smallint, 1), coalesce((o.value ->> 'is_default')::boolean, false),
           o.ordinality
    from jsonb_array_elements(v_step -> 'options') with ordinality o;
  end loop;
  delete from public.combo_steps where combo_id = p_combo_id and id <> all (v_keep);
end;
$$;
revoke execute on function public.save_combo_steps(uuid, jsonb) from public, anon;
grant execute on function public.save_combo_steps(uuid, jsonb) to authenticated;
