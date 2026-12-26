-- "Did anything change for me?" The Order App asks this every 10 s and reads its data again only when the answer differs
-- (Damian, 2026-12-26: a merge or a given coupon shows at once). A fingerprint only: it carries no customer data.
create function public.order_page_mark(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  -- One row per live link, also for a chat with no customer yet; none (null) for a wrong or expired link.
  select md5(concat_ws('|', c.id, c.updated_at, c.name,
    (select string_agg(k.id::text || coalesce(k.used_order::text, ''), ',' order by k.id) from public.customer_coupons k where k.customer_id = c.id)))
  from (select public.order_page_psid(p_token) as psid) l
  left join public.customers c on c.messenger_psid = l.psid
  where l.psid is not null;
$$;
revoke execute on function public.order_page_mark(text) from public;
grant execute on function public.order_page_mark(text) to anon, authenticated, service_role;
