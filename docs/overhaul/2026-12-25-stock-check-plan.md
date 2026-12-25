# Stock Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, Damian's standing choice). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct stock counts, "cooking again" with a longer wait, and dine-in priority until Approve.

**Architecture:** The database owns the sums and states (`stock_moves`, `stock_left`, `stock_answer`, `hold_stock`). The `messenger` function owns side effects (sending carts back, Telegram). The three front ends only draw what `stock_left`, `stock_board`, `order_page_menu` and `get_order_status` return.

**Tech Stack:** Postgres (Supabase), Deno edge function, React 19, TanStack Query, vitest, pgTAP.

**Spec:** `docs/overhaul/2026-12-25-stock-check-design.md`, mockup `docs/overhaul/mockups/2026-12-25-stock-check.html`

## Global Constraints
- Branch `feat/stock-check` from `develop`. Production only after 22:00 Mon–Sat or on Sunday, with Damian's go.
- Local database: load migrations with psql in the container. Never `supabase db reset`. Never serve with `supabase/functions/.env`.
- Never touch `print_jobs` or `src/services/printerService.js`.
- Roles come from `jwt_role()` / `app_metadata`, never `user_metadata`.
- Presets exactly 5, 10, 15, 20, 30, 45, 60 (shown "1 hour"). "Cooking", never "Frying". Never "rider". Burmese: no ရှင့်, no ။.
- Screens match the mockup exactly; Burmese and English copy is taken from it.
- Replaced SQL functions start from their newest definition (`pg_get_functiondef` on the local database), not an older migration.
- No browser tests: Damian checks by hand.

## Review Focus
1. Two phones answer the same card: the second gets "Already handled" and changes nothing (Tasks 2, 4).
2. A table buys the last ones while an admin taps Approve: the customer goes back to the cart, never to payment (Tasks 2, 4).
3. An order opened before the count is edited after it: only the difference comes off (Task 1).
4. The batch is smaller than what was ordered: a paid order is never cancelled (Task 4).
5. The timer ran out and nobody counted: still orderable at 5 minutes, and cleared at 07:00 (Tasks 2, 3, 5).

---

### Task 1: The ledger

**Files:** Create `supabase/migrations/20261226100000_stock_moves.sql`, `supabase/tests/database/stock_moves.test.sql`. Modify `supabase/tests/database/stock_counts.test.sql`.

**Interfaces — Produces:** `stock_moves(id, order_id → orders on delete cascade, menu_item_id, qty int, at timestamptz default now())`, RLS on, no grants to anon/authenticated; indexes on `order_id` and `at`. `stock_sold(p_kind text, p_id uuid, p_since timestamptz) returns int`.

- [ ] **Step 1: Failing pgTAP tests**, through `create_order` / `update_order_lines` / `combine_orders`, counts set with `set_stock`:
  - `an edited older order takes only the difference`: order ×2 before the count of 10, edited to ×5 → left 7
  - `an edit that changes nothing changes nothing`: re-saved ×2 → left 10
  - `extras and set parts count per parent`: ×2 mohinga with one topping → 2 toppings used
  - `cancelling gives it back`; `combining keeps it deducted once`; `undoing the combine keeps it deducted once`
- [ ] **Step 2: Run** `docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -f - < supabase/tests/database/stock_moves.test.sql`. Expected: FAIL, `stock_moves` does not exist.
- [ ] **Step 3: Migration.**
  - `write_order_lines`: before its delete, insert the order's lines as negative moves; at the end insert the new lines as positive ones. A child's quantity is multiplied by its parent's.
  - `stock_sold` sums `qty × uses` for moves with `at >= p_since` whose order is not cancelled, or is cancelled with `combined_into` pointing at an order that isn't.
  - `stock_left` uses `stock_sold`; same columns for now.
  - Backfill: one positive move per line, `at = orders.created_at`, for orders that are open or from the last 2 days.
- [ ] **Step 4: Move the fixtures** in `stock_counts.test.sql` that insert `order_lines` by hand to matching `stock_moves` rows. Run both files. Expected: PASS.
- [ ] **Step 5: Commit** `feat: stock ledger, edited orders are deducted`

