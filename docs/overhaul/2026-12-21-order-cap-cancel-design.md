# Order page: 2-order cap and admin cancel (short design)

Damian, 2026-12-21. Builds on the order page (PR #64), before its release.

## Why
One customer shouldn't pile up page orders the kitchen can't track, and every refusal should reach the customer with a reason. From this release Pillow is no longer AI (no Gemini); the AI-only Telegram buttons go.

## Rules
- **Cap:** at most 2 unfinished **page** orders per customer: a draft being checked or paid (stock_wait, fee_wait, pay_wait, slip_wait) or placed but not delivered/completed/cancelled. Chat orders don't count (person to person, the shop decides).
- **Second order while the first waits for approval (slip_wait):** the customer may browse and fill a cart, but Continue is locked ("ပထမ order အတည်ပြုပြီးမှ ဆက်လို့ရပါမယ်ရှင့်", draft). It unlocks once the first is Paid or Cancelled.
- **Two open:** the cart shows "ယခင် order ၂ ခု ရောက်ပြီးမှ မှာလို့ရပါမယ်ရှင့်" (draft) instead of Continue. The server enforces both (`/page/cart` → 409 `first_waiting` / `two_open`).
- **Slip message and ⏰ reminder:** ✅ Paid · ❌ Cancel only (Take over and Wrong amount removed everywhere).
- **Cancel:** tap → Pillow asks, as a reply box, "Why is this order cancelled? Reply here." → the reply gets "Is this the cancellation reason?" Yes / No / No Reason. No: wait for the next reply. Yes: customer gets the reason word for word (Messenger + a Cancelled screen on the page). No Reason: "Sorry we are unable to accept this order at the moment" (Burmese draft).
- Only the admin who tapped Cancel can finish it. Paid still works until the cancel is confirmed; Paid drops it.
- After a cancel: draft status `cancelled`, stock holds released, coupon not used, the cap slot frees.
- No in-app cancel or refund for customers. Cancel after paying happens in chat, person to person. The cancel message doesn't mention money.

## Approaches
1. Server-enforced cap + cancel state on the draft (chosen): the rules live where orders are created; the page only mirrors them.
2. Page-only cap: cheaper, but a direct request or a stale page could pass it. Rejected.

## Left to the builder
Column names, callback formats, exact copy placement; Burmese lines marked draft.
