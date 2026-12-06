# Phase 3 (order core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every sold item, extra and combo member becomes a row in `order_lines`, and orders are written only through database functions that do the money, numbering, ticket and status rules in one transaction.

**Architecture:** Three shippable stages (design 5.11). Stage 1 fixes order numbers, statuses and the review clean-ups with old pages still working. Stage 2 adds the tables, the functions, the history backfill and a sync trigger for old pages, and ships the new frontend. Stage 3 removes the old columns, policies and enums.

**Tech Stack:** Supabase Postgres 17 (plpgsql, pgTAP, pg_cron, Realtime broadcast), React 19, Zustand, Vitest, Netlify.

**Spec:** `docs/overhaul/phase3-design.md` (approved by Damian 2026-12-06). Read it first; section numbers below (5.1, 5.4 …) point into it.

## Global Constraints

- Production changes (`supabase db push`, Netlify merge of DB-dependent code) only after 22:00 Mon–Sat or any time Sunday, Asia/Bangkok, and only after Damian's explicit go. Each stage ends with its own go.
- Test every migration on the local stack first: `npm run test:db` (resets the DB from migrations, runs pgTAP and the e2e scripts). No paid Supabase branches.
- `print_jobs` columns, types and meaning stay exactly as they are. Bridge reference: `/Users/damianaung/Code/print-bridge/index.js` (prints `job.payment_method || "Cash"`, listens for `status=eq.pending`).
- Every new function: `security definer`, `set search_path = ''`, fully qualified names, `revoke execute … from public, anon`, `grant execute … to authenticated`, and its first statement refuses the call unless `(select public.can_use('pos'))`.
- Never read roles from `user_metadata`. `auth.uid()` and `app_metadata` only.
- No `cascade` on drops. Views are `security_invoker = true`.
- Money is `numeric(10,2)`. Bangkok day = `(created_at at time zone 'Asia/Bangkok')::date`.
- Log each task's outcome in `docs/overhaul/LOG.md` and `CONVERSATION.md` (project rule).
- macOS: `grep -E` for alternation; there's no `psql`, so use `docker exec -i supabase_db_shal-phyoke-admin psql -U postgres`.

## Plan calls (decisions the design left open, made here)

1. **`orders.payment_method` keeps the existing enum** `public.payment_method` (which still has `unpaid`), restricted by a CHECK to `cash`/`qr`/null. `print_jobs.payment_method` uses the same enum and must not change, and unpaid tickets keep printing the word `unpaid` (167 such rows exist).
2. **The status column keeps its name `pos_order_status`.** Stage 3 swaps its type to the new enum `order_status`. Renaming it would mean changing every query twice.
3. **The unique order-number index ships in stage 1**, not stage 3. Once the counter exists it's safe, and the rigidity comes sooner.
4. **The `orders_broadcast_trigger` is dropped in stage 1.** Nothing listens to it. `orders` leaves the realtime publication only in stage 3, because old pages still listen to row changes in stage 2.
5. **The total/discount CHECKs are added in stage 3, `not valid`.** Old pages compute totals in the browser until then, and 7 historical orders already break the formula.
6. **The 4 `Combo`-category combos** take the category of their first member, and the menu screen shows combos in their own group by `is_combo`. **The `Other` and `Discontinued` values** go in stage 3, once no rows use them.
7. **`served_by` is renamed to `created_by` in stage 2.** No frontend code reads or writes it.
8. **Combo edits made by an old page during stage 2** aren't synced into `combo_members`. They are rare, and devices reload. Re-save a combo if one is edited in that window.
9. **"Reset all trips"** stays available to POS accounts, as today, as the function `reset_all_trips()`.
10. **Delivery completion rule:** a delivery order may complete only when `delivery_trip_id is not null or delivery_provider = 'bolt'`. Both of today's assign paths set one of these.
11. **History notes keep their old text,** extra names included. Only new orders keep extras out of `note`.

## Review Focus

1. **Two tablets placing orders at the same instant** must get different, consecutive numbers. Pinned by `supabase/tests/orders.e2e.mjs` (Task 13).
2. **A double tap on "Place order", or a retry after a timeout,** must give one order and one ticket. Pinned in Task 7 (`create_order: same client_request_id returns same order, one print job`).
3. **An order placed just after midnight Bangkok** (17:00–23:59 UTC) must carry the Bangkok date and restart at `-001`. Pinned in Task 1.
4. **The kitchen ticket for a new order must be byte-identical** to what `sendToKitchenPrinter` writes today for the same cart, except that extras come first in the note. Pinned in Task 7 (golden ticket test) and by the fake-printer run in Tasks 14 and 21.
5. **A device on an old page during stage 2** creates, edits, pays and refunds orders, and the lines and reports stay right. Pinned in Task 8 (sync trigger tests) and Task 4 (status normalizer tests).

---

# Part 1 — Stage 1: quick fixes (old pages keep working)

### Task 1: Order numbers from a per-day counter

**Files:**
- Create: `supabase/migrations/<ts>_stage1_order_numbers.sql` (via `supabase migration new stage1_order_numbers`)
- Create: `supabase/tests/database/order_numbers.test.sql`

**Interfaces:**
- Produces: table `public.order_counters(day date primary key, last_number int not null)`; function `public.next_order_number(p_day date) returns text`; trigger function `public.set_order_number()` (replaced). Used by `create_order` (Task 7).

