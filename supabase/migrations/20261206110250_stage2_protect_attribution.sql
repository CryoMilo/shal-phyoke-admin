-- Phase 3 stage 2: until stage 3 removes direct writes on orders (old pages still insert and update),
-- a signed-in client can't choose who created an order. The order functions run as the owner, so
-- they set these columns themselves.
-- Runs as the caller (not security definer), so current_user tells a client write from a function's.
create function public.orders_protect_attribution() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
      new.created_by_name := public.current_actor_name();
    else
      new.created_by := old.created_by;
      new.created_by_name := old.created_by_name;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.orders_protect_attribution() from public, anon, authenticated;
-- current_actor_name() only ever returns the caller's own name.
grant execute on function public.current_actor_name() to authenticated;

create trigger orders_protect_attribution before insert or update on public.orders
  for each row execute function public.orders_protect_attribution();
