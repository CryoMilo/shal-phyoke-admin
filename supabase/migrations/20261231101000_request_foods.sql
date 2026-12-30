-- Revise on an order request (Damian, 2026-12-30): an admin picks the foods that ran out; they go off and the order goes back to the cart.

-- The foods that can run out in one request, in cart order: a dish's shared items, or the dish itself when it has none.
-- A set with picks is only its picks.
create function public.request_food_uses(p_draft uuid)
returns table (kind text, source_id uuid, name text, dish_id uuid, line text, qty int, pos bigint)
language sql stable security definer set search_path = '' as $$
  select case when l.shared_item_id is null then 'dish' else 'shared' end, coalesce(l.shared_item_id, m.id),
         coalesce(s.name_burmese, m.name_burmese), m.id, i.it ->> 'name', u.qty, i.n * 1000 + u.k
  from public.bot_orders d
  cross join lateral jsonb_array_elements(d.items) with ordinality i(it, n)
  cross join lateral (
    select (i.it ->> 'menu_item_id')::uuid as id, (i.it ->> 'quantity')::int as qty, 0::bigint as k
    union all
    select (e.v ->> 'menu_item_id')::uuid, (i.it ->> 'quantity')::int * (e.v ->> 'quantity')::int, e.o
    from jsonb_array_elements(coalesce(nullif(i.it -> 'extras', 'null'), '[]')) with ordinality e(v, o)
    union all
    select (c.v ->> 'menu_item_id')::uuid, (i.it ->> 'quantity')::int, 500 + c.o
    from jsonb_array_elements(coalesce(nullif(i.it -> 'choices', 'null'), '[]')) with ordinality c(v, o)
  ) u
  join public.menu_items m on m.id = u.id
  left join public.menu_item_shared_items l on l.menu_item_id = m.id
  left join public.shared_items s on s.id = l.shared_item_id
  where d.id = p_draft
    and not (u.k = 0 and l.shared_item_id is null and jsonb_array_length(coalesce(nullif(i.it -> 'choices', 'null'), '[]')) > 0);
$$;

-- For the "What ran out?" step: how many, in which lines, and the other dishes that go off with it.
create function public.request_foods(p_draft uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.jwt_role() is distinct from 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return coalesce((
    with u as (select * from public.request_food_uses(p_draft)),
    lines as (select kind, source_id, line, min(pos) as pos from u where line <> name group by 1, 2, 3)
    select jsonb_agg(jsonb_build_object('key', f.kind || ':' || f.source_id, 'name', f.name, 'qty', f.qty,
        'in', coalesce((select jsonb_agg(l.line order by l.pos) from lines l where l.kind = f.kind and l.source_id = f.source_id), '[]'),
        'also', coalesce((select jsonb_agg(m.name_burmese order by m.name_burmese)
                          from public.menu_item_shared_items x join public.menu_items m on m.id = x.menu_item_id
                          where f.kind = 'shared' and x.shared_item_id = f.source_id and m.is_active and m.archived_at is null
                            and m.id not in (select dish_id from u)), '[]')) order by f.pos)
    from (select kind, source_id, name, sum(qty)::int as qty, min(pos) as pos from u group by 1, 2, 3) f), '[]');
end;
$$;

-- Switches the picked foods off, as the switches in Menu do; the 07:00 job puts them back. Answers their names.
create function public.foods_off(p_draft uuid, p_keys text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_names text[];
  v_shared uuid[];
  v_dishes uuid[];
begin
  select coalesce(array_agg(f.name order by f.pos), '{}'),
         coalesce(array_agg(f.source_id) filter (where f.kind = 'shared'), '{}'),
         coalesce(array_agg(f.source_id) filter (where f.kind = 'dish'), '{}')
  into v_names, v_shared, v_dishes
  from (select kind, source_id, name, min(pos) as pos from public.request_food_uses(p_draft) group by 1, 2, 3) f
  where f.kind || ':' || f.source_id = any (p_keys);
  update public.shared_items set in_stock = false, updated_at = now() where id = any (v_shared) and in_stock;
  update public.menu_items set is_active = false where id = any (v_dishes) and is_active;
  return v_names;
end;
$$;

revoke execute on function public.request_food_uses(uuid), public.request_foods(uuid), public.foods_off(uuid, text[]) from public, anon, authenticated;
grant execute on function public.request_foods(uuid) to authenticated;
grant execute on function public.foods_off(uuid, text[]) to service_role;
