-- Link a saved customer to their Messenger chat (Damian, 2026-12-20), so Pillow knows a regular.
-- If another customer already has that chat, an admin can merge it in: its orders move over and it is deleted.

-- The chats Pillow has seen, newest first, with the customer each belongs to.
create function public.messenger_chats()
returns table (psid text, messenger_name text, last_at timestamptz, customer_id uuid, customer_name text)
language sql stable security definer set search_path = '' as $$
  with c as (
    select b.psid,
           (array_agg(b.messenger_name order by b.created_at desc) filter (where b.messenger_name is not null))[1] as name,
           max(b.created_at) as last_at
    from public.bot_orders b
    where (select public.can_use('pos'))
    group by b.psid
  )
  select c.psid, coalesce(c.name, cu.messenger_name), c.last_at, cu.id, cu.name
  from c left join public.customers cu on cu.messenger_psid = c.psid
  order by c.last_at desc
  limit 200;
$$;

-- p_psid null unlinks.
create function public.link_messenger(p_customer uuid, p_psid text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dup public.customers%rowtype;
  v_name text;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer) then
    raise exception 'customer not found' using errcode = 'P0002';
  end if;

  if p_psid is null then
    update public.customers set messenger_psid = null, messenger_name = null, updated_at = now() where id = p_customer;
    return;
  end if;

  select * into v_dup from public.customers where messenger_psid = p_psid and id <> p_customer;
  v_name := coalesce(v_dup.messenger_name,
    (select b.messenger_name from public.bot_orders b where b.psid = p_psid and b.messenger_name is not null order by b.created_at desc limit 1));

  if v_dup.id is not null then
    -- Merging deletes a customer, which only admins may do (customers: admin delete).
    if not (select public.is_admin()) then
      raise exception 'Only an admin can merge customers' using errcode = '42501';
    end if;
    update public.orders set customer_id = p_customer where customer_id = v_dup.id;
    delete from public.customers where id = v_dup.id;
  end if;

  update public.customers set messenger_psid = p_psid, messenger_name = v_name, updated_at = now() where id = p_customer;
  perform public.recalculate_customer_metrics(p_customer); -- totals, and the address of the latest order
end;
$$;

revoke execute on function public.messenger_chats(), public.link_messenger(uuid, text) from public, anon;
grant execute on function public.messenger_chats(), public.link_messenger(uuid, text) to authenticated;
