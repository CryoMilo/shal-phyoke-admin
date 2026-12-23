# Customers as the single source of truth (design, 2026-12-24)

## Why
Damian wants one customer row per real person, with the Messenger id as just one detail on it. Two payoffs:
- **Coupons he can give to certain customers**, and stamps that stay with the person, not a Facebook chat.
- **Customers type their name and address once.** A regular the shop already knows is matched to their record,
  and every later app order is prefilled.

Today the Messenger id is already a customer field (`customers.messenger_psid`, one chat per customer), but several
things read from Pillow's request table (`bot_orders`, keyed by chat) instead: stamps (`stamp_status(p_psid)`), the
coupon check in `bot_place_order`, and My orders (`order_page_history`). A first app order whose name + address
equals an existing customer silently creates a `Name 1234` copy, and the request card's "link an old customer"
unlinks instead of merging, leaving a duplicate.

## Goals
- Every Messenger chat ends up on exactly one customer; no automatic duplicates.
- A possible match is decided by an admin **before Approve**.
- Stamps, coupon use and My orders follow the customer.
- Admins can give a coupon to a chosen customer.
- Returning customers find name, phone and their latest address prefilled.

## Non-goals
- Counter and phone orders do **not** earn stamps: only app orders do (Damian).
- Several saved addresses per customer: no, one address, the last used (Damian).
- Matching chats that never send a request; customer logins; changing how the POS picks customers.

## Anti-goals
- A chat is never moved off a customer who already has a Messenger id without an admin doing it in Customers.
- Nobody loses stamps or coupons in the switch.
- Approve is never blocked for requests with no possible match.

## Decided (Damian; the rest of my calls approved 2026-12-24)
1. Admin decides on a possible match **before Approve** (option a).
2. One address per customer: the latest one.
3. Only app orders earn stamps, now counted per customer.
4. Order App copy, on the address step:
   - Note: "You won't need to fill these fields next time as long as the address doesn't change." (Damian's
     wording, "don't" → "doesn't" as my call.)
   - The saved-place heading becomes "Latest Address" (today "Saved place").
5. Coupons (stamp or given) are used only in the Order App.

## Design
1. **Match when a request is sent** (`pagePlace`): only for a chat not yet on a customer. Candidates are customers
   with no Messenger id whose name matches ignoring case, spaces and punctuation (the same normalising as
   `idx_customers_unique_normalized_identity`) **and** whose address or phone matches what was typed. Up to 3 are
   stored on the request (`bot_orders.matches`, ids only). My call: name alone matches too many namesakes.
2. **Request card** (Order requests): when `matches` is set and not decided, the customer row reads
   "Possible match" with one line per candidate (name · address · orders) and **Link**, plus **New customer**.
   Approve is off until one is picked; the POS `approve` route refuses with `match_open`.
   - **Link** → `link_messenger(customer, psid)`; the request's name, phone and address stay as typed for this
     order (the customer is updated at Paid as today).
   - **New customer** → marks the request decided; Paid creates a new customer. If the name + address collide
     with an existing customer anyway, the new one is told apart by phone or the building, never by the
     Messenger id's last 4 (my call: name + `#2`).
3. **Telegram**: a request with an open match never gets the details/Approve ping; it gets
   `🆕 New request · <name>` and `🔗 Possible match · <customer name>`. The Approve tap refuses an open match
   (`Already handled` is wrong here: it answers `Decide the match in the POS`).
4. **The request card's "link an old customer"** merges the chat's automatic customer into the picked one
   (orders move, duplicate deleted) instead of unlinking; admin-only, like the Customers merge today.
5. **Stamps per customer**: `stamp_status` counts placed, not cancelled **app** orders (`bot_orders.source = 'page'`)
   whose order is on the customer, from any of that customer's chats past or present. Used coupons the same way.
   The coupon lock is taken per customer. A chat with no customer yet (first order) has no stamps.
6. **Given coupons**: new table `customer_coupons` (customer, amount, note, expires_at, given_by, used_order).
   Customers sheet → **Give coupon** (admin only). The Order App shows given coupons next to stamp coupons and
   uses them like a stamp coupon at Paid. **Coupons are only for the app** (Damian): never offered in the POS.
   One coupon per order (my call).
7. **My orders** reads the customer's app orders, not only this chat's.
8. **Latest address**: unchanged mechanics (the customer's `delivery_address` from their latest order); only the
   heading and the note change. Burmese versions of both lines are drafts for Damian.
9. **Carrying data over** (migration): for each chat already on a customer, nothing moves, since stamps are
   computed from orders; chats with orders but no customer are left as they are and get a customer at their next
   Paid. Existing `Name 1234` duplicates are listed for Damian to merge by hand in Customers (no automatic merge).

## Approaches considered
- **Match at request time, decided before Approve (chosen).** Every order lands on the right customer.
- Match later in a merge list: nothing waits, but duplicates exist until cleared (rejected by Damian).
- Keep chat-keyed records and reconcile: keeps today's two sources of truth (rejected).

## Constraints
- Production changes only after 22:00 Mon–Sat or Sunday, with Damian's go; local stack first.
- `print_jobs` / print-bridge untouched.
- The request card row and the Order App note are new UI: impeccable mockup approved before the build.
- `stamp_status` and `bot_place_order` are live money paths: pgTAP for the per-customer count, the coupon lock and
  the match gate.

## Left to the builder
Exact column types, how `matches` is cleared on Link/New customer, the Give coupon sheet layout (from the mockup).
