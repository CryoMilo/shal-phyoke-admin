# Database review, 2026-12-06 (after Phase 2)

A read-only review of the production database (project `wazdjgkqktpujssfnsht`, Postgres 17) against Supabase's Postgres best practices (`.claude/skills/supabase-postgres-best-practices`).

**Sources:**
- table and index statistics
- `pg_stat_statements` (cumulative since the last stats reset)
- `EXPLAIN ANALYZE` on the active-orders query
- the Supabase security and performance advisors
- the definitions of every trigger and function on `orders`

Nothing was changed.

## Verdict

**Small and healthy in size, with one real bug and three structural problems.**
- **Size:** the database is 64 MB, with 15 tables. `orders` (13,828 rows, 23 MB) and `monthly_sales` (28,000 rows, 11 MB) are the only tables of any size.
- **Load and housekeeping:** connections, vacuum and size are nowhere near a limit (19 of 60 connections in use).
- **Security:** since Step 2 it is in good shape. RLS is on every table, every policy follows the "call the check once" rule, and there are no public policies.
- **The problems** are the order number generator, the sales copy, and how much work each order write and each realtime listener costs.

## Findings, most important first

### 1. Critical: order numbers have been broken since 2026-06-01

- **What:** after the 9th order of the day, every order gets the number `…-010`.
  - Yesterday 94 orders were all `ORD-20261205-010`.
  - On 2026-12-04, 130 were.
  - 12,492 orders share a number with another order.
- **Cause:** `set_order_number()` reads the running number with `substring(order_number from 16)`. For `ORD-20261205-012` that is just the last digit, `2`. Once `-009` exists, the highest value it can ever find is 9, so the next number is always 10.
- **Also:**
  - Nothing enforces uniqueness: the index on `order_number` isn't unique.
  - Two tablets saving at the same moment could get the same number even with the digit bug fixed.
  - Every insert scans the whole day's orders (`LIKE` can't use that index).
- **Where staff see it:**
  - the kitchen ticket (`Order No: #ORD-…-010`)
  - the active order cards (last 4 characters)
  - the order history
  - the delivery trip lists
  - the `monthly_sales.order_number` copy
- **Fix:**
  - Number orders from a per-day counter that is safe when two orders are saved at once: a small `order_counters (day date primary key, last int)` table, updated with `insert … on conflict do update … returning`.
  - Add a unique index on `order_number`. It can only cover orders from the cutover day, because the old duplicates stay as history.
  - Use the Bangkok date, not the UTC date.
- **Print risk:** only the value of `print_jobs.order_no` changes; the bridge's contract is untouched.
- **Size:** about one small migration plus a test. It can ship on its own before Phase 3, and needs your go.

### 2. High: `monthly_sales` isn't tied to `orders`

- **What:** `monthly_sales.order_id` has no foreign key.
  - Deleting an order (1,311 deletes so far) leaves its sales rows behind: **1,617 orphan rows worth 106,683 THB**, which the dashboard still counts.
  - **5 completed orders have no sales rows at all.**
- **Duplicates, corrected figure:**
  - The earlier estimate of "519 possible duplicate groups" was too high. Most of those are genuine separate cart lines.
  - Only **8** are real duplicates from a completion that ran twice.
  - The unique key includes `sale_timestamp`, so a retry with a new timestamp slips past it.
- **Discounts:** sales rows still ignore order-level discounts (known from earlier).
- **Fix, in Phase 3:** decide between two options.
  - **(a)** Keep the table: one `complete_order()` function writes it, a foreign key to `orders` deletes with the order, and the key becomes `(order_id, line number)`.
  - **(b)** Drop the copy and report straight from the orders' line items.

  This is the "order data feels off" discussion.

### 3. High: realtime "row change" listeners are the database's biggest workload

- **What:** `pg_stat_statements` shows the realtime row-change poller is the most expensive query by far.
  - About 18.5 million calls and **97,600 seconds** of database time in its top entry.
  - About **130,000 seconds** across its related queries.
  - For comparison, the app's heaviest query (the order history read) has used about 5,900 seconds.
- **Why:**
  - It matches the egress finding: every device listens to every `orders` change.
  - Separately, `orders_broadcast_trigger` copies every order write to a broadcast topic nobody listens to.
- **Fix, in Phase 3 (realtime fix 2):**
  - Switch the order screens to small broadcasts.
  - Drop the unused broadcast trigger.
  - Disconnect hidden tabs (fix 4).

  Expect a large drop in database time as well as in egress.

### 4. Medium: each order write does a lot of hidden work (inserts average about 400 ms)

Every insert, and each of the 4 to 6 status updates per order, runs three triggers:

