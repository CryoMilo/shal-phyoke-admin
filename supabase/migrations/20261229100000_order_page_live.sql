-- The Order App hears about its own order (Damian, 2026-12-28): it asked page/state every 3 s, about 8 requests each time,
-- which overloaded the database at lunch.

-- Every change to a page request tells POS screens, and this customer's open links, to look again. No customer data in either
-- message. A customer has no login, so their channel is public and named by a hash of the link's token: the name can't open the link.
create or replace function public.bot_orders_broadcast_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'page' then
    perform realtime.send(jsonb_build_object('id', new.id, 'status', new.status, 'op', tg_op), tg_op, 'shop:requests', true);
    perform realtime.send('{}'::jsonb, 'changed', 'order:' || encode(sha256(convert_to(l.token, 'UTF8')), 'hex'), false)
      from public.order_page_links l where l.psid = new.psid and l.expires_at > now();
  end if;
  return null;
end;
$$;

-- "Did anything change for me?": two fingerprints, <customer>.<orders>. The first differs after a merge or a given coupon (read the
-- menu again too), the second when an order, its hold or its place in the kitchen changed (read the state only).
create or replace function public.order_page_mark(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  -- One row per live link, also for a chat with no customer yet; none (null) for a wrong or expired link.
  select md5(concat_ws('|', c.id, c.updated_at, c.name,
    (select string_agg(k.id::text || coalesce(k.used_order::text, ''), ',' order by k.id) from public.customer_coupons k where k.customer_id = c.id)))
  || '.' || md5(coalesce((
    select string_agg(concat_ws(',', md5(d::text), o.pos_order_status, o.delivered_at,
             (select string_agg(concat_ws(' ', h.kind, h.source_id, h.qty, h.until), ';' order by h.kind, h.source_id)
              from public.stock_holds h where h.draft_id = d.id and h.until > now())), '|' order by d.created_at desc, d.id)
    from (select * from public.bot_orders b where b.psid = l.psid order by b.created_at desc limit 5) d
    left join public.orders o on o.id = d.order_id), ''))
  from (select public.order_page_psid(p_token) as psid) l
  left join public.customers c on c.messenger_psid = l.psid
  where l.psid is not null;
$$;

-- Every Order App read looks up a chat's latest orders.
create index bot_orders_psid_idx on public.bot_orders (psid, created_at desc);