### Task 2: Switches, states, answers, keeping food

**Files:** Create `supabase/migrations/20261226101000_stock_states.sql`, `supabase/tests/database/stock_states.test.sql`. Modify `stock_counts.test.sql`, `order_requests.test.sql`.

**Interfaces — Consumes:** `stock_sold`. **Produces:**
- `shared_items` columns: `counted bool not null default false`, `refill bool not null default false`, `cook_at`, `cook_until`, `asked_at timestamptz`, `no_more bool not null default false`, `sounded int not null default 0`; `stock_holds.created_at timestamptz not null default now()`
- `stock_left(p_draft uuid) → (kind, source_id, name, count, left, held_until, state text, cook_until timestamptz, kept int)`. `kept` = food held for app orders. While `cooking`, `left` is 0.
- `set_stock(p_kind, p_id, p_count)`: 3 arguments, staff and admins
- `stock_answer(p_id uuid, p_action text, p_n int) returns boolean`, service role only. `cook` (a preset) and `done` need state `out`; `more` (+5) and `ready` need `cooking`; `count` needs `out`, `cooking` or no count yet; otherwise false. `set` (Menu management) always works, and null clears the count
- `hold_stock(p_draft uuid, p_needs jsonb, p_minutes int) returns jsonb`: `[]`, or `[{kind, source_id, name, need, left}]` and nothing kept; service role only. `p_needs` is what `sourceNeeds()` builds
- `stock_tick() returns void`: starts and repeats the sounds

- [ ] **Step 1: Failing pgTAP tests:**
  - `an uncounted item has no sources`; `a ticked dish with no shared item still counts itself`
  - states: 5 left → `ok`; 0 with refill → `out`; 0 without refill → `done`; `cook` 15 → `cooking`; past `cook_until` → still `cooking`; `done` → `done`
  - `cook` with 7 minutes raises; the second `cook` returns false and keeps the first time; a second `count` returns false while `set` still works; `more` twice adds 10; `more` when overdue gives 5 minutes from now
  - `the batch count takes off what was ordered while it cooked`: cook, order 2, keep 3, count 25 → left 20
  - `an order approved before the cooking started does not come off the new batch`
  - `hold_stock keeps nothing when short`: left 1, need 3 → one row back, no holds; a cooking item is kept without a check
  - `staff can set stock`; a device login gets 42501
  - `the daily job clears cooking, no more and counts`
  - `stock_tick sounds once at 0, then each minute, 3 in all`; it closes the question when stock comes back
- [ ] **Step 2: Run them.** Expected: FAIL, column `counted` does not exist.
- [ ] **Step 3: Migration.**
  - `stock_sources` adds `counted` to the shared part; the dish part is unchanged. Turning `counted` off clears the count and the cooking.
  - `hold_stock` locks its `shared_items` / `menu_items` rows `for update` in id order, replaces the draft's holds, and drops `keep_holds`. `set_stock` no longer keeps anything.
  - `count`, `set` and `set_stock` stamp `stock_set_at = coalesce(cook_at, now())` and clear `cook_at`, `cook_until`, `no_more`, `asked_at`, `sounded`.
  - `bot_place_order`: when a source of a dish is cooking and the draft's hold is older than `cook_at`, that dish's move gets the hold's `created_at`.
  - `stock_tick` runs at the end of `write_order_lines`, `hold_stock`, `set_stock` and `stock_answer`, inside an exception block so it can never stop an order; and every minute from cron job `stock-tick`.
  - Recreate the 07:00 job with the new columns, and delete moves older than 2 days.
- [ ] **Step 4: Run all database tests that touch stock and orders** (`stock_*`, `order_*`, `create_order`, `combine_orders`, `security`, `lockdown`). Expected: PASS.
- [ ] **Step 5: Commit** `feat: counted and cooked-again items, food kept only at Approve`

### Task 3: What the screens read

**Files:** Create `supabase/migrations/20261226102000_stock_reads.sql`, `supabase/tests/database/stock_reads.test.sql`.

