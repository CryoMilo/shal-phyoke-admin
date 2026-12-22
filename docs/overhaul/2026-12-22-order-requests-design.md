# Order requests in the POS: design

Date: 2026-12-22. Agreed with Damian in conversation; approach A chosen.

## Why

The order page's decisions now happen in the Admins Telegram group: stock counts (typed replies), delivery fee, slip Paid/Cancel with a typed reason, COD Place/Cancel. Each order makes many messages and button taps in a chat, which Damian finds unreliable. The customer also waits step by step (stock check, then fee, then payment), which feels wrong to him.

Goal: the customer sends **one request** and waits once; the shop decides everything in the **POS**; Telegram only tells people to look.

## Goals

- Customer flow: menu → cart → pickup or delivery place → **Request order** → one wait for approval → payment (slip, KPay or cash on delivery) → placed.
- Admins: an **Order requests** screen in the POS, live, one tile per request; tapping a tile opens that request's actions.
- Staff: a **Stock Check Request** section at the top of their Active orders, showing only dishes to count.
- Admin taps per order: **Approve**, then **Paid**. Cancel with a reason at any stage.
- Telegram: notices only, no buttons, no typed replies.

## Non-goals

- The Messenger chat path (`source = 'chat'`, Gemini, "Orders by: chat") is not touched: it keeps its Telegram buttons, and the POS screen shows page requests only (`source = 'page'`). Pillow stays in page mode. Pillow is no longer AI; the Gemini cleanup is a separate job later.
- No sound for admins in the POS (Telegram pings them). No in-app refunds: a paid customer who wants to cancel says so in Messenger.
- No change to how a Paid order becomes a real order (`bot_place_order`), the kitchen ticket, or `print_jobs`.

## Anti-goals

- The customer must never wait twice for the shop before paying.
- A request must never hang forever: every waiting state has a clock.
- Staff must never see customer names, prices, slips or any other part of a request.

## Customer (order page)

1. Picks dishes, opens the cart, chooses pickup or a delivery place (listed places, or types an address), taps **Request order**.
2. One waiting screen: "Waiting for the shop to approve". It can still be minimised to browse the menu (and fill a second cart, see the cap).
   - **Change order** withdraws the request: held stock is released, the tile disappears from the POS, the customer is back in their cart. Sending again is a new request.
3. Approved: the page tells them and opens **payment** with the final total (food, coupon, delivery fee). From here the order is locked: pay, or **Cancel order**.
4. Payment: the customer picks **PromptPay QR** or **TrueMoney QR** and uploads a slip ("Checking your payment", with the remind button); **KPay** hands the customer to a person in Messenger as today (`handover`, holds released, no POS slip stage). **No cash on delivery from the app** (Damian, 2026-12-22): a customer who wants COD orders in the Messenger chat; the page's COD option and `pageCod` go. The customer has **30 minutes** after approval to send the slip; nothing pushes them before that (Damian, 2026-12-22).
5. Paid: placed screen, tracking link, as today.
6. Cancelled by the shop at any stage: the Cancelled screen with the admin's reason, or "Sorry we are unable to accept this order at the moment" when there's none. Auto-cancelled (no count in 10 minutes): reason "Sorry we are not able to serve now". Expired (approved but no payment in 10 minutes): an expired message and back to the menu.

Copy for new lines is Burmese draft, marked `// draft`, with no ရှင့် (Damian, 2026-12-22), never addressing the customer.

## Request stages

One request is a page draft in `bot_orders` (approach A). Customer-visible stages:

| Stage | Meaning | Clock |
|---|---|---|
| **To approve** | sent, admin hasn't approved | the shop clock (below) |
| **Waiting for payment** | approved, no slip yet | 30 min, then expired |
| **Slip to check** | slip uploaded | the shop clock (below): the 10 minutes are the shop's time to check the slip |
| placed / cancelled / expired | done | |

### The shop clock (Damian, 2026-12-22)

For both stages where the shop must act, **To approve** and **Slip to check**:

