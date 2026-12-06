-- Phase 3 stage 1: new status values. Kept apart from their first use, because a value added by
-- ALTER TYPE … ADD VALUE can't be used in the same transaction.
alter type public.payment_status add value if not exists 'refunded';
alter type public.pos_order_status add value if not exists 'out_for_delivery';
