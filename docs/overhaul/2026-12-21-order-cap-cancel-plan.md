# Order cap and admin cancel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cap a customer at 2 unfinished order-page orders (a second cart waits while the first awaits approval), and let admins cancel a waiting order from Telegram with a confirmed, typed reason sent to the customer.

**Architecture:** The server (`messenger` edge function) enforces the cap in `/page/cart` and reports it in `/page/state` as `block`; the page mirrors it. Cancel is a draft state: a new `cancelled` status, the admin who started it and the typed reason live on `bot_orders`; Telegram taps (`x:`, `xr:`) and a force-reply drive it.

**Tech Stack:** Supabase Postgres migration, Deno edge function (tested under Vitest), React 19 order site.

**Spec:** `docs/overhaul/2026-12-21-order-cap-cancel-design.md`

## Global Constraints

- Branch `feat/order-page` (PR #64). Local stack only; production with the order page release, after 22:00 Mon–Sat Bangkok, with Damian's go.
- Burmese copy: no ။, lines end with ရှင့်, never address the customer by name or အမ/ညီမ/အကို/ကို; new lines marked `// draft`.
- Cap counts **page** orders only (`source = 'page'`). Chat orders never count.
- Slip message and ⏰ reminder buttons: exactly `✅ Paid` · `❌ Cancel` (COD slip: `Place` · `❌ Cancel`). Take over and Wrong amount removed from new messages; their callback handlers stay for old messages.
- Telegram callback data ≤ 64 bytes. Cancel taps only accepted from the Admins group.
- No prettier. Messenger tests run under Vitest.
- No-reason copy (my): `ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူးရှင့်` (draft); (en): `Sorry we are unable to accept this order at the moment`.

## Review Focus

1. Admin A taps Cancel, admin B replies to the prompt: B's reply must be ignored (only A finishes).
2. Paid tapped while a cancel waits for its reason: the order is placed; a later Yes must not cancel it (status no longer `slip_wait`).
3. A cancelled draft must not block the customer's next draft (one-open-draft unique index must exclude `cancelled`).
4. Customer browsing with a second cart when the first is Paid: the cart must survive the Placed screen and go through.
5. Cap with one order delivered: a delivered/completed/cancelled POS order frees its slot.

---

### Task 1: Database: `cancelled` status and cancel columns

**Files:**
- Create: `supabase/migrations/20261223100200_order_cancel.sql`
- Test: `supabase/tests/order_cancel_test.sql`

**Interfaces:**
- Produces: `bot_orders.status` may be `'cancelled'`; columns `cancel_by bigint` (Telegram user id), `cancel_text text` (reply awaiting Yes/No), `cancel_reason text` (confirmed; null = no reason). Unique index `bot_orders_one_open` excludes `cancelled`.

- [ ] **Step 1: Write the failing pgTAP test**: a draft for psid `t1` set to `cancelled` passes the status check; a second `collecting` draft for `t1` inserts fine; the three columns exist (`has_column`).
- [ ] **Step 2:** `supabase db reset && sleep 8 && supabase test db` → FAIL on the new file.
- [ ] **Step 3:** Migration: drop/re-add `bot_orders_status_check` with `'cancelled'` added; add the 3 columns; drop/recreate `bot_orders_one_open` `where status not in ('placed','delivered','handover','slip_wait','expired','cancelled')`.
- [ ] **Step 4:** `supabase db reset && sleep 8 && supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(order-page): cancelled drafts`.

### Task 2: Pure rules: cap, callbacks, buttons, copy

**Files:**
- Modify: `supabase/functions/messenger/page.ts`, `flow.ts`, `lines.ts`, `index.ts` (slipButtons only)
- Test: `supabase/functions/messenger/page.test.ts`, `flow.test.ts`

**Interfaces:**
- Produces:
  - `cartBlock(rows: { status: string; order_status: string | null; delivered_at: string | null }[]): null | "first_waiting" | "two_open"` (page.ts). Rows = the psid's page drafts. `first_waiting` when any row is `slip_wait`; else `two_open` when ≥ 2 rows are unfinished (status in stock_wait/fee_wait/pay_wait, or `placed` with no delivered_at and order_status not completed/cancelled); else null. A `collecting` row is the cart itself and never counts.
  - `parseCallback`: `x:<draft>` → `{ kind: "cancel", draft }`; `xr:<draft>:(y|n|0)` → `{ kind: "cancel_reason", draft, answer: "yes" | "no" | "none" }`. `BUTTON_CHAT` maps both to `"slip"` (Admins).
  - `slipButtons(d)` → one row `[✅ Paid p:<id>, ❌ Cancel x:<id>]` (move to flow.ts, exported, so it is testable; COD keeps its own Place button plus Cancel).
  - `SAY.my.cancelNoReason` / `SAY.en.cancelNoReason` (Global Constraints copy).

- [ ] **Step 1: Failing tests:**
  - `cartBlock`: `[slip_wait]` → `first_waiting`; `[placed(open), pay_wait]` → `two_open`; `[placed(open)]` → null; `[placed(delivered_at set), placed(order_status completed), placed(open)]` → null; `[collecting]` → null.
  - `parseCallback("x:<uuid>")`, `parseCallback("xr:<uuid>:0")` shapes; `buttonChat("cancel", ids)` = admins.
  - `slipButtons` texts are exactly `["✅ Paid", "❌ Cancel"]`; every callback ≤ 64 bytes.
- [ ] **Step 2:** `npx vitest run supabase/functions/messenger` → those FAIL.
- [ ] **Step 3:** Implement; index.ts uses the exported `slipButtons` (postSlip and pageRemind).
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(pillow): cap rule, cancel callbacks, Paid and Cancel only`.

### Task 3: Server: enforce the cap, report it, cancel flow

**Files:**
- Modify: `supabase/functions/messenger/index.ts`

**Interfaces:**
- Consumes: Task 1 columns, Task 2 functions.
- Produces: `/page/cart` → 409 `{code:"first_waiting"}` / `{code:"two_open"}` when a **new** page draft would start (no open page draft of this psid in collecting/stock_wait/fee_wait/pay_wait). `/page/state` response gains `block: null | "first_waiting" | "two_open"` and, when the draft is `cancelled`, `draft.cancel_reason` and `draft.cancelled: true`.

- [ ] **Step 1:** `pageBlock(db, psid)`: select this psid's `source='page'` drafts with their order's `pos_order_status, delivered_at` (status in stock_wait…slip_wait, placed), map to `cartBlock`.
- [ ] **Step 2:** `pageCart`: replace the `slip_wait → 409 paid` line with the block check for a new draft. `pageState`: add `block` and the cancel fields.
- [ ] **Step 3:** Cancel tap (`kind cancel`, draft `slip_wait`): save `cancel_by = cq.from.id, cancel_text = null`; send force-reply to Admins: `Why is this order cancelled? Reply here.\n${who}: ${summaryText}\n#x:<draft>`.
- [ ] **Step 4:** Reply handler: reply text tag `#x:<draft>`, sender id = `cancel_by`, draft still `slip_wait` → save `cancel_text`, send `Is this the cancellation reason?\n“<text>”` with buttons Yes `xr:<id>:y` · No `xr:<id>:n` · No Reason `xr:<id>:0`. Other senders: ignored.
- [ ] **Step 5:** `cancel_reason` tap, only from `cancel_by`:
  - `no` → edit to add `Waiting for another reply` (buttons off).
  - `yes`/`none` with draft `slip_wait` → status `cancelled`, `cancel_reason` = text or null, `release_holds`, edit to `❌ Cancelled (<name>)`, `say` the customer the reason or `cancelNoReason`, `logEvent(…, "cancelled")`.
  - Draft not `slip_wait` (Paid first) → edit to `Already paid: not cancelled`.
- [ ] **Step 6: Rehearsal (curl, local stack):** extend `rehearse.sh` scratch flow: slip → `x:` tap → reply message with tag → `xr:…:y` → state shows `cancelled` + reason, holds cleared; new cart now allowed. Second run: two placed open orders → cart → 409 `two_open`; slip_wait → 409 `first_waiting`; other admin's reply ignored.
- [ ] **Step 7:** `npm test` green; commit `feat(pillow): 2-order cap and admin cancel with a reason`.

### Task 4: Page: second cart while waiting, locked Continue, Cancelled screen

**Files:**
- Modify: `src/order/logic.js`, `src/order/App.jsx`, `src/order/screens/Flow.jsx`, `src/order/screens/Menu.jsx` (if CartBar needs it), `src/order/i18n.js`
- Test: `src/order/__tests__/logic.test.js`

**Interfaces:**
- Consumes: `state.block`, `state.draft.cancelled`, `state.draft.cancel_reason`, 409 codes from Task 3.
- Produces: `screenFor` returns `"cancelled"` for the visit's own draft when cancelled.

- [ ] **Step 1: Failing tests:** `screenFor` with own draft `{status:"cancelled"}` → `"cancelled"`; while open, a `browse` visit may show `"cart"` during `slip_wait` (cart allowed alongside home/category/coupons).
- [ ] **Step 2:** `npx vitest run src/order` → FAIL.
- [ ] **Step 3:** Implement:
  - logic.js: the two rules above.
  - App: in browse mode the menu can add to the cart (CartBar shows when open); Cart's Continue is disabled with the line for `state.block` (`first_waiting` / `two_open`), and the 409 codes set it too.
  - Placed screen gets **Back to menu** keeping the cart: `patch({ draftId: null, requestSent: false, browse: false, screen: cart.length ? "cart" : "home" })`.
  - New `Cancelled` screen: title, the reason (or `cancel_none`), **Back to menu** as above.
  - i18n keys (my draft / en): `first_waiting` "ပထမ order အတည်ပြုပြီးမှ ဆက်လို့ရပါမယ်ရှင့်" / "You can continue once your first order is confirmed"; `two_open` "ယခင် order ၂ ခု ရောက်ပြီးမှ မှာလို့ရပါမယ်ရှင့်" / "You can order again once your 2 orders arrive"; `cancelled` "order ကို ဖျက်လိုက်ပါတယ်ရှင့်" / "Your order was cancelled"; `cancel_none` (Global Constraints copy); `back_menu` "မီနူးကို ပြန်သွားမယ်" / "Back to menu".
- [ ] **Step 4:** `npx vitest run src/order` → PASS; `npm run lint` clean; `npm run build` has `dist/order.html`.
- [ ] **Step 5:** Commit `feat(order-page): second cart waits for the first, Cancelled screen`.

### Task 5: Docs

- [ ] Update `docs/overhaul/release-runbook.md` (migration 20261223100200 in the order-page release list; tell admins: Cancel asks for a reason as a reply), PROJECT-CONTEXT.md, LOG.md, CONVERSATION.md. Commit `docs: order cap and cancel` (`--no-verify`), push.

## Final

- `npm test`, `supabase db reset && sleep 8 && supabase test db`, full rehearsal. Final review on the most capable model of `fd88600..HEAD` only after Damian's hand check.
