# Count Cash by Note Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff count the change bag and the drawer by note on a new Count cash page with draggable notes, and the app checks the bag against its fixed amount and the drawer against cash sales − refunds − drawer expenses.

**Architecture:** One new migration adds note counts to `cash_records`, replaces `record_cash_count` with a notes version, adds admin bag checks and cash settings, and requires a reason when staff refund a paid order. Pure helpers in `src/utils/cashNotes.js` and `src/utils/cashLogic.js` hold the money rules and are unit tested. A new page `/count-cash` replaces the POS top-bar cash button. The admin Cash page changes come last, after their own mockup is approved.

**Tech Stack:** React 19, TanStack Router and Query, Tailwind 4 + daisyUI 5, vitest + Testing Library, Supabase Postgres with pgTAP (`supabase test db`).

**Spec:** `docs/overhaul/2026-12-13-cash-count-design.md` (mockup: `docs/overhaul/assets/count-cash-v1.html`)

## Global Constraints
- Notes: 1000, 500, 100, 50, 20 only. Counts are whole numbers 0–999. No coins.
- Defaults: bag amount ฿2,200, coin margin ฿100, small-notes warning level ฿1,000. Small notes = 100s, 50s and 20s.
- Within coin margin means |counted − expected| < margin (strictly less).
- A coin buy is a daily expense whose trimmed description is "Coins" (case ignored) and `paid_by = 'cash_drawer'`.
- Staff never see an expected amount, short or over. They see only their own totals.
- Opening count is the bag only; each session's drawer starts at ฿0.
- One slip per close, unchanged (no print-bridge or `cash_slips` column changes).
- Only `src/api` imports supabase-js. Roles from `app_metadata` only. No emoji. Soft red only for errors. Never the word "rider".
- Copy from the mockup, exactly: "Count cash", "Opening count", "Close the morning", "Close the evening", "Drag each note into the box. Hold it there to keep adding.", "Drawer", "Change bag", "Coins aren't counted.", "Drawer counted", "Change bag counted", "Next: change bag", "Save count", "The slip is printing. Roll the drawer money with it.", "Back to orders", "Both sessions are counted today."
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. The pre-commit hook runs eslint and the full vitest suite.
- Production is untouched by this plan. It ships in the 20 Dec release after the rehearsal is re-run (Task 8).

## Review Focus
- A drag that leaves the box, or is cancelled by the phone (scroll, call), must stop adding at once and leave no floating note behind. Test in Task 4.
- A note count sent as text, negative, fractional, over 999 or with an unknown note must be refused by the database, not saved as ฿0. Test in Task 1.
- A day that has old count rows (no notes) must still show the old combined check, not "Not counted". Test in Task 3.
- A difference of exactly the coin margin (฿100) is short or over, not within margin. Test in Task 3.
- A staff refund of a paid order with only spaces as the reason must be refused; an unpaid cancel with no reason must still work. Test in Task 1.

---

### Task 1: Database: note counts, bag checks, cash settings, refund reasons

**Files:**
- Create: `supabase/migrations/20261213220000_cash_count.sql`
- Create: `supabase/tests/database/cash_count.test.sql`
- Modify: `supabase/tests/database/cash_control.test.sql`, `supabase/tests/database/cash_slips.test.sql` (calls move to the notes signature)

**Interfaces:**
- Produces:
  - `cash_records.drawer_notes jsonb`, `cash_records.bag_notes jsonb`, `cash_records.bag_target numeric(10,2)`; kind check becomes `('opening','close','refill','bag_check')`; the "both amounts" check becomes `kind in ('refill','bag_check') or (change_bag is not null and income is not null)`, and `bag_check` rows need `change_bag` and `bag_notes`.
  - `public.cash_notes_total(p_notes jsonb) returns numeric` (immutable; raises P0001 'count each note as a whole number' on bad input).
  - `public.cash_settings() returns jsonb` → `{"bagAmount":2200,"coinMargin":100,"smallNotesLevel":1000}` merged over `app_settings` key `cash_settings`; readable by `can_use('pos')`.
  - `public.record_cash_count(p_kind text, p_drawer_notes jsonb, p_bag_notes jsonb) returns void`. Opening: `p_drawer_notes` must be null, `income` stored as 0. Close: both required. Sets `income`, `change_bag`, both notes and `bag_target` from `cash_settings()`. Keeps the lock, the step rules, the 5-minute guard and `queue_cash_slip`. The old `(text, numeric, numeric)` function is dropped.
  - `public.record_bag_check(p_bag_notes jsonb) returns void`: admins only (42501), stores a `bag_check` row with `bag_target`; no slip; doesn't change `cash_next_step`.
  - `cancel_order(p_order_id, p_reason)`: when the order is paid and the caller isn't an admin, a blank reason raises P0001 'give a reason for the refund'.

