-- The staff count bar says which cart lines need each counted item: a dish, a set's part, an add-on (2026-12-23).
create or replace function public.stock_checks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'pos only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'count_at', d.count_at, 'asks', (
      select jsonb_agg(jsonb_build_object(
        'index', a.ordinality - 1, 'kind', a.value ->> 'kind', 'source_id', a.value ->> 'source_id',
        'name', a.value ->> 'name', 'need', (a.value ->> 'need')::int,
        'used', coalesce(a.value -> 'used', '[]'::jsonb),
        'dishes', case when a.value ->> 'kind' = 'shared' then coalesce((
          select jsonb_agg(distinct jsonb_build_object('name', m.name_burmese, 'uses', l.uses))
          from jsonb_array_elements(d.items) it
          cross join lateral (
            select (it.value ->> 'menu_item_id')::uuid as id
            union select (e.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'extras', '[]')) e
            union select (c.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'choices', '[]')) c) u
          join public.menu_item_shared_items l on l.menu_item_id = u.id and l.shared_item_id = (a.value ->> 'source_id')::uuid
          join public.menu_items m on m.id = u.id), '[]') else '[]' end)
        order by a.ordinality)
      from jsonb_array_elements(d.asks) with ordinality a
      where a.value -> 'answer' = 'null'::jsonb))
      order by d.count_at)
    from public.bot_orders d
    where d.source = 'page' and d.status = 'approval_wait' and d.count_with = public.jwt_role()
      and exists (select 1 from jsonb_array_elements(d.asks) a where a.value -> 'answer' = 'null'::jsonb)), '[]');
end;
$$;