- [ ] **Step 1: Write the failing test** `order_numbers.test.sql`, as postgres, inside `begin … rollback`:
  - `is(next_order_number('2026-12-07'), 'ORD-20261207-001')`, then `-002`.
  - After 9 calls the 10th is `-010` and the 11th is `-011` (the old bug).
  - `-999` is followed by `ORD-20261207-1000` (at least 3 digits, never truncated).
  - Insert an order with `created_at = '2026-12-07 17:30+00'`: `order_number like 'ORD-20261208-%'`.
  - Two inserts with the same explicit `order_number` and `created_at >= cut-over` → `throws_ok(…, '23505')`.
  - `order_counters` is unreadable as `authenticated` (no grants).
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL, `function public.next_order_number(date) does not exist`.
- [ ] **Step 3: Write the migration.**
  - Create `order_counters` with RLS on, no policies, and `revoke all` from `anon, authenticated`.
  - `next_order_number(p_day)`: `insert … on conflict (day) do update set last_number = order_counters.last_number + 1 returning last_number`, then `'ORD-' || to_char(p_day,'YYYYMMDD') || '-' || lpad(n::text, 3, '0')` (`lpad` truncates, so use `greatest(3, length(n::text))`).
  - `set_order_number()`: `new.order_number := public.next_order_number((coalesce(new.created_at, now()) at time zone 'Asia/Bangkok')::date)`.
  - Seed today's counter: `max(split_part(order_number,'-',3)::int)` per Bangkok day, for days ≥ the current Bangkok day.
  - `create unique index orders_order_number_unique on public.orders(order_number) where created_at >= '<cut-over timestamptz literal, set when writing>'`.
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): order numbers from a per-day counter`.

### Task 2: Status compatibility (refunded, unpaid, out_for_delivery)

**Files:**
- Create: `supabase/migrations/<ts>_stage1_status_values.sql` (enum values only; `ALTER TYPE … ADD VALUE` can't share a transaction with their use)
- Create: `supabase/migrations/<ts>_stage1_status_data.sql`
- Create: `supabase/tests/database/order_status.test.sql`

**Interfaces:**
- Produces: `payment_status` value `refunded`; `pos_order_status` value `out_for_delivery`; trigger `orders_normalize_status` (before insert or update) calling `public.orders_normalize_status()`. Stage 3 (Task 22) drops it.

- [ ] **Step 1: Write the failing test** `order_status.test.sql`:
  - Insert an order with `payment_method='unpaid'` → stored `payment_method is null`, `payment_status='unpaid'`.
  - Update a paid cash order with `pos_order_status='refunded'` → stored `pos_order_status='cancelled'`, `payment_status='refunded'`, `payment_method='cash'`.
  - Update an unpaid order to `'cancelled'` → stays `payment_status='unpaid'`.
  - `throws_ok` inserting `payment_status='paid', payment_method=null` (`23514`).
  - `throws_ok` inserting `payment_status='unpaid', payment_method='cash'` (`23514`).
  - No row has `pos_order_status='refunded'` or `payment_method='unpaid'` after the migration.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write both migrations.**
  - **Values file:** `alter type public.payment_status add value 'refunded'`; `alter type public.pos_order_status add value 'out_for_delivery'`.
  - **Data file:**
    - `orders_normalize_status()` maps `refunded` → `cancelled` + `payment_status='refunded'`, and `unpaid` method → null.
    - Run the same mapping as one `update` over existing rows.
    - Before adding the CHECKs, list and fix rows breaking them (query production read-only first and log the counts).
    - Constraints `orders_payment_consistent check ((payment_status = 'unpaid') = (payment_method is null))` and `orders_payment_method_valid check (payment_method is distinct from 'unpaid')`.
    - `delivery_fee`: set nulls to 0, then `numeric(10,2) not null default 0`.
    - `created_at not null`, `updated_at not null`.
    - A `before update` trigger `orders_set_updated_at` using `public.update_updated_at_column()`.
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Frontend labels.**
  - `src/utils/processData.js`: refunded = `pos_order_status === 'cancelled' && payment_status === 'refunded'`. Cancelled excludes those.
  - `src/pages/Dashboard.jsx`: add `payment_status` to the select.
  - `src/components/orders/OrderHistoryTab.jsx`: the "Refunded" filter and labels read `payment_status === 'refunded'`; the history query stays `.in('pos_order_status', ['completed','cancelled'])`.
  - Update `src/utils/__tests__/processData.test.js` (the refunded fixture becomes `pos_order_status:'cancelled', payment_status:'refunded'`; expect `refundedCount 1`, `cancelledCount` unchanged).
- [ ] **Step 6: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(db): slim statuses with compatibility for old pages`.

### Task 3: Lighter customer triggers, drop the dead broadcast

**Files:**
- Create: `supabase/migrations/<ts>_stage1_order_triggers.sql`
- Modify: `supabase/tests/database/order_status.test.sql` (append)