- [ ] **Step 1: Write the failing pgTAP tests** in `cash_count.test.sql` (plan(12)). Reuse the fixtures and role-switching style of `cash_slips.test.sql`.
  - `record_cash_count('opening', null, '{"500":2,"100":8,"50":6,"20":5}')` lives; the row has `change_bag = 2200`, `income = 0`, `bag_target = 2200`.
  - A close with drawer `{"1000":2,"500":1,"100":3,"50":5,"20":2}` stores `income = 3090`.
  - Refused with 'whole number': `{"100":"3"}`, `{"100":-1}`, `{"100":1.5}`, `{"100":1000}`, `{"10":4}`.
  - A close with null drawer notes is refused ('%both%').
  - Staff calling `record_bag_check` → 42501; an admin's call stores a `bag_check` row and `cash_next_step()->>'next'` is unchanged.
  - After an admin sets `cash_settings` `bagAmount` to 3000, the next count stores `bag_target = 3000`.
  - Staff `cancel_order` on a paid order with reason `'  '` throws '%reason%'; with 'customer left' lives; staff cancel of an unpaid order with null reason lives.
- [ ] **Step 2: Run** `supabase test db` → the new file fails (function does not exist).
- [ ] **Step 3: Write the migration** with the interfaces above. `cash_settings` writes go through the existing `app_settings` admin RLS; add the `cash_settings` key's default row with `on conflict do nothing`.
- [ ] **Step 4: Update the old tests** to the notes signature, keeping their amounts: `('opening', 2200, 0)` → `('opening', null, '{"100":22}')`; `('close', 2100, 4000)` → `('close', '{"1000":4}', '{"100":21}')`; `('close', 2000, 1500)` → `('close', '{"1000":1,"500":1}', '{"100":20}')`; `('close', 2200, 3000)` → `('close', '{"1000":3}', '{"100":22}')`.
- [ ] **Step 5: Run** `supabase db reset && supabase test db` → all files pass (384 + 12).
- [ ] **Step 6: Commit** `feat(cash): count by note, bag checks, cash settings, refund reasons`.

### Task 2: Note helpers, API and queries

**Files:**
- Create: `src/utils/cashNotes.js`, `src/utils/__tests__/cashNotes.test.js`
- Modify: `src/api/cash.js`, `src/queries/cash.js`, `src/api/__tests__/` (if the cash api has tests there)

**Interfaces:**
- Consumes: Task 1 functions.
- Produces:
  - `NOTES = [1000, 500, 100, 50, 20]`; `notesTotal(notes) -> number`; `smallNotesTotal(notes) -> number` (100 + 50 + 20); `emptyNotes() -> {1000:0,…}`; `isCoinBuy(expense) -> boolean`; `COIN_NAME = "Coins"`.
  - api: `recordCashCount({ kind, drawerNotes, bagNotes })`, `recordBagCheck(bagNotes)`, `getCashSettings()`, `saveCashSettings({ bagAmount, coinMargin, smallNotesLevel })`.
  - queries: `useRecordCashCount()`, `useRecordBagCheck()`, `useCashSettings()`, `useSaveCashSettings()`.
