-- Phase 3 stage 1: customer work only when the customer-relevant fields change (review finding 4),
-- and drop the broadcast trigger nobody listens to (finding 3).
-- Paying, assigning a trip or any other status-free update no longer re-aggregates the customer.
-- `notes` stays in both lists: the sync copies it into customers.default_notes and the
-- recalculation reads the latest notes.

drop trigger trg_orders_before_sync_customer on public.orders;
create trigger trg_orders_before_sync_customer before insert on public.orders
  for each row execute function public.trg_sync_order_customer();
create trigger trg_orders_before_sync_customer_update
  before update of customer_name, customer_phone, delivery_address, notes on public.orders
  for each row
  when (old.customer_name is distinct from new.customer_name
     or old.customer_phone is distinct from new.customer_phone
     or old.delivery_address is distinct from new.delivery_address
     or old.notes is distinct from new.notes)
  execute function public.trg_sync_order_customer();

drop trigger trg_orders_after_recalc_customer on public.orders;
create trigger trg_orders_after_recalc_customer after insert or delete on public.orders
  for each row execute function public.trg_recalc_customer_after_order();
create trigger trg_orders_after_recalc_customer_update
  after update of customer_id, pos_order_status, notes on public.orders
  for each row
  when (old.customer_id is distinct from new.customer_id
     or old.pos_order_status is distinct from new.pos_order_status
     or old.notes is distinct from new.notes)
  execute function public.trg_recalc_customer_after_order();

drop trigger orders_broadcast_trigger on public.orders;
drop function public.orders_broadcast_changes();
