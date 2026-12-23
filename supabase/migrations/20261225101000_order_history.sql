-- My orders in the Order App (Damian, 2026-12-23): this chat's last 20 orders, app and Pillow, placed or delivered and
-- not cancelled, newest first, to order again. Lines in the cart's shape, without the dishes the shop marked sold out then.
-- The page decides what can come back today from the menu it already has.
create function public.order_page_history(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_psid text := public.order_page_psid(p_token);
begin
  if v_psid is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc) from (
      select d.created_at, jsonb_build_object(
        'id', d.id,
        'order_number', o.order_number,
        'at', to_char(d.created_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI'),
        'fulfilment', d.fulfilment,
        'total', o.total_amount,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
            'menu_item_id', i.value ->> 'menu_item_id',
            'quantity', (i.value ->> 'quantity')::int,
            'note', i.value ->> 'note',
            'extras', coalesce((select jsonb_agg(jsonb_build_object('menu_item_id', e ->> 'menu_item_id', 'quantity', coalesce((e ->> 'quantity')::int, 1)))
                                from jsonb_array_elements(coalesce(i.value -> 'extras', '[]')) e), '[]'),
            'choices', coalesce((select jsonb_agg(jsonb_build_object('step_id', c ->> 'step_id', 'menu_item_id', c ->> 'menu_item_id'))
                                 from jsonb_array_elements(coalesce(i.value -> 'choices', '[]')) c), '[]'),
            'name', i.value ->> 'name',
            'english', i.value ->> 'english') order by i.ordinality)
          from jsonb_array_elements(d.items) with ordinality i
          where not coalesce(d.sold_out, '[]') @> to_jsonb(i.ordinality - 1)), '[]')) as j
      from public.bot_orders d
      join public.orders o on o.id = d.order_id
      where d.psid = v_psid and d.status in ('placed', 'delivered') and o.pos_order_status <> 'cancelled'
      order by d.created_at desc
      limit 20) x), '[]');
end;
$$;
revoke execute on function public.order_page_history(text) from public;
grant execute on function public.order_page_history(text) to anon, authenticated, service_role;