- [ ] **Step 1: Failing tests:** `notesTotal({1000:2,500:1,100:3,50:5,20:2}) === 3090`; `notesTotal(null) === 0`; `smallNotesTotal({1000:1,100:3,50:2,20:5}) === 500`; `isCoinBuy({description:" coins ", paid_by:"cash_drawer"}) === true`; `isCoinBuy({description:"Coins", paid_by:"admin_transfer"}) === false`; `isCoinBuy({description:"Coin bag"}) === false`.
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/cashNotes.test.js` → FAIL.
- [ ] **Step 3: Implement** the helpers and the api/query functions (rpc names `record_cash_count` with `p_kind, p_drawer_notes, p_bag_notes`; `record_bag_check` with `p_bag_notes`; `cash_settings`; settings save is an upsert on `app_settings` key `cash_settings`). Zero counts are dropped from the JSON sent.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `feat(cash): note helpers and cash api`.

### Task 3: Cash logic: bag and drawer checks

**Files:**
- Modify: `src/utils/cashLogic.js`, `src/utils/__tests__/cashLogic.test.js`

**Interfaces:**
- Consumes: `notesTotal`, `smallNotesTotal`, `isCoinBuy` (Task 2).
- Produces: `cashDay({ records, orders, expenses, settings })` still returns `{ opening, missingOpening, sessions, afterClose, refills }`, and when the day's closes carry notes (`byNote: true`) each session also has:
  - `drawer: { expected, counted, variance, status }` with `expected = cashSales − refunds − expenses` (coin buys included), from ฿0; `status` ∈ `"balanced" | "margin" | "short" | "over" | "open"`.
  - `bag: { target, counted, variance, status }` from the close row's `bag_target` and `change_bag`; no margin.
  - `coinBuys` (total) and `refunded` rows carrying `cancel_reason`.
  - Day level: `bagMix` (latest notes of the day's last bag count or admin check), `smallNotes`, `lowSmallNotes` (smallNotes < settings.smallNotesLevel), `bagChecks` (admin rows).
- Also: `bagCheckWindow(records, check) -> rows`: the staff counts (opening/close) after the previous `bag_check` and before `check`, whose `change_bag === bag_target`.
- `dayStatus` uses the worst of drawer and bag statuses; `margin` ranks with `balanced`.
- [ ] **Step 1: Failing tests:**
  - drawer from ฿0: sales 4,000, a ฿300 drawer expense, a ฿200 coin buy, counted 3,500 → expected 3,500, `balanced`.
  - counted 3,560 with margin 100 → `margin`; counted 3,600 → `over` (exactly the margin); counted 3,390 → `short`.
  - bag counted 2,000 against target 2,200 → `short`, variance −200.
  - a day whose rows have no notes → `byNote` false and the old `expected`/`variance` unchanged (existing tests still pass untouched).
  - `lowSmallNotes` true for a bag of `{1000:1,500:1,100:5}` with level 1000.
  - `bagCheckWindow` lists the two staff counts that said 2,200 since the last admin check, not the one that said 2,100.
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/cashLogic.test.js` → new tests FAIL.
- [ ] **Step 3: Implement** in `cashLogic.js`; keep the old path for rows without notes.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(cash): bag and drawer checks by note`.

### Task 4: Count cash page

**Files:**
- Create: `src/pages/CountCash.jsx`, `src/components/cash/NoteCounter.jsx`, `src/pages/__tests__/CountCash.test.jsx`, `src/components/cash/__tests__/NoteCounter.test.jsx`
- Modify: `src/router.jsx`, `src/components/shell/nav.js`, `src/components/shell/SidebarNav.jsx`, `src/utils/roles.js`, `src/pages/Orders.jsx`
- Delete: `src/components/cash/CashCount.jsx` and its test (the `reminderDue` import moves to the sidebar)

**Interfaces:**
- Consumes: `useCashNextStep`, `useRecordCashCount`, `NOTES`, `notesTotal`, `reminderDue`.
- Produces: route `/count-cash` (`ProtectedRoute`, no role), nav item `{ name: "Count cash", path: "/count-cash", icon: Banknote }` first in the Money group; `allowedPathsFor` adds `/count-cash` whenever the result includes `/orders`; `MODULE_PATHS.pos` gains `/count-cash`; the sidebar dot for `/count-cash` is `reminderDue(step)`.
- `NoteCounter({ value, onChange })`: `value` is `{1000:n,…}`. Renders the box (`role="group"`, label "Notes counted"), a row per note with "× n", its value and a − button (`aria-label="Take one {note} out"`), and the rail of note buttons (`aria-label="Add one {note}"`). Matches the mockup's look exactly.
- [ ] **Step 1: Failing tests (NoteCounter):**
  - clicking "Add one 100" calls `onChange` with 100 → 1;
  - "Take one 50 out" is disabled at 0 and lowers 50 by one otherwise;
  - pointerdown on the 20 note, pointermove into the box, then 550 ms and 2 further ticks with fake timers → 20 increased by 3; pointermove outside the box → no more adds; pointercancel removes the floating note (`document.querySelector(".drag")` is null).
- [ ] **Step 2: Failing tests (CountCash page):**
  - step `opening` → title "Opening count", no Drawer tab, "Save count" sends `{ kind: "opening", drawerNotes: null, bagNotes }`;
  - step `close` with `closes: 1` → "Close the evening"; the button reads "Next: change bag", then "Save count"; saving sends both notes;
  - "Save count" is disabled while the current tab's total is ฿0;
  - after success: "Evening count saved", "The slip is printing. Roll the drawer money with it.", both totals, "Back to orders";
  - step `done` → "Both sessions are counted today.";
  - on error the toast shows the message and the counts stay.
- [ ] **Step 3: Run** `npx vitest run src/components/cash src/pages/__tests__/CountCash.test.jsx` → FAIL.
- [ ] **Step 4: Implement** the page and component (pointer events with `setPointerCapture`, hold repeat 550 ms then ×0.8 down to 90 ms, `navigator.vibrate?.(8)`); wire route, nav, roles, sidebar dot; remove `CashButton` from `Orders.jsx`.
- [ ] **Step 5: Run** the full suite `npx vitest run` → PASS.
- [ ] **Step 6: Commit** `feat(cash): Count cash page with draggable notes`.

### Task 5: Coin buys in expenses

**Files:**
- Modify: `src/components/expenses/ExpenseSheet.jsx` (SuggestionStrip), `src/pages/DailyExpenses.jsx`, `src/api/dashboard.js` or its consumer, and their tests

**Interfaces:**
- Consumes: `COIN_NAME`, `isCoinBuy`.
- [ ] **Step 1: Failing tests:** the strip's first chip is "Coins" even with no past coin expense, and picking it fills the description "Coins" and sets paid from drawer; Daily expenses' day and range totals leave out a coin buy (rows of ฿300 + a ฿200 coin buy → total ฿300, count 1) but still list the row; the Dashboard expense total leaves it out.
- [ ] **Step 2: Run** the touched test files → FAIL.
- [ ] **Step 3: Implement.** Filter with `isCoinBuy` before `rangeTotals` and in the dashboard expense sum.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(expenses): Coins chip; coin buys left out of totals`.