- [ ] **Step 1: Write the failing tests** (append):
  - `trigger_is` / `pg_get_triggerdef` checks: `trg_orders_before_sync_customer` fires on `INSERT OR UPDATE OF customer_name, customer_phone, delivery_address` only.
  - `trg_orders_after_recalc_customer` fires on `INSERT OR DELETE OR UPDATE OF customer_id, pos_order_status`, with `WHEN (old.customer_id is distinct from new.customer_id or old.pos_order_status is distinct from new.pos_order_status)` (one trigger for update and one for insert/delete if the WHEN can't cover both).
  - **Behaviour:** updating only `payment_status` on a customer's order leaves `customers.updated_at` unchanged.
  - `hasnt_trigger('public','orders','orders_broadcast_trigger')`; `hasnt_function('public','orders_broadcast_changes')`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration:** drop and recreate both triggers with those column lists and WHEN clauses; drop the broadcast trigger, then its function.
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `perf(db): customer triggers only on relevant changes; drop unused broadcast`.

### Task 4: Database-review clean-ups (design 5.9)

**Files:**
- Create: `supabase/migrations/<ts>_stage1_review_cleanups.sql`
- Create: `supabase/tests/database/review_cleanups.test.sql`

- [ ] **Step 1: Write the failing test** `review_cleanups.test.sql`:
  - `has_index` for `print_jobs_pending_idx` and `delivery_pager_jobs_pending_idx` (both `where status = 'pending'`), `daily_expenses_recorded_by_idx` and `delivery_pager_jobs_order_id_idx`.
  - `hasnt_index` for `idx_employee_absences_employee_date`, `idx_menu_items_quick_note_ids`, `idx_menu_items_aliases`, `idx_daily_expenses_paid_by` and `idx_customers_last_order_at`.
  - `hasnt_view('public','menu_items_with_extras')`.
  - For each of `normalize_delivery_address`, `trg_sanitize_customer_before_write`, `search_customers`, `set_order_number`, `update_updated_at_column` and `get_customer_dashboard_overview`: `proconfig` contains `search_path=""`.
  - `function_privs_are` shows `trg_recalc_customer_after_order`, `trg_sync_order_customer` and `trg_sanitize_customer_before_write` not executable by `anon` or `authenticated`.
  - `col_type_is` `numeric(10,2)` on `menu_item_extras.additional_price`, `employees.daily_rate` and `employees.salary`.
  - `has_trigger` for `updated_at` on `employees`, `monthly_overheads`, `customers` and `quick_notes`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
  - For each `search_path` fix: `alter function … set search_path = ''`, and qualify every table name in that function's body (re-create the function body where it uses unqualified names).
  - **Before dropping the view, grep the app:** `grep -rn menu_items_with_extras src supabase/functions` must be empty.
- [ ] **Step 4: Run** `npm run test:db`, then the local advisors (`supabase db lint`). Expected: PASS; the advisors list no `function_search_path_mutable` or `security_definer_view` items.
- [ ] **Step 5: Commit** `chore(db): database-review clean-ups`.

### Task 5: Ship stage 1

**Files:**
- Create: `docs/overhaul/phase3-runbook.md` (stage 1 section; later stages append)

- [ ] **Step 1: Write the runbook in the `phase2-runbook.md` table format.**
  - **Before:** a data dump of `orders` to `exports/<date>-phase3-s1/`, and a drift check that the objects Tasks 1–4 touch exist on production.
  - **Push:** `supabase db push --dry-run` lists the 5 migrations; then push.
  - **Check:** the next real order number continues today's sequence; `pending` print jobs = 0.
  - **Damian:** one ticket prints; turn on leaked-password protection.
  - **Rollback:** reverse statements for each migration.
- [ ] **Step 2: Print test locally.** Run `node /Users/damianaung/Code/print-bridge/fake-printer.js` against the local stack (point it at the local URL and key as its README says). Place an order from the old frontend on `npm run dev`. Expected: the ticket renders with `#ORD-<today>-001`.
- [ ] **Step 3: Commit** the runbook, log it, open a PR `Phase 3 stage 1`, and ask Damian for review and the production go. **Stop here until he says go.**
- [ ] **Step 4:** After the go, in the window, follow the runbook. Log the result.

---

# Part 2 — Stage 2: lines, functions, new frontend

### Task 6: Menu: archive, combo members table

**Files:**
- Create: `supabase/migrations/<ts>_stage2_menu.sql`
- Create: `supabase/tests/database/menu.test.sql`

**Interfaces:**
- Produces: `menu_items.archived_at timestamptz`; table `public.combo_members(combo_id uuid, member_item_id uuid, quantity int not null default 1 check (quantity > 0), position smallint not null, primary key (combo_id, member_item_id))`. Read by Task 7 (expansion) and Task 16 (menu module).

- [ ] **Step 1: Write the failing test** `menu.test.sql`:
  - `combo_members` rows equal the JSON `combo_members` of a fixture combo (one row per entry, `quantity 1`, `position` = array order).
  - `throws_ok` inserting a `combo_members` row whose `combo_id` item has `is_combo = false`.
  - Deleting a menu item that is a combo member → `throws_ok '23503'`.
  - The cron command of `activate-menu-items-daily` contains `archived_at is null`.
  - No `menu_items` row has category `Discontinued` or `Combo`; every archived item has `is_active = false`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
  - **Columns:** `archived_at`, then the `combo_members` table, with RLS: select for `can_use('pos') or can_use('menu')`, writes for `can_use('menu')`, matching `menu_items`' current policies.
  - **Combo check:** a constraint trigger `combo_members_combo_check`.
  - **Backfill** from `jsonb_array_elements(combo_members) with ordinality`.
  - **Cron:** `cron.alter_job` on `activate-menu-items-daily` to `update public.menu_items set is_active = true where is_active = false and archived_at is null`.
  - **Discontinued items:** set `archived_at = now()`, `is_active = false`, and give each its most-sold history category from `order_items->>'category'`, else `Rice`. **First write the list (name → category) into the runbook for Damian to confirm.**
  - **Combo-category items:** the category of the first member (plan call 6).
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): archived menu items and combo_members table`.

### Task 7: `order_lines` and `create_order`

**Files:**
- Create: `supabase/migrations/<ts>_stage2_order_lines.sql`
- Create: `supabase/migrations/<ts>_stage2_create_order.sql`
- Create: `supabase/tests/database/order_lines.test.sql`
- Create: `supabase/tests/database/create_order.test.sql`

**Interfaces:**
- Produces:
  - **Table** `public.order_lines`, columns exactly as in design 5.1.
  - **Columns on `orders`:** `client_request_id uuid unique`, `created_by uuid` (renamed from `served_by`; FK `auth.users` on delete set null, indexed) and `created_by_name text`.
  - **Functions:**
    - `public.table_label(p_type public.order_type, p_table int) returns text` (immutable)
    - `public.write_order_lines(p_order_id uuid, p_lines jsonb) returns void`: internal, not granted. It deletes the order's lines, validates and inserts new ones, then sets `subtotal`, `total_amount` and `discount_share`.
    - `public.apply_discount_shares(p_order_id uuid) returns void`: internal
    - `public.kitchen_ticket_items(p_order_id uuid) returns jsonb`: internal
    - `public.enqueue_kitchen_ticket(p_order_id uuid, p_force boolean default false) returns void`: internal; skips when `not p_force` and `(select value->>'autoPrintKitchenTicket' from public.app_settings where key='sidebar_permissions')` isn't `'true'`
    - `public.reprint_kitchen_ticket(p_order_id uuid) returns void`: granted
    - `public.create_order(p jsonb) returns public.orders`: granted

- [ ] **Step 1: Write the failing `order_lines.test.sql`.** One `throws_ok` per rule:
  - an `item` line with a parent (`23514`)
  - an `extra` without a parent (`23514`)
  - an extra whose parent is an extra
  - a parent line from another order
  - a `combo_member` under a non-combo, or an item that isn't a member
  - `quantity 0`
  - `unit_price -1`
  - a duplicate `(order_id, parent_line_id, position)` (`23505`)
  - deleting a sold `menu_items` row (`23503`)
- [ ] **Step 2: Write the failing `create_order.test.sql`.** Fixtures: items A (price 50) and B (price 40) with extra E (`additional_price` 10 on B), combo C (price 80) with members A and B, an archived item X and an inactive item Y. Acting as a device with `pos` (`pg_temp.claims('{"role":"device","allowed_modules":["pos"]}')`):
  - **Lines:** B ×2 with E ×1 and A ×1 → lines: item B (`line_total 80`), extra E (`unit_price 10`, `line_total 20`), item A (50); `subtotal 150`.
  - **Prices from the server:** a client-sent `"price": 1` is ignored and the subtotal is still 150.
  - **Discount and fee:** `discount_amount 15`, `delivery_fee 20` → `total_amount 155`. The `discount_share` values sum to exactly 15, and the largest line takes the remainder (shares 8.00, 2.00, 5.00 for totals 80, 20, 50).
  - **Combo:** C ×1 → an item line (80) plus two `combo_member` lines with `unit_price 0`.
  - **Refused:** X and Y (`P0001` with message `item not available`); E as an extra of A (not linked); `discount_amount 151`; `delivery_fee -1`; `quantity 0`.
  - **Payment:** `payment_method 'cash'` → `payment_status 'paid'`; none → `unpaid` with a null method.
  - **Order number** matches `^ORD-\d{8}-\d{3,}$`.
  - **Attribution:** `created_by = sub` from the claims. `created_by_name`:
    - the linked `employees.name` for a staff account with an `employee_id`
    - otherwise the `shop_accounts.username`
    - for an admin with no `shop_accounts` row, `auth.jwt() ->> 'email'`

    Test the first two cases.
  - **Idempotent:** the same `client_request_id` twice returns the same `id`, with 1 order and 1 `print_jobs` row.
  - **Auto-print off:** with `autoPrintKitchenTicket` false, 0 print jobs; `reprint_kitchen_ticket` makes 1.
  - **Golden ticket:** for an order of B ×2 (note "Less spicy", extra E) at dine-in table 4, unpaid, the `print_jobs` row equals:
    - `table_no 'T-4'`
    - `payment_method 'unpaid'`
    - `items = [{"name":"<B burmese>","qty":2,"price":50,"extra_price":10,"final_price":50,"note":"<E burmese>, Less spicy"}]`
    - `subtotal`, `discount_amount`, `delivery_fee` and `total_amount` copied from the order
    - `note` = order notes
    - `status 'pending'`
  - **Combo ticket:** the note holds the member names joined by `", "` (today's `combo_note_summary` form).
  - **Table labels:** `table_label` gives `T-4`; `TA-T4` for takeaway with a table; `Takeaway`; `Delivery`.
  - **Access:** as a `menu`-only device, `create_order` throws `42501`; as anon, `42501`.
- [ ] **Step 3: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 4: Write `<ts>_stage2_order_lines.sql`.**
  - The table, its indexes (`order_id`, `parent_line_id`, `(menu_item_id, order_id)`), the CHECKs, and the constraint trigger `order_lines_parent_check` (deferrable initially immediate) for the parent and combo rules.
  - **RLS:** select for `can_use('pos')`; no write policies (only the definer functions write).
  - **Orders columns:** rename `served_by` → `created_by`, add the FK and index, `created_by_name` and `client_request_id`.
- [ ] **Step 5: Write `<ts>_stage2_create_order.sql`.** The functions above. `create_order`:
  - access check
  - return the existing order if `client_request_id` matches
  - insert `orders` (numbering via the Task 1 trigger, `order_items '[]'`)
  - `write_order_lines`
  - `enqueue_kitchen_ticket`
  - return the row

  `write_order_lines` takes `menu_items.price` and `menu_item_extras.additional_price` at call time, and refuses archived or inactive items and unlinked extras. It expands combos from `combo_members`.

  `apply_discount_shares` algorithm:
  ```
  share_i = round(discount * line_total_i / subtotal, 2)
  remainder = discount - sum(share_i)  → added to the line with the largest line_total (ties: lowest position)
  ```
  Ticket `price`/`final_price` = unit price + the sum of the item's extras' per-unit prices; `extra_price` = that sum. Note = extra names (Burmese, falling back to English) in position order, then the free-text note, joined by `", "`, or null when empty.
- [ ] **Step 6: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 7: Check against the bridge.** Read `/Users/damianaung/Code/print-bridge/index.js` around the item loop (`job.items`): every key the bridge reads exists in the golden row. Run fake-printer against the local stack and place one order through `select public.create_order(...)`. Expected: a ticket identical to an old-path ticket for the same cart, except the note order.
- [ ] **Step 8: Commit** `feat(db): order_lines and create_order`.

### Task 8: History backfill and the old-page sync trigger

**Files:**
- Create: `supabase/migrations/<ts>_stage2_backfill.sql`
- Create: `supabase/tests/database/backfill.test.sql`

**Interfaces:**
- Consumes: `apply_discount_shares` (Task 7).
- Produces: `public.order_lines_from_legacy(p_order_id uuid) returns void` (internal; idempotent: it replaces the order's lines). Trigger `orders_sync_legacy_lines`: `after insert or update of order_items, item_notes, item_extra_prices`, `when (new.order_items <> '[]'::jsonb)`. Placeholder menu item `Unrecorded extra (before 2026-12)` with fixed id `00000000-0000-0000-0000-0000000e0001`. Task 22 drops all of these.

- [ ] **Step 1: Write the failing test** `backfill.test.sql`. Insert legacy-shaped orders as postgres, the way `Orders.jsx` writes them today:
  - **Plain item:** `{id, cart_id, price 40, quantity 2, extra_price 9, …}` with `item_notes {cart_id: "ကြက်ဥကြော်"}` → item line (`unit_price 40`, `line_total 80`, `note` = that text) plus an extra line pointing at the placeholder (`unit_price 9`, `quantity 1`, `line_total 18`).
  - **Combo:** a legacy combo entry → one item line, no members.
  - **Deleted menu item:** an entry whose `id` isn't in `menu_items` → a placeholder `menu_items` row is created with that id, archived, named from the entry.
  - **Re-sync:** updating `order_items` replaces the lines; the count matches the new JSON.
  - **Discount:** a legacy order with `discount_amount 10` has shares summing to 10.
  - **New-path orders:** an order created by `create_order` (`order_items '[]'`) is untouched by the trigger.
  - **Reconciliation:** `sum(line_total) = subtotal` for every fixture order.
  - **Customer favourites:** for a customer whose only order was made by `create_order` (`order_items '[]'`), `recalculate_customer_metrics` lists its items in the favourites. Today it reads `order_items`, so it would list nothing.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
  - Re-create `public.recalculate_customer_metrics(uuid)` so its favourites query reads `order_lines` (`kind = 'item'`) instead of `jsonb_array_elements(o.order_items)`, with `set search_path = ''` (design 5.6). Keep its other outputs unchanged.
  - The placeholder item.
  - `order_lines_from_legacy`.
  - The trigger.
  - The backfill: `select public.order_lines_from_legacy(id) from public.orders where order_items <> '[]'` in batches of 2,000 ids inside a `do` block.
  - **Then a reconciliation `do` block:** `raise notice` the count and ids of orders where `sum(line_total) <> subtotal`, and `raise exception` if the count is more than 6 (the known mismatches; design 5.10).
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Production dry check, read-only.** Run the reconciliation query against production through MCP `execute_sql`, computed from the JSON (no writes). Expected: exactly the 6 known orders. Log their ids in the runbook.
- [ ] **Step 6: Commit** `feat(db): backfill order_lines from history and sync old-page writes`.

### Task 9: Order lifecycle functions

**Files:**
- Create: `supabase/migrations/<ts>_stage2_order_lifecycle.sql`
- Create: `supabase/tests/database/order_lifecycle.test.sql`

**Interfaces:**
- Consumes: `write_order_lines`, `enqueue_kitchen_ticket` (Task 7).
- Produces (all granted, all `returns public.orders`):
  - `update_order_lines(p_order_id uuid, p jsonb)`: same payload as `create_order`; also updates the customer, `delivery_fee`, `discount_amount`, `table_number`, `order_type` and `notes`
  - `pay_order(p_order_id uuid, p_method public.payment_method)`
  - `complete_order(p_order_id uuid)`
  - `set_out_for_delivery(p_order_id uuid, p_trip_id uuid default null)`
  - `cancel_order(p_order_id uuid, p_reason text default null)`

  Each locks the row (`select … for update`) first.

- [ ] **Step 1: Write the failing test** `order_lifecycle.test.sql`:
  - **`update_order_lines`:** on a pending order it replaces the lines and recomputes totals; with auto-print on it adds a second print job. On a completed order it throws `P0001 'order not editable'`.
  - **`pay_order`:** `unpaid` → `paid`/`cash`. Repeated with `cash`, it's a no-op that returns the row. Repeated with `qr`, it throws. `p_method 'unpaid'` throws.
  - **`complete_order`:** unpaid → throws `'order not paid'`. A paid dine-in order → `completed`, and repeating it is a no-op. A paid delivery order with no trip and no bolt → throws `'delivery not assigned'`; with `delivery_provider 'bolt'` → completes.
  - **`set_out_for_delivery`:** on a dine-in order it throws. On a delivery order with a trip id → `out_for_delivery`, `delivery_trip_id` set.
  - **`cancel_order`:** a paid pending order → `cancelled` + `refunded`; an unpaid one → `cancelled` + `unpaid`; a completed one throws `'order not open'`.
  - **Access:** every function as a `menu`-only device → `42501`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): order lifecycle functions`.

