-- Staff give discounts again, no cap (Damian, 2026-12-23). create_order / update_order_lines still keep a
-- discount between 0 and the subtotal. Once an order is paid, only admins change its discount: the cash
-- or QR already taken must not move behind the drawer count.
create or replace function public.orders_discount_admin_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.payment_status = 'paid'
     and coalesce(new.discount_amount, 0) is distinct from coalesce(old.discount_amount, 0)
     and auth.uid() is not null and not (select public.is_admin()) then
    raise exception 'only admins change the discount of a paid order' using errcode = '42501';
  end if;
  return new;
end;
$$;
