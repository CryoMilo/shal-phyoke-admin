-- Staff could not process a new order with a discount when Cash or QR was picked first (order 104, 2026-12-28): create_order
-- saves the order as paid, then writes the discount, and the rule for paid orders stopped it. The rule now leaves an order alone
-- in the transaction that creates it (created_at = now()); every later change to a paid order's discount is still for admins only.
create or replace function public.orders_discount_admin_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.payment_status = 'paid' and old.created_at is distinct from now()
     and coalesce(new.discount_amount, 0) is distinct from coalesce(old.discount_amount, 0)
     and auth.uid() is not null and not (select public.is_admin()) then
    raise exception 'only admins change the discount of a paid order' using errcode = '42501';
  end if;
  return new;
end;
$$;
