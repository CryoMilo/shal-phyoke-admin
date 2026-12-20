-- Pillow after the slip (Damian, 2026-12-21; docs/overhaul/2026-12-21-pillow-after-slip-design.md).
-- taken_by: an admin tapped Take over (or Wrong amount); Pillow stays quiet on the chat until that order is delivered.
-- follows: a draft started while another one's slip waits for Paid; it rides with it (no second fee).
-- 'expired': a half order the customer left for over an hour; the next message starts afresh.
alter table public.bot_orders
  add column taken_by text,
  add column follows uuid references public.bot_orders (id) on delete set null,
  -- "Has your address changed?" for a Messenger-bound customer: asked, then keep (saved on the customer) or once.
  add column address_check text check (address_check in ('asked', 'keep', 'once'));
create index bot_orders_follows_idx on public.bot_orders (follows);

alter table public.bot_orders drop constraint bot_orders_status_check;
alter table public.bot_orders add constraint bot_orders_status_check
  check (status in ('collecting', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait', 'placed', 'delivered', 'handover', 'expired'));

-- One draft being built per chat; a paid one waiting for Paid no longer blocks a new one.
drop index public.bot_orders_one_open;
create unique index bot_orders_one_open on public.bot_orders (psid)
  where status not in ('placed', 'delivered', 'handover', 'slip_wait', 'expired');