### Task 10: Trip functions

**Files:**
- Create: `supabase/migrations/<ts>_stage2_trips.sql`
- Create: `supabase/tests/database/trips.test.sql`

**Interfaces:**
- Produces (granted):
  - `create_staff_trip(p_employee_id uuid, p_order_ids uuid[], p_trip_fee numeric default 20, p_notes text default null) returns uuid`: sets `delivery_trip_id`, `delivery_fee_paid = true` and `delivery_provider = 'in_house'` on the orders. Moving an order onto a trip doesn't change its status; it stays `pending` until `set_out_for_delivery` or `complete_order`.
  - `mark_bolt(p_order_ids uuid[]) returns void`
  - `unmark_bolt(p_order_id uuid) returns void`
  - `delete_trip(p_trip_id uuid) returns void`: clears the orders, then deletes the trip
  - `transfer_trip(p_trip_id uuid, p_employee_id uuid) returns void`
  - `reset_all_trips() returns void`

  Field values are copied from today's `src/stores/deliveryTripStore.js`, lines 90–300.

- [ ] **Step 1: Write the failing test** `trips.test.sql`:
  - **`create_staff_trip`** with 2 orders → 1 trip, both orders linked and `delivery_fee_paid`. With an order id that isn't a delivery order → throws, and no trip row is left (atomic).
  - **`delete_trip`** → orders unlinked, trip gone.
  - **`mark_bolt`** → `delivery_provider 'bolt'`, `delivery_fee_paid true`; **`unmark_bolt`** reverses it.
  - **Access:** `menu` device → `42501`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): atomic trip functions`.

### Task 11: Sales view and `sales_by_item`

**Files:**
- Create: `supabase/migrations/<ts>_stage2_sales.sql`
- Create: `supabase/tests/database/sales.test.sql`

**Interfaces:**
- Produces:
  - **View** `public.sales_lines`, columns: `order_id`, `day date`, `menu_item_id`, `kind`, `quantity_sold int`, `gross numeric`, `net numeric`, `order_type`, `payment_method`. `security_invoker`; completed orders only.
  - **Function** `public.sales_by_item(p_from date, p_to date) returns table(menu_item_id uuid, name_burmese text, name_english text, category public.menu_category, kind text, quantity_sold bigint, gross numeric, net numeric)`. `security invoker`, granted. Consumed by Task 18.

- [ ] **Step 1: Write the failing test** `sales.test.sql`, using two completed orders and one cancelled order made with `create_order` plus `pay_order` / `complete_order`:
  - The cancelled order's lines are absent.
  - E's `quantity_sold` = parent qty × its qty (2).
  - Combo members appear with `gross 0`.
  - `sum(net)` over the view = `sum(total_amount - delivery_fee)` of the completed orders.
  - `sales_by_item` over a 1-day range returns one row per menu item and kind.
  - An order completed at `2026-12-07 17:30+00` lands on day `2026-12-08`.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.** `quantity_sold` = `quantity * coalesce(parent.quantity, 1)`.
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): sales_lines view and sales_by_item`.