### Task 6: Refund reason on the POS

**Files:**
- Modify: `src/components/orders/OrderSheet.jsx`, `src/components/orders/TakeawayModal.jsx`, `src/components/orders/ActiveOrdersTab.jsx`, their tests

**Interfaces:**
- Consumes: `useCancelOrder` with `{ id, reason }` (already supported by `cancelOrder(id, reason)`); `useAuth().isAdmin`.
- [ ] **Step 1: Failing tests:** for a paid order and a staff user, "Refund bill" shows a "Reason for the refund" field and "Confirm refund" is disabled until it has text; confirming calls cancel with `{ id, reason: "customer left" }`; for an admin or an unpaid order no field shows and cancel is called without a reason.
- [ ] **Step 2: Run** the three test files → FAIL.
- [ ] **Step 3: Implement** in all three places with the same field (the kit's `Field`/input).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(orders): staff give a reason to refund a paid order`.

### Task 7: Admin Cash page (gated)

**Files:** decided by the approved mockup; expected `src/pages/Cash.jsx` and its test, plus a settings sheet for bag amount, coin margin and small-notes level.

- [ ] **Step 1:** Make an editable mockup of the changed Cash page with impeccable (session rows with drawer and bag answers, the session sheet with note mixes, coin buys, refunds with reasons, the admin bag count with its window list, the small-notes warning, the three settings). Show it to Damian.
- [ ] **Step 2:** Stop until Damian approves it. Then write this task's tests from the approved mockup (one per element above, using Task 3's fields), watch them fail, build to match exactly, run the suite, commit `feat(cash): admin Cash page by note`.

