-- Pickup: ordered ahead (Order App, Messenger, phone) and collected later, apart from a walk-in Takeaway
-- (Damian, 2026-12-23). On its own: a new enum value can't be used in the transaction that adds it.
alter type public.order_type add value if not exists 'pickup' after 'takeaway';