### Task 12: Realtime broadcast topic

**Files:**
- Create: `supabase/migrations/<ts>_stage2_realtime.sql`
- Create: `supabase/tests/database/realtime.test.sql`

**Interfaces:**
- Produces: trigger `orders_broadcast_shop` (after insert or update on `orders`), which calls `realtime.send(jsonb_build_object('id',new.id,'status',new.pos_order_status,'payment_status',new.payment_status,'updated_at',new.updated_at,'op',tg_op), tg_op, 'shop:orders', true)`. Policy `shop orders: pos receive` on `realtime.messages` for select to authenticated, using `realtime.topic() = 'shop:orders' and (select public.can_use('pos'))`. Consumed by Task 17.

- [ ] **Step 1: Write the failing test** `realtime.test.sql`: `has_trigger('public','orders','orders_broadcast_shop')`; after an insert, `realtime.messages` has a row with `topic 'shop:orders'` whose payload has exactly the 5 keys.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration.** Leave `orders` in the `supabase_realtime` publication (plan call 4).
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): private shop:orders broadcast`.

### Task 13: Concurrency and access e2e

**Files:**
- Create: `supabase/tests/orders.e2e.mjs`
- Modify: `package.json` (append `&& node supabase/tests/orders.e2e.mjs` to `test:db`)

- [ ] **Step 1: Write the test** in the style of `supabase/tests/accounts.e2e.mjs`:
  - Sign in as a seeded `pos` device.
  - **Parallel orders:** fire 20 `create_order` RPCs with `Promise.all`; assert 20 distinct `order_number`s whose suffixes are consecutive.
  - **Parallel retries:** fire 5 parallel calls with one `client_request_id`; assert 1 order and 1 print job.
  - **Menu-only device:** the RPC returns an error with code `42501`.
  - **Realtime:** subscribe to private channel `shop:orders` and assert a message arrives within 5 s of a `pay_order`. For a menu-only device, assert no message arrives.
- [ ] **Step 2: Run** `npm run test:db`. Expected: PASS (the database side exists after Tasks 7–12).
- [ ] **Step 3: Commit** `test: order concurrency, idempotency and realtime e2e`.

### Task 14: Order math and constants (untangle fixes 3 and 4)

**Files:**
- Create: `src/utils/orderMath.js`
- Create: `src/utils/__tests__/orderMath.test.js`
- Modify: `src/constants.js`

**Interfaces:**
- Produces:
  - `lineTotal(line: {unit_price, quantity, extras:[{unit_price, quantity}]}) => number`: the item plus its extras, mirroring 5.4
  - `cartSubtotal(lines) => number`
  - `orderTotal({subtotal, discount, deliveryFee}) => number`
  - `tableLabel(orderType, tableNumber) => string`: same outputs as SQL `table_label`
  - `needsTrip(order) => boolean`: `order_type === 'delivery' && !order.delivery_trip_id && order.delivery_provider !== 'bolt'`

  Added to `constants.js`: `ORDER_STATUS`, `PAYMENT_STATUS`, `PAYMENT_METHODS = ['cash','qr']`, `DEFAULT_TRIP_FEE = 20`, `DEFAULT_OPENING_DAYS = [1,2,3,4,5,6]`.

- [ ] **Step 1: Write the failing tests:**
  - `lineTotal({unit_price:40,quantity:2,extras:[{unit_price:10,quantity:1}]})` = 100
  - `orderTotal({subtotal:150,discount:15,deliveryFee:20})` = 155
  - `tableLabel('takeaway',4)` = `'TA-T4'`; `tableLabel('takeaway',null)` = `'Takeaway'`; `tableLabel('dine_in',4)` = `'T-4'`; `tableLabel('delivery',null)` = `'Delivery'`
  - `needsTrip` for a delivery order with neither a trip nor bolt = true
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/orderMath.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the inline copies: `grep -rnE "TA-T|DEFAULT_TRIP_FEE|tripFee = 20|\[1, 2, 3, 4, 5, 6\]" src`, and switch each hit to the shared helper or constant.
- [ ] **Step 4: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor: one order math and constants module`.

