-- Ongoing orders inside the Order App (Damian, 2026-12-24): the history hands over an unfinished order's status link token.
-- Body from 20261225101800, with track_token and combined orders added.
create or replace function public.order_page_history(p_token text) returns jsonb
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
        -- A combined-away order's own total is 0: show what the customer pays on the order it joined.
        'total', case when o.combined_into is not null then (s.j ->> 'total_amount')::numeric else o.total_amount end,
        'track_token', case when s.ongoing then k.token end,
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
      left join public.order_links k on k.order_id = o.id
      -- get_order_status follows a combined order to the one it joined, and ends when the link does.
      cross join lateral (
        select st.j, coalesce(st.j ->> 'state' = 'open' and st.j ->> 'status' in ('pending', 'ready', 'out_for_delivery')
                              and st.j ->> 'delivered_at' is null, false) as ongoing
        from (select case when o.created_at > now() - interval '24 hours' then public.get_order_status(k.token) end as j) st) s
      where d.status in ('placed', 'delivered')
        and (o.pos_order_status <> 'cancelled'
             or (s.ongoing and not exists (select 1 from public.bot_orders d2 where d2.order_id = o.combined_into and d2.psid = d.psid)))
        and (d.psid = v_psid or o.customer_id = (select c.id from public.customers c where c.messenger_psid = v_psid))
      order by d.created_at desc
      limit 20) x), '[]');
end;
$$;
