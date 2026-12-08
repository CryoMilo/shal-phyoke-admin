-- Order status link: takeaway orders get a "ready" status (staff tap Ready when it can be collected).
-- On its own: a new enum value can't be used in the transaction that adds it.
alter type public.order_status add value if not exists 'ready' after 'pending';