### Task 15: Menu module and structured extras (untangle fix 6)

**Files:**
- Modify: `src/stores/menuStore.js`, `src/components/orders/ItemNoteModal.jsx`, `src/components/orders/AddonSelectionModal.jsx`, `src/components/orders/MenuItemCard.jsx`, `src/pages/ComboManager.jsx`, `src/pages/RegularMenu.jsx`
- Test: `src/stores/__tests__/menuStore.test.js`

**Interfaces:**
- Produces:
  - **`menuStore.fetchAllMenuItems()`:** each item has `extras: [{id: extra_item_id, name_burmese, name_english, unit_price: additional_price, max_quantity, is_active}]` and `combo_members: [{menu_item_id, name_burmese, quantity, position}]` from the table. Archived items are excluded from the order screen.
  - **`ItemNoteModal` `onSave({ note: string, extras: [{menu_item_id, quantity}] })`** and **`AddonSelectionModal` `onConfirm({ note, extras, quantity })`**: free text never contains extra names.
  - **`menuStore.archiveMenuItem(id)`** sets `archived_at` and `is_active false`. `deleteMenuItemById` surfaces the FK error as "This item has sales history. Archive it instead."
  - **`ComboManager`** writes `combo_members` rows (delete and insert for that combo), not the JSON.
- [ ] **Step 1: Write the failing tests** in `menuStore.test.js` (mock supabase the way the existing store tests do):
  - archived items are excluded
  - `combo_members` comes from the table
  - the `requires_addon` guard: an item with `requires_addon` and no active extras is shown as unavailable (`isBaseItemAvailable` false)
- [ ] **Step 2: Run** `npx vitest run src/stores/__tests__/menuStore.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Drop the `Discontinued` category from `ALL_CATEGORIES`. Add the "Archive" action and an "Archived" filter on `RegularMenu`. Show combos as their own group by `is_combo`.
- [ ] **Step 4: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: menu module with archive, combo members table, structured extras`.

### Task 16: Order store over RPCs; new order flow

**Files:**
- Modify: `src/stores/orderStore.js`, `src/pages/Orders.jsx`, `src/components/orders/NewOrderTab.jsx`, `src/components/orders/PrintKitchenTicketButton.jsx`, `src/services/printerService.js`
- Test: `src/stores/__tests__/orderStore.test.js`

**Interfaces:**
- Consumes: `create_order`, `update_order_lines`, `pay_order`, `complete_order`, `set_out_for_delivery`, `cancel_order`, `reprint_kitchen_ticket` (Tasks 7, 9); `orderMath` (Task 14); structured extras (Task 15).
- Produces:
  - **Cart line shape:** `{ cart_id, menu_item_id, name_burmese, name_english, category, is_combo, unit_price, quantity, note, extras: [{menu_item_id, name_burmese, unit_price, quantity}] }`. `itemNotes` / `itemExtraPrices` are removed.
  - **Payload builder:** `buildOrderPayload(state) => jsonb`, the exact design 5.3 shape. It keeps a `client_request_id` (`crypto.randomUUID()`) per cart, reset by `clearCart`.
  - **Actions:** `submitOrder() => Promise<order>`; it calls `update_order_lines` when `editingOrderId` is set. Also `payOrder(id, method)`, `completeOrder(id)`, `setOutForDelivery(id, tripId)`, `cancelOrder(id, reason)` and `reprintTicket(id)`. Each returns `{ data, error }` from `supabase.rpc`.
  - **`loadOrder(order)`** builds the cart from `order.order_lines`.
  - **Persisted drafts:** an old-shape draft (`order_items`, `itemNotes`) is converted on load: its note goes to `note`, and its extra price is dropped with a toast "Re-add extras for this draft".
- [ ] **Step 1: Write the failing tests** in `orderStore.test.js`:
  - `buildOrderPayload` for B ×2 with E plus A gives `lines:[{menu_item_id:B,quantity:2,note:'Less spicy',extras:[{menu_item_id:E,quantity:1}]},{menu_item_id:A,quantity:1,note:null,extras:[]}]` and no price keys.
  - The same `client_request_id` across two `submitOrder` calls until `clearCart`.
  - `submitOrder` calls `rpc('create_order', {p})`, or `rpc('update_order_lines', {p_order_id, p})` when editing.
  - `loadOrder` maps `order_lines` (items with child extras) back to cart lines.
  - The old-draft conversion.