- Every 2 minutes in the stage, Telegram reminds admins ("Order request waiting to approve · 4 min" / "Payment waiting to check · 4 min").
- At 10 minutes the customer's page asks whether they want to cancel: **Cancel order** or **Wait 5 more minutes**. If they don't answer, it keeps waiting.
- At 15 minutes (or 10, if they chose nothing and the 5 minutes would pass anyway: the limit is 15 from entering the stage), it is cancelled automatically with the default reason "Sorry we are not able to serve now", held stock released, Telegram notice. Only one extension.
- Customer cancels from that prompt: same as Cancel order.
- In **Slip to check** the customer has already paid: an automatic cancel there leaves money to return by hand in Messenger (no in-app refunds). Damian chose this knowingly.

`stock_wait` and `fee_wait` merge into the approval stage. Inside it the request records which checks it needs (stock count, fee) and which are done.

## Admin: Order requests screen

- New POS screen for admins (not staff), reachable from the main menu, with a count badge of requests needing an admin.
- Tiles shaped like the Active orders delivery tiles (initials circle, name, place, badges, time in the top corner), coloured by stage: orange when the shop must act (to approve, slip to check), blue when waiting on the customer (waiting for payment), grey briefly for cancelled/expired before they leave the list. Time shown is **time in this stage**. A **Reminded** mark when the customer has tapped remind in this stage.
- Tiles update live without refresh (realtime) as the customer and staff act.
- Tapping a tile opens its sheet:
  - **To approve:** dishes (with add-ons, notes), food total, coupon, place.
    - **Stock** (only if a dish needs counting): "Waiting for staff to count" with the clock until the hand-over; then the count bar (below) if it moved to admins; then the counts entered.
    - **Delivery fee** (only for an address that isn't a listed place): the typed address, quick buttons with the fees from Settings › order page places, and a number box.
    - **Approve**, enabled once the needed checks are done. **Cancel…** opens the reason box.
  - **Waiting for payment:** total, minutes left before it expires, **Cancel…**.
  - **Slip to check:** slip photo large beside the amount due **Paid**, **Cancel…**.
- **Cancel…** at any stage: a reason box; send with a reason, or **No reason**. Releases held stock. The customer gets the reason (or the no-reason line).
- After Paid the tile leaves; the order appears in Active orders as a normal delivery or pickup order (unchanged path).
- If an over-count shows up (a count lower than what's ordered), approval shows it the way the customer page's over-stock line does today; the admin cancels or the customer is told (keep today's over-stock behaviour; builder to wire it to the new stage).

## Staff: Stock Check Request

- Section at the very top of the staff Active orders, above "Takeaway & Delivery", shown only while a check is waiting.
- Shows only the dishes to count and how long it has waited. Nothing else from the request.
- Count bar: each dish to count with a number box, and **Send**. A dish that draws on a **shared item** shows the shared item and the dish together; typing either fills the other using the stored ratio (`menu_item_shared_items.uses`): dish = floor(shared ÷ uses), shared = dish × uses. What is saved is the shared item's count (so every dish on it stays right), or the dish's own count when it has no shared item. This is today's `set_stock`.
- Each dish also keeps today's quick **✅ Enough** answer beside its box (builder's call, kept from Telegram).
- A dish on several shared items shows each of them; the dish's figure is the smallest floor(shared ÷ uses) across them.
- Shared across staff accounts: the first device to send answers it; it disappears from every other device at once. A second send for an answered check is refused quietly.
- Shop speaker (the Dispatch voice-alert channel): a new "Stock check" announcement (a placeholder copy of an existing print-bridge voice clip, renamed, until Damian supplies the real one; needs a print-bridge update on the shop laptop) when the check is created, at 1 minute and at 2 minutes.

### Hand-over and timeout

- Setting **Hand stock checks to admins after 2 min** (Settings › Pillow), on by default.
  - **On:** at 2 minutes with no count, the count bar moves from staff to the admin's request sheet (gone from staff). Telegram: "Stock check passed to admins".
  - **Off:** it stays with staff; the speaker announces every minute until it's answered.
- No separate stock timeout: an uncounted request is covered by the shop clock (the request can't be approved without its counts). The staff speaker alarms run while the count is with staff.
- Counts entered by either side fill the request's stock check; the admin still taps Approve.

## Held stock

- A count holds the request's dishes for this customer from the count until **Paid**.
- Released on cancel (any kind), on Change order, and when an approved request gets no slip within **30 minutes** of approval (the request then expires).
- Today's hold is 5 minutes; this replaces that timing for page requests.
- Stock already counted earlier (no new check needed) is also held from **approval**, so two approved requests can't share the last portions (builder's call).

## 2-order cap (updated)

- While a customer's earlier request is anywhere before Paid (to approve, waiting for payment, slip to check), they can fill a second cart but not send it (`first_waiting`).
- At most 2 orders not yet delivered (`two_open`), as today.
- Cancelled, withdrawn and expired requests never count. Editing one's own request (Change order) is not a new order.

## Telegram (notices only)

All to Admins for now (`PILLOW_STAFF_CHAT_ID` unset); stock-check notices go to Staff once Pillow is in that group. No buttons, no `force_reply`.

| When | Message |
|---|---|
| New request | New order request · customer · total · "stock check" and/or "fee needed" |
| Stock check created | Stock check: dishes to count |
| No count at 2 min (hand-over on) | Stock check passed to admins |
| Customer taps remind | Customer is waiting · stage |
| Slip uploaded / KPay | Slip to check / KPay: customer handed to you in Messenger · total |
| Every 2 min in To approve / Slip to check | Order request waiting to approve / Payment waiting to check · minutes |
| Customer asked to cancel at 10 min, and their answer | one line |
| Paid / Cancelled / Expired / Timed out | one line, with who or why |

Old Telegram callbacks (p:, x:, xr:, c:, stock and fee buttons) keep working for messages already sent, but no new message carries them.

## Security

- POS actions go through the server with the user's session; the server checks the real role (`is_admin()`, `is_staff()` from the JWT's app role), never `user_metadata`.
- "Staff" means `jwt_role() = 'staff'`: `is_staff()` is also true for admins.
- Staff may only send counts for a check that is with staff; admins may count after hand-over and do everything else.
- Staff reads expose only the dishes of a pending check.
- Customer page access stays token-based as today.

## Constraints

- Production rules: migrations and deploys only after 22:00 Mon–Sat or on Sunday, with Damian's go; test on the local stack first (`supabase db reset`, `supabase test db`).
- Never use the live Pillow token in local tests.
- No `print_jobs` / printer changes.

## Approaches considered

- **A. Pillow's records with a POS window (chosen).** Page drafts in `bot_orders` stay the single source of truth; the POS shows them live and its buttons call the same server actions the Telegram buttons call today. Fewest changed parts, one set of rules for customer and POS.
- **B. A separate order-requests table owned by the POS.** Cleaner for the POS, but every stage would live in two places that must stay in step; drift means a customer stuck on "waiting".
- **C. Requests as real orders with a "requested" status.** Free display in Active orders, but kitchen tickets, the dashboard, stock counts and history all treat orders as real and would each need exceptions. Too risky in working parts.

## Left to the builder

- How the POS reads drafts (RPC plus realtime channel) and calls actions (edge function routes or RPCs), within the security rules above.
- Where the "Order requests" entry sits in the POS menu, tile colours from the existing theme, sheet layout (through the impeccable skill, as every POS screen change).
- How the clocks run (a scheduled job, or checks on read plus a job): the 2-min hand-over, speaker announcements, 2-min reminders, the 10-min prompt and the 15-min cancel, the 30-min payment expiry.
- Data changes for the merged approval stage, the hand-over setting, the "who has the count" state, the remind mark.
- Removing the Telegram buttons from new messages while old callbacks keep working.

## Changes after the mockups (Damian, 2026-12-22)

- The customer has 30 minutes to pay after approval; the 10-minute clock is the shop's time to check a slip (already the shop clock).
- No COD from app orders; COD is ordered in the Messenger chat.
- Pay screen: PromptPay QR or TrueMoney QR.
- Customer cancel buttons say "Cancel" (English), in soft red; every cancel button is soft red.
- No ရှင့် in any new line.
- Pay screen keeps today's ticket render and warning line under the QR; its hold line becomes "Order cancels in {time}" (Burmese).
- The admin's Paid button reads **Confirm payment**; Slip to check has its own colour (violet), apart from To approve (orange).
- The slip in the Slip to check sheet is full width and large, with no text beside it.
- Reminder of the rules (Damian): no stock check unless a dish in the order has `requires_stock_check`; no fee check for a nearby in-house preset place. With neither, the admin only approves, waits for the slip, checks it and confirms payment, which places the delivery order.
