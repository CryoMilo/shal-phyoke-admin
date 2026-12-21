-- Admin cancel on the order page (Damian, 2026-12-21): an admin taps Cancel, types the reason as a reply,
-- confirms it, and the customer gets it. design: docs/overhaul/2026-12-21-order-cap-cancel-design.md
alter table public.bot_orders drop constraint bot_orders_status_check;
alter table public.bot_orders add constraint bot_orders_status_check
  check (status in ('collecting', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait', 'placed', 'delivered', 'handover', 'expired', 'cancelled'));

alter table public.bot_orders
  add column cancel_by bigint,      -- the Telegram user who tapped Cancel: only they finish it
  add column cancel_text text,      -- their reply, waiting for Yes / No / No Reason
  add column cancel_reason text;    -- the confirmed reason (null with No Reason)

-- A cancelled draft is over: it must not block the customer's next one.
drop index public.bot_orders_one_open;
create unique index bot_orders_one_open on public.bot_orders (psid)
  where status not in ('placed', 'delivered', 'handover', 'slip_wait', 'expired', 'cancelled');

alter table public.bot_events drop constraint bot_events_kind_check;
alter table public.bot_events add constraint bot_events_kind_check
  check (kind in ('reply', 'handover', 'placed', 'feedback', 'gemini', 'off', 'error', 'page_button', 'cancelled'));
