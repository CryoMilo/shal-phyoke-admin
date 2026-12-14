-- Phase 3 stage 2: order changes go out on a private broadcast topic that only POS accounts can
-- receive (design 5.8). orders stays in the supabase_realtime publication until every page has
-- moved over (plan call 4); stage 3 removes it.

create function public.orders_broadcast_shop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'status', new.pos_order_status, 'payment_status', new.payment_status,
                       'updated_at', new.updated_at, 'op', tg_op),
    tg_op, 'shop:orders', true);
  return null;
end;
$$;
revoke execute on function public.orders_broadcast_shop() from public, anon, authenticated;

create trigger orders_broadcast_shop after insert or update on public.orders
  for each row execute function public.orders_broadcast_shop();

create policy "shop orders: pos receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:orders' and (select public.can_use('pos')));
