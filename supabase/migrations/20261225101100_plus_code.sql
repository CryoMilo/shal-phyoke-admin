-- Other place with a location pin (Damian, 2026-12-23): the plus code staff paste into Bolt to check the price.
-- Kept apart from the address, which prints on the kitchen ticket.
alter table public.bot_orders add column plus_code text
  check (plus_code ~ '^([23456789CFGHJMPQRVWX]{4})?[23456789CFGHJMPQRVWX]{4}\+[23456789CFGHJMPQRVWX]{2}( Bangkok)?$');

create or replace function public.order_requests() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.jwt_role() <> 'admin' then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'status', d.status, 'messenger_name', d.messenger_name, 'items', d.items, 'sold_out', d.sold_out,
      'fulfilment', d.fulfilment, 'address', d.address, 'plus_code', d.plus_code, 'phone', d.phone, 'fee', d.fee, 'fee_done', d.fee_done,
      'fee_needed', d.fulfilment = 'delivery' and d.fee_done is not true, 'stock_done', d.stock_done,
      'asks', d.asks, 'count_with', d.count_with, 'count_at', d.count_at, 'stage_at', d.stage_at,
      'reminded_at', d.reminded_at, 'ask_cancel', d.ask_cancel, 'extended', d.extended, 'pay', d.pay,
      'slip_url', d.slip_url, 'coupon', d.coupon, 'discount', d.discount,
      'psid', d.psid, 'nudged_at', d.nudged_at,
      -- The customer this Messenger is on, for the sheet's link row (mockup L1–L3).
      'customer', (select jsonb_build_object('id', c.id, 'name', c.name, 'orders', c.total_orders, 'last_order_at', c.last_order_at)
                   from public.customers c where c.messenger_psid = d.psid limit 1), 'notes', d.notes, 'cancel_reason', d.cancel_reason, 'cancelled_by', d.cancelled_by,
      'approved_by', d.approved_by, 'quote', public.draft_quote(d.id), 'updated_at', d.updated_at,
      -- Each line as an order card shows it: extras and set choices by name, the line's note and total.
      'lines', (select coalesce(jsonb_agg(jsonb_build_object(
          'quantity', (it ->> 'quantity')::int, 'name', it ->> 'name', 'note', it ->> 'note',
          'total', (it ->> 'price')::numeric * (it ->> 'quantity')::int,
          'extras', coalesce((select jsonb_agg(m.name_burmese || case when (e.value ->> 'quantity')::int > 1 then ' x' || (e.value ->> 'quantity') else '' end order by e.ordinality)
            from jsonb_array_elements(coalesce(it -> 'extras', '[]')) with ordinality e join public.menu_items m on m.id = (e.value ->> 'menu_item_id')::uuid), '[]'),
          'members', coalesce((select jsonb_agg(m.name_burmese order by c.ordinality)
            from jsonb_array_elements(coalesce(it -> 'choices', '[]')) with ordinality c join public.menu_items m on m.id = (c.value ->> 'menu_item_id')::uuid), '[]'))
          order by i.ordinality), '[]')
        from jsonb_array_elements(d.items) with ordinality i(it, ordinality)
        where not d.sold_out @> to_jsonb(i.ordinality - 1)))
      order by d.created_at desc)
    from public.bot_orders d
    where d.source = 'page'
      and (d.status in ('approval_wait', 'pay_wait', 'slip_wait')
           or (d.status in ('cancelled', 'expired') and d.updated_at > now() - interval '2 minutes'))), '[]');
end;
$$;