- [ ] **Step 2: Run** `npx vitest run src/stores/__tests__/orderStore.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `Orders.jsx` `processOrder` calls `submitOrder()`. Remove the client-side print call (the server prints). Keep the `building_info` customer update as is.
  - `PrintKitchenTicketButton` calls `reprintTicket`.
  - Delete `sendToKitchenPrinter` from `printerService.js` once `grep -rn sendToKitchenPrinter src` shows no callers. Delete the file if it's empty.
  - The `NewOrderTab` payment choices come from `PAYMENT_METHODS` plus an "unpaid" option that sends `payment_method: null`.
- [ ] **Step 4: Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Manual check** on `npm run dev` against the local stack with fake-printer running. Place, edit and reprint one dine-in order with an extra. Expected: tickets print, and the edit reprints.
- [ ] **Step 6: Commit** `feat: orders are created and edited through create_order / update_order_lines`.

### Task 17: Active orders and waiting time over the broadcast

**Files:**
- Modify: `src/components/orders/ActiveOrdersTab.jsx`, `src/stores/waitingTimeStore.js`, `src/utils/waitingTimeUtils.js`
- Create: `src/hooks/useShopOrdersChannel.js`
- Test: `src/stores/__tests__/waitingTimeStore.test.js`, `src/utils/__tests__/waitingTimeUtils.test.js`

**Interfaces:**
- Consumes: the `shop:orders` topic (Task 12); store actions (Task 16); `needsTrip` (Task 14).
- Produces: `useShopOrdersChannel(onMessage: (payload) => void)`.
  - It subscribes with `supabase.channel('shop:orders', { config: { private: true } }).on('broadcast', { event: '*' }, …)`, after `supabase.realtime.setAuth()`.
  - It unsubscribes when `document.visibilityState === 'hidden'`. On becoming visible it resubscribes and calls `onMessage({ op: 'RESYNC' })`.
- [ ] **Step 1: Write the failing tests.**
  - `countActiveCookingDishes` takes orders with `order_lines` (`kind 'item'`, drink category via the joined `menu_items.category`) and gives the same counts as today's fixtures, rewritten to lines.
  - `waitingTimeStore` calls the hook's subscription and refetches on `RESYNC`.
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/waitingTimeUtils.test.js src/stores/__tests__/waitingTimeStore.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Active-orders query:** `select('id, order_number, order_type, table_number, customer_name, customer_phone, delivery_address, customer_id, pos_order_status, payment_status, payment_method, subtotal, discount_amount, delivery_fee, total_amount, notes, created_at, updated_at, delivery_trip_id, delivery_provider, delivery_fee_paid, customers(building_info), order_lines(id, parent_line_id, kind, position, quantity, unit_price, line_total, name_burmese, name_english, note, menu_items(category))')`.
  - **On a message:** fetch only that order with the same select. Drop it from the list when its status isn't open (`pending`, `out_for_delivery`).
  - **Handlers:** `SingularOrderModal` and `TableBillsModal` call `payOrder`, `completeOrder`, `cancelOrder` and `setOutForDelivery`. **All `monthly_sales` writes and every `.from('orders').update` are removed.** The "Refund Bill" button calls `cancelOrder`.
  - The completion gate uses `needsTrip` and `payment_status === 'paid'`.
- [ ] **Step 4: Run** `npm test && npm run lint`, and `grep -nE "from\(\"orders\"\)\.(insert|update)|monthly_sales" -r src` (expected: no hits outside the dashboard, which Task 18 handles).
- [ ] **Step 5: Commit** `feat: active orders over shop:orders broadcast and order functions`.

### Task 18: History, customers, trips and dashboard read the lines

**Files:**
- Modify: `src/components/orders/OrderHistoryTab.jsx`, `src/pages/Customers.jsx`, `src/stores/customerStore.js`, `src/stores/deliveryTripStore.js`, `src/pages/DeliveryTripTracker.jsx`, `src/pages/Dashboard.jsx`, `src/utils/processData.js`, `src/components/dashboard/ItemDetailsModal.jsx`
- Test: `src/stores/__tests__/deliveryTripStore.test.js`, `src/utils/__tests__/processData.test.js`, `src/stores/__tests__/customerStore.test.js`

**Interfaces:**
- Consumes: the trip functions (Task 10), `sales_by_item` (Task 11), `orderMath`.
- Produces:
  - **History:** 50 orders per page (`.range(page*50, page*50+49)`) with the active-orders select. It lists completed and cancelled orders.
  - **`deliveryTripStore`** actions keep their names and signatures. Their bodies call `rpc('create_staff_trip' | 'mark_bolt' | 'unmark_bolt' | 'delete_trip' | 'transfer_trip' | 'reset_all_trips', …)`.
  - **`processSalesData(orders, salesByItem, dateStr)`:** `salesByItem` is the `sales_by_item` result instead of the `monthly_sales` rows. The return shape doesn't change.
- [ ] **Step 1: Write the failing tests.**
  - The trip store tests assert the RPC name and arguments, with no `from('orders').update`.
  - `processData` tests feed `sales_by_item`-shaped rows; the top items and the cash/QR split equal today's expected values. Extras appear as their own items with `kind 'extra'`.
  - `customerStore.fetchCustomerOrders` selects `order_lines`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** The dashboard calls `rpc('sales_by_item', { p_from, p_to })` for the selected Bangkok day range and stops reading `monthly_sales` and `order_items`. `ItemDetailsModal` shows `quantity_sold`, `gross` and `net`.
- [ ] **Step 4: Run** `npm test && npm run lint`. Then `grep -rnE "monthly_sales|order_items|item_notes|item_extra_prices" src --include='*.js' --include='*.jsx' | grep -v database.types`. Expected: only the old-draft conversion in `orderStore.js`.
- [ ] **Step 5: Commit** `feat: history, customers, trips and dashboard read order_lines`.

### Task 19: "New version, reload" banner

**Files:**
- Modify: `vite.config.js`, `src/App.jsx`
- Create: `src/hooks/useVersionCheck.js`, `src/hooks/__tests__/useVersionCheck.test.js`

**Interfaces:**
- Produces:
  - **Build step:** a small inline Vite plugin in `vite.config.js` that writes `dist/version.json` as `{"version":"<build id>"}`, where the build id is `process.env.COMMIT_REF` (Netlify) or `Date.now()`. It's exposed to the app as `import.meta.env.VITE_BUILD_ID`.
  - **`useVersionCheck() => boolean`:** it fetches `/version.json?ts=<now>` every 5 minutes and when the tab becomes visible, and returns true when the fetched version differs from the build id.
  - **Banner in `App.jsx`:** "A new version is ready" with a "Reload" button that calls `location.reload()`. It's non-blocking, except that order screens disable "Place order" until reload.
- [ ] **Step 1: Write the failing test:** fetch mocked to the same version → false; to a different version → true.
- [ ] **Step 2: Run** `npx vitest run src/hooks/__tests__/useVersionCheck.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** Confirm `netlify.toml` doesn't cache `version.json` (add a `Cache-Control: no-cache` header block for `/version.json`).
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build && cat dist/version.json`. Expected: PASS, and the file exists.
- [ ] **Step 5: Commit** `feat: prompt old pages to reload after a deploy`.

### Task 20: Old-page compatibility check (local)

**Files:**
- Modify: `docs/overhaul/phase3-runbook.md` (stage 2 section)

- [ ] **Step 1:** Check out `main` (the old frontend) in a second worktree and run it against the stage 2 local database. Place an order with an extra, edit it, pay it, refund another, and complete a third.
  - **Expected:** each order has `order_lines` matching its JSON; the refunded one is `cancelled`/`refunded`; `sales_by_item` counts the completed one.
  - **Old page's live updates** still work (orders remain in the publication).
- [ ] **Step 2:** Run the new frontend side by side and confirm each sees the other's orders.
- [ ] **Step 3:** Record the results in the runbook. Commit `docs: stage 2 compatibility check`.

### Task 21: Ship stage 2

- [ ] **Step 1: Regenerate types** from the local stack (`npx supabase gen types typescript --local --schema public > src/types/database.types.ts`). Run `npm test && npm run lint && npm run build && npm run test:db`. Expected: all pass.
- [ ] **Step 2: Runbook, stage 2.**
  - **Before:** a dump; Damian confirms the archived-items category list (Task 6).
  - **Order:** push the DB first. The new tables and functions don't break the old frontend, and the sync trigger covers its writes. Then merge the frontend.
  - **Check:**
    - the backfill notice shows exactly 6 known mismatches
    - one ticket from the new frontend prints correctly
    - `sales_by_item` for 2026-12-05 matches the old dashboard's number for that day, minus the known orphan corrections
  - **Rollback:** frontend → previous Netlify deploy (the DB stays compatible).
- [ ] **Step 3:** Open the PR `Phase 3 stage 2` and ask Damian for review and the production go. **Stop until he says go.** Then follow the runbook in the window, and log it.

---

# Part 3 — Stage 3: lock down (after every device has reloaded)

### Task 22: Remove the old write path and columns

**Files:**
- Create: `supabase/migrations/<ts>_stage3_lockdown.sql`, `supabase/migrations/<ts>_stage3_enums.sql`
- Create: `supabase/tests/database/lockdown.test.sql`
- Modify: `supabase/tests/database/access.test.sql` (the pos insert/update expectations on `orders` become refusals), `supabase/tests/database/removed_features.test.sql` if it references dropped items

- [ ] **Step 1: Write the failing test** `lockdown.test.sql`:
  - **Access:** as a `pos` device, `insert into orders` and `update orders set total_amount = 0` throw `42501`; select still works.
  - **Dropped:**
    - columns `orders.order_items`, `item_notes`, `item_extra_prices`, `selected_extras` and `session_token`
    - columns `menu_items.combo_members`, `combo_slots`, `combo_type` and `combo_note_summary`
    - table `monthly_sales`, trigger `orders_sync_legacy_lines`, and functions `order_lines_from_legacy` and `orders_normalize_status`
    - type `serve_type`
  - **Types:** `orders.pos_order_status` is of type `order_status` with exactly `pending`, `out_for_delivery`, `completed` and `cancelled`. `menu_category` has no `Discontinued`, `Other` or `Combo`.
  - **CHECKs on new rows:** an insert as postgres with `total_amount <> subtotal - discount_amount + delivery_fee` throws `23514`, and so does `discount_amount > subtotal`.
  - **Publication:** `orders` isn't in `supabase_realtime`; `print_jobs` and `delivery_pager_jobs` are.
- [ ] **Step 2: Run** `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migrations.**
  - **Before anything:** check `pg_stat_activity` / the Netlify deploy age in the runbook, and confirm that no order was written in the last 24 h with `order_items <> '[]'`. If one was, an old page is still alive: stop.
  - **Lockdown file:**
    - drop the policies `"orders: pos insert"` and `"orders: pos update"`
    - drop the sync trigger and both legacy functions
    - drop the JSON columns and `monthly_sales` (with its policies)
    - `alter publication supabase_realtime drop table public.orders`
    - add the CHECKs `orders_total_formula` and `orders_discount_range` as `not valid`
  - **Enums file:** create `order_status`, then `alter column pos_order_status type public.order_status using pos_order_status::text::public.order_status`. Re-create `menu_category` the same way. Drop the old types and `serve_type`. Re-create any function signatures that referenced the old types: `grep -rnE "pos_order_status|menu_category" supabase/migrations` lists them.
- [ ] **Step 4: Run** `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Frontend leftovers.**
  - Remove the old-draft conversion from `orderStore.js` and its test.
  - Remove `Discontinued`, `Other` and `Combo` from `constants.js`.
  - Regenerate types.
  - Run `npm test && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(db): lock orders to the functions; drop legacy columns and enums`.

### Task 23: Ship stage 3 and close Phase 3

- [ ] **Step 1: Runbook, stage 3:**
  - **Gate:** no legacy-shaped writes in 24 h (Task 22 step 3).
  - **Before:** a dump of `monthly_sales` and the JSON columns to `exports/<date>-phase3-s3/`.
  - **Then:** push; merge the frontend.
  - **Smoke test:** one order end to end with its ticket, the dashboard for yesterday, history page 2, and one trip.
  - **Advisors:** run them after the push. Expected: no new warnings.
- [ ] **Step 2:** Open the PR `Phase 3 stage 3`, get Damian's review and go, run the window, and log it.
- [ ] **Step 3:** Update `docs/overhaul/README.md` and `2026-12-05-codebase-map.md` for the new tables and functions. Mark Phase 3 done in `LOG.md` and `CONVERSATION.md`.
