-- Phase 3 stage 1: slim statuses (design 5.1), with compatibility for pages that still write the old values.
-- refunded   → pos_order_status 'cancelled' + payment_status 'refunded'
-- 'unpaid' as a payment method → null
-- The normaliser trigger maps old-page writes the same way; stage 3 drops it.

create function public.orders_normalize_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.pos_order_status = 'refunded' then
    new.pos_order_status := 'cancelled';
    new.payment_status := 'refunded';
  end if;
  if new.payment_method = 'unpaid' then
    new.payment_method := null;
  end if;
  new.delivery_fee := coalesce(new.delivery_fee, 0);
  return new;
end;
$$;
revoke execute on function public.orders_normalize_status() from public, anon, authenticated;

create trigger orders_normalize_status before insert or update on public.orders
  for each row execute function public.orders_normalize_status();

alter table public.orders disable trigger user;
update public.orders set pos_order_status = 'cancelled', payment_status = 'refunded'
  where pos_order_status = 'refunded';
update public.orders set payment_method = null where payment_method = 'unpaid';
update public.orders set delivery_fee = 0 where delivery_fee is null;
update public.orders set created_at = coalesce(updated_at, now()) where created_at is null;
update public.orders set updated_at = created_at where updated_at is null;
alter table public.orders enable trigger user;

alter table public.orders
  alter column payment_method drop default,
  alter column delivery_fee type numeric(10,2),
  alter column delivery_fee set default 0,
  alter column delivery_fee set not null,
  alter column created_at set not null,
  alter column updated_at set not null,
  add constraint orders_payment_consistent check ((payment_status = 'unpaid') = (payment_method is null)),
  add constraint orders_payment_method_valid check (payment_method is distinct from 'unpaid');

create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.update_updated_at_column();