### Task 9: Database: refund photos and cancel tickets

**Files:** Create `supabase/migrations/20261213230000_refund_photo_cancel_ticket.sql`, `supabase/tests/database/cancel_ticket.test.sql`; modify `supabase/functions/purge-proofs/index.ts`.

**Interfaces:**
- Produces: bucket `refund-photos` (private; insert `can_use('pos')`, select `is_admin()`), `orders.refund_photo_path text`, `orders.cancelled_by_name text`; `cancel_order(p_order_id uuid, p_reason text default null, p_photo_path text default null)` (staff + paid → reason and photo required, P0001 'give a reason and a photo for the refund'; path must start with the order id); table `cancel_tickets(id, order_no, table_no, customer_name, ordered_at, submitted_by, cancelled_by, cancelled_at, status, created_at, printed_at)` like `cash_slips` (admins select, realtime); `due_refund_photos()` for the purge function (files older than 60 days).
- In `cancel_order`: the order's latest `print_jobs` row by `order_no`: `done` or `printing` → insert a `cancel_tickets` row; `pending` → `update print_jobs set status = 'failed' where id = … and status = 'pending'`; otherwise nothing.
- [ ] **Step 1: Failing pgTAP** (plan 9): staff refund without photo refused; with photo outside the order folder refused; with both lives and stores the path; admin refund needs neither; printed ticket → one cancel ticket with order no, table, submitted by, cancelled by; pending ticket → the print job is `failed` and no cancel ticket; no print job → nothing; POS cannot read `cancel_tickets`; `due_refund_photos()` lists a 61-day-old file, not a 59-day-old one.
- [ ] **Step 2–4:** run (fail), write the migration and the purge change, `supabase db reset && supabase test db` → all pass.
- [ ] **Step 5: Commit** `feat(orders): refund photos and kitchen cancel tickets`.

### Task 10: POS refund photo

**Files:** Modify `src/components/orders/RefundReason.jsx`, `src/utils/refundReason.js`, `src/api/orders.js`, `src/queries/orders.js`, the three refund screens and their tests.

**Interfaces:**
- `uploadRefundPhoto(orderId, file) -> path` in `src/api/orders.js` (shrinks like the delivery proof, uploads to `refund-photos/<order id>/<uuid>.jpg`); `cancelArgs(id, needed, reason, photoPath)`.
- [ ] **Step 1: Failing tests:** staff refund shows "Reason for the refund" and "Take a photo"; Confirm stays disabled until both; confirming uploads first, then cancels with `{ id, reason, photoPath }`; an upload failure shows a toast and doesn't cancel; admins see neither.
- [ ] **Step 2–4:** run (fail), implement, run → pass. **Step 5: Commit** `feat(orders): refund photo on the POS`.

### Task 11: Print-bridge cancel ticket

**Files:** `/Users/damianaung/Code/print-bridge/index.js` on branch `feat/cash-slips`.
- [ ] **Step 1:** Add `printCancelTicket(t)`: "ORDER CANCEL" at the cash slip's biggest size, then order number, table or customer, "Ordered" date and time, "Submitted by", "Cancelled by" and time, in Asia/Bangkok time; add `cancel_tickets` to `QUEUES` and the realtime channel. No npm changes.
- [ ] **Step 2:** `node --check index.js` → no output. Commit `feat: kitchen cancel ticket`. Push only with Damian's OK.

### Task 8: Release readiness

**Files:** Modify `docs/overhaul/release-runbook.md`, `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`

- [ ] **Step 1:** Re-run the production rehearsal (`/private/tmp/claude-501/s/212959088311/scratchpad/rehearse.sh` or a fresh dump into `exports/`, read only) with the new migration; expected: all migrations apply, the checks from the runbook return their known values.
- [ ] **Step 2:** Add to the runbook's smoke test: a staff opening count on Count cash, an evening close by note (one slip prints), an admin bag check, a staff refund with photo (one cancel ticket prints). Add the `refund-photos` bucket check and the bridge's cancel tickets to the laptop update step.
- [ ] **Step 3:** `supabase db reset && supabase test db` and `npx vitest run` → all pass. Commit `docs(release): count by note in the runbook`.