| Trigger | When | What it does |
|---|---|---|
| `trg_sync_order_customer` | before | Matches the customer by phone or name, creating or updating them. |
| `trg_recalc_customer_after_order` | after | Re-aggregates **all** that customer's orders: counts, spend, top notes, and favourite items by unpacking every order's item JSON. |
| `orders_broadcast_trigger` | after | The unused broadcast from finding 3. |

**Fix, in Phase 3:**
- Run the customer sync only on insert, or when the customer fields change (a `WHEN` clause).
- Recalculate the customer only when an order is created, completed or cancelled.

### 5. Medium: the two bridges poll with full table scans

- `print_jobs` has been sequentially scanned **2.96 million times (2.4 billion rows read)**, and `delivery_pager_jobs` 2.28 million times. Both come from the bridges' `status = 'pending'` checks.
- Each scan is cheap today (0.32 ms), because the purge cron keeps `print_jobs` small. So this is waste rather than a fire.
- **Fix:** a partial index on each table, `where status = 'pending'`. This adds an index only, with no column changes, so it's safe for print-bridge. Check the bridges' poll interval at the same time.

### 6. Medium: security clean-up the advisors still flag

| What | Advisor level | Fix |
|---|---|---|
| View `menu_items_with_extras` runs with its owner's rights, which bypasses RLS. Nothing in the app uses it. | ERROR | Drop it. It was likely a portal leftover. |
| 6 functions have no fixed `search_path`: `normalize_delivery_address`, `trg_sanitize_customer_before_write`, `search_customers`, `set_order_number`, `update_updated_at_column`, `get_customer_dashboard_overview`. | WARN | Add `set search_path = ''` (and qualify names). |
| 3 trigger functions are owner-rights and callable over the API by signed-in users. Postgres refuses to run a trigger function outside a trigger, so the real risk is low. | WARN | Revoke `execute` from `authenticated` and `anon`. |
| `pg_trgm` extension is in `public`. | WARN | Move to `extensions` when convenient. Low value. |
| Leaked-password protection is off. It only matters for the admin email logins, since PIN passwords are derived. | WARN | Turn on in Auth settings (dashboard). |

### 7. Low: schema tidy-ups

- **`orders.updated_at`:** never maintained, because no trigger sets it. The same goes for `employees` and `monthly_overheads`. Either add the `update_updated_at_column` trigger or stop relying on it. Realtime fix 2 will want a real `updated_at`.
- **Columns that should be required:** `orders.created_at` is nullable, and `orders.payment_method` defaults to `'unpaid'` (see `status-audit.md`). Both go with the Phase 3 status work.
- **Money columns without a fixed scale:** `orders.delivery_fee`, `employees.daily_rate`/`salary`, `menu_item_extras.additional_price`, and the `print_jobs` money columns use bare `numeric`. Elsewhere it's `numeric(10,2)`. It's harmless; align them when those tables are touched anyway (not `print_jobs`).
- **Unindexed foreign keys:**
  - `daily_expenses.recorded_by` and `delivery_pager_jobs.order_id`: tiny tables, so add the index for completeness.
  - `orders.served_by`: index it when it becomes `created_by` in Phase 3.
- **Duplicate index:** `idx_employee_absences_employee_date` repeats the unique constraint's index. Drop it.
- **Unused indexes:** 4, all small (`idx_menu_items_quick_note_ids`, `idx_menu_items_aliases`, `idx_daily_expenses_paid_by`, `idx_customers_last_order_at`). Drop them, unless the customer list sorts by last order later.
- **"Multiple permissive policies":** on 6 tables, an admin policy and a shop policy overlap. Each is one cached call, so the cost is negligible at this size. Leave it.

## What's good

- **RLS:** on all 15 tables. Every policy wraps its check in `(select …)`, so the check runs once per query, not once per row (rule `security-rls-performance`). There are no anon or public policies.
- **Column types:** UUID primary keys everywhere, `timestamptz` for every timestamp, `numeric(10,2)` for most money, and `text` rather than `varchar(n)`.
- **Constraints:** CHECK constraints guard `print_jobs.status`, `order_source`, `delivery_provider` and `shop_accounts`.
- **Housekeeping:** the active-orders query plans well (index scan, 3.8 ms). Vacuum keeps up, connections are low, and there's no bloat to speak of.

## Suggested order

| When | What |
|---|---|
| **Now, small, needs your go** | Finding 1 (order numbers). Optionally batch it with the zero-risk bits: the finding 5 partial indexes, dropping the unused view, the `search_path` fixes and revokes from finding 6, and the duplicate/unused indexes from finding 7. One migration, tested on the local stack, then pushed in a shop-closed window. |
| **Phase 3** | Findings 2, 3 and 4, together with the order functions, the status slimming and the order-data discussion already under way. |
| **Dashboard (you)** | Turn on leaked-password protection. |