**Interfaces — Consumes:** `stock_left`, `stock_sold`. **Produces:**
- `stock_board() returns jsonb` (staff, admin): `{asks: [as stock_checks today, for every role], items: [{id, name, state, since, until, ordered}]}` with only `out` and `cooking` items. `ordered` = sold since `cook_at` + kept. Replaces `stock_checks()`, which Task 7 drops.
- `order_page_menu` items gain `cook_until` (latest of the dish's cooking sources) and `out`: `"today"`, `"soon"` or null. `left` comes only from sources that aren't cooking.
- `get_order_status` gains `cooking: [{name, name_english, until}]`: items this pending order waits for (it has moves since that item's `cook_at`).

- [ ] **Step 1: Failing pgTAP tests:** staff and admin see the same board and a device gets 42501; a dish with one cooking and one plentiful source has `cook_until` and the plentiful `left`; `soon` before a time is picked; `today` when done; an order made before the cooking has `cooking = []`, one made during it has the item, and it empties when the batch is counted or the order is ready.
- [ ] **Step 2: Run.** Expected: FAIL, `stock_board` does not exist.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run, with `order_page.test.sql` and `order_status.test.sql`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: stock board, cooking times in the menu and order status`

### Task 4: Pillow: submit, Approve, answers

**Files:** Modify `supabase/functions/messenger/page.ts`, `index.ts`, `page.test.ts`.

**Interfaces — Consumes:** Task 2 and 3 functions. **Produces:**
- `StockRow` gains `state: "ok" | "out" | "cooking" | "done"`. `overCount` ignores cooking sources; `asks` treats them as known.
- `batchShort(missing: number, drafts: {id, status, stage_at, need}[]) → {back: string[], missing: number}`: `pay_wait` only, newest approval first
- POS routes: `count {draft, index, n}` with a number only, either role; `stock {item, action, n}`, either role; `approve` answers 409 `{code: "short", short: [{name, need, left}]}`
- `clockActions(d, now, clock)`: no `handover`

- [ ] **Step 1: Failing vitest tests:** `a cooking item is never over`; `a cooking item is not asked about`; `batchShort sends back the newest unpaid first and stops when it fits`; `batchShort never sends back a slip`, leaving `missing` above 0; `the speaker sounds at 0, 1 and 2 minutes, with no hand-over`.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/messenger`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `pagePlace`: ask about every uncounted source (the ticked-dish filter goes); `count_with` is no longer set.
  - `countAnswer`: `set_stock`, then answer the same open question in every waiting request, so one count closes them all. No hold after a count.
  - `approveDraft`: `hold_stock` 35 min first. Short → the send-back `countAnswer` uses today (shared helper `backToCart(db, d)`), and the caller gets `short`. If the save then loses to someone else and the request was cancelled, release the holds. The Telegram Approve button answers "Not enough left".
  - Slip: extend the holds to 20 more minutes, without a check.
  - `stock` route: `stock_answer`; false → 409 `no_longer`. After `count` or `set`, when more was ordered than counted: `batchShort`, `backToCart` for each, and one Admins message if anyone was sent back or something is still missing.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: stock checked again at Approve, cooking answers`

### Task 5: Order App and status page

**Files:** Modify `src/order/logic.js`, `App.jsx`, `screens/Menu.jsx`, `screens/Flow.jsx`, `i18n.js`, `order.css`; `src/track/hero.js`, `OrderStatus.jsx`, `i18n.js`, `status.css`; `src/order/screens/Orders.jsx`; their tests.

**Interfaces — Consumes:** `cook_until`, `out`, `cooking`. **Produces:** `waitMin(until, now) → number` in `src/utils/waitingTimeUtils.js` (rounded up, never under 5); `cartWait(cart, byId, now) → {lines: {[key]: number}, total: number}` in `logic.js`, `total` being the longest, not the sum.

- [ ] **Step 1: Failing tests:** `waitMin` 12:40 → 13, overdue → 5; `cartWait` counts extras and set choices, longest wins, 0 when nothing cooks; `addCap` is Infinity for a cooking dish and 0 for `soon` and `today`; `heroOf` with a quiet kitchen and 12 minutes → "22–27"; unchanged with `cooking: []`; the menu row shows each of the three states; `place()` answered with `over` opens the cart with the line marked.
- [ ] **Step 2: Run** `npx vitest run src/order src/track src/utils`. Expected: FAIL.
- [ ] **Step 3: Implement** from the mockup: Dish list, Cart with a cooking item, After paying, Cart sent back. `place()` handles `over` as `continueCart` does. A cart sent back by Approve fills `over` from the refreshed menu. The status page also gets its Thai line. Minutes refresh with the page's existing polling.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: order a cooking item with its waiting time`

### Task 6: POS dishes and the Stock Check card

**Files:** Create `src/components/requests/StockCard.jsx`, `src/api/stock.js`, `src/queries/stock.js`, `src/components/requests/__tests__/StockCard.test.jsx`. Modify `StockCheckSection.jsx`, `countLogic.js`, `RequestSheet.jsx`, `requestLogic.js`, `src/components/orders/ActiveOrdersTab.jsx`, `src/components/orders/new/{MenuCard,MenuPanel}.jsx`, `newOrderLogic.js`, `src/api/menu.js`, `src/queries/{menu,realtime,requests}.js`. Delete `CountBar.jsx`. Update their tests.

**Interfaces — Consumes:** `stock_board`, `stock_left`, routes `count`, `stock`. **Produces:** query key `["stock"]`; `withStock(menu, rows)` in `src/api/menu.js`, adding `left`, `kept`, `cook_until`, `out` to each dish; `COOK_MINUTES = [5, 10, 15, 20, 30, 45, 60]`.

- [ ] **Step 1: Failing tests:**
  - the card: a number is required and starts empty; 25 can be sent; the seven presets and no "Other"; Cooking is off until a time is picked; "+5 min" and "Ready now"; the ready card shows "5 are already ordered, so 20 to sell"; `no_longer` closes the card quietly
  - admins and staff both get the section
  - the dish card: "12 left", "0 left · 3 for app order", "Cooking · 12 min" still tappable, "Sold out"
  - `shop:orders`, `shop:menu` and `shop:requests` each refresh `["stock"]`
  - the request sheet: "Waits for the new batch", and "Not enough left" after a `short` answer
- [ ] **Step 2: Run** `npx vitest run src/components src/queries src/api`. Expected: FAIL.
- [ ] **Step 3: Implement** from the mockup. `stock_left` leaves `listMenuItems` for its own small query, merged in `useMenuItems`, so a sale refreshes one short list and not the whole menu.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: stock check card for everyone, what's left on each dish`

### Task 7: Menu management, settings, clean-up

**Files:** Modify `src/components/menu/{SharedItemsCard,SharedItemSheet,DishPage}.jsx`, `src/api/sharedItems.js`, `src/queries/menu.js`, `src/pages/settings/PillowPage.jsx`, tests. Create `supabase/migrations/20261226103000_stock_cleanup.sql`.

- [ ] **Step 1: Failing tests:** the list shows "12 left · 3 dishes", "Sold out today · …", "Not counted · …"; "Count this item" off hides the other two rows; Save sends `counted` and `refill`; a changed "Left today" on a shared item goes through the `stock` route as `set`, blank as null; the stock check tick shows only on a dish with no shared item; the hand-over switch is gone.
- [ ] **Step 2: Run** `npx vitest run src/components/menu src/pages/settings`. Expected: FAIL.
- [ ] **Step 3: Implement** from the mockup. The migration drops `stock_checks()` and removes `stock_handover` from the settings.
- [ ] **Step 4: Run** `npx vitest run && npm run lint && npm run build`, and every database test. Expected: all pass.
- [ ] **Step 5: Commit** `feat: count and cook-again switches in Menu`

## Finish
- [ ] Update PROJECT-CONTEXT.md, the two logs, and `docs/overhaul/release-runbook.md`.
- [ ] Tell Damian what to try by hand. The final review runs only after he approves.

## Release (only with Damian's go, shop closed)
1. `supabase db push --linked` (all four migrations).
2. Turn on the switches in production: drumsticks both; giant chicken and dough sticks counted only. Until then nothing shared is counted.
3. Deploy `messenger`, then merge `develop` → `main`.
4. When Netlify is live, reload the shop's phones: an old POS page can't answer stock checks any more.
