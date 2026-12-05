# Status and enum audit (2026-12-06)

This audit is read-only. Its sources:
- live database row counts
- CHECK constraints
- the admin app's `src/`
- the customer portal (`shalphyoke-customer-portal/src`)
- print-bridge (`index.js` and `delivery-pager-bridge.js`)

Columns:
- **Rows** is the number of live rows holding the value.
- **Written by** is the code that sets the value.
- **Read by** is the code that filters or branches on it.

## 1. Order lifecycle: `orders.pos_order_status` (enum `pos_order_status`)

| Value | Rows | Written by | Read by | Verdict |
|---|---|---|---|---|
| `pending` | 0 | column default on insert (POS) | active filters: `ActiveOrdersTab.jsx:61`, `waitingTimeStore.js:30`, `waitingTimeUtils.js:50`, portal `session.js:10` | keep: means "in the kitchen / open" |
| `preparing` | 0 | only QR approval (`orderRequestStore.js:254`) | the same 3 active filters | **drop**: only the QR flow, which is being removed, sets it. Merge into `pending`. |
| `ready` | 0 | **nothing** | the active filters | **drop**: never written. |
| `completed` | 13,490 | `ActiveOrdersTab.jsx:654, 1111` | history, dashboard | keep |
| `cancelled` | 145 | cancel action | history, dashboard | keep |
| `refunded` | 193 | refund action | history, dashboard | **move**: a refund is a payment fact, not a kitchen state. Becomes `payment_status = refunded` plus `pos_order_status = cancelled`. |
| `delivered` | — | — | portal type `index.d.ts:30` only | **mismatch**: the portal's type file has `delivered`, but the enum has no such value. |

Proposed values: `pending` → `out_for_delivery` (delivery orders only; new, for the delivery-link feature) → `completed`, or `cancelled` from any point.

**Delivery-link feature (future):**
- "Cooking" is `pending`.
- "Being delivered" is `out_for_delivery`.
- "Delivered" comes from the proof-of-delivery photo upload, which sets `completed` and records `delivered_at`.

## 2. Payment: `orders.payment_status` and `payment_method`

| Field | Values (rows) | Problem | Proposal |
|---|---|---|---|
| `payment_status` (enum) | `paid` 13,683; `unpaid` 145 | The 145 unpaid rows are the 145 cancelled orders. | `unpaid` \| `paid` \| `refunded` (refunded comes from section 1) |
| `payment_method` (enum, also used on `monthly_sales`, `print_jobs`, `additional_income`) | `qr` 10,858; `cash` 2,825; **`unpaid` 145** | `unpaid` repeats `payment_status`. A method is not a status. | `cash` \| `qr`, NULL until paid. **print-bridge risk**: the bridge prints `job.payment_method \|\| "Cash"`, so a NULL would print as "Cash". The POS must keep sending a label: map NULL to "Unpaid" in `printerService` (167 of 1,070 print jobs had `unpaid`). |
| `monthly_sales.payment_status` | `paid` 28,000 (100%) | Only completed, paid orders are written here, so the column carries no information. | drop the column |

## 3. Channel and source fields

| Field | Values (rows) | Constraint | Proposal |
|---|---|---|---|
| `orders.order_type` (enum) | dine_in 8,677; delivery 3,056; takeaway 2,095 | enum | keep all 3 |
| `orders.order_source` (text, default `pos`) | pos 13,819; qr 9 | **none** | keep the column (for future kiosk, QR and app channels). Add a CHECK (`pos`, `qr`, later `kiosk`, `delivery_app`). |
| `orders.delivery_provider` (text) | NULL 13,107; bolt 493; in_house 228 | **none** | add a CHECK (`in_house`, `bolt`). Consider deriving it from the trip instead. |
| enum `serve_type` (Dine-in, Pick-up, Delivery) | not used by any column | — | **drop**: duplicates `order_type` and is unused. |

## 4. Menu

| Field | Values (rows) | Problem | Proposal |
|---|---|---|---|
| `menu_items.category` (enum `menu_category`) | Extra 22, Rice 16, **Discontinued 15**, Noodles 13, Salad 6, Snack 5, Drink 5, Combo 4, **Other 0** | `Discontinued` is a status hidden inside the category. It also loses the item's real category. `Combo` repeats `is_combo`. `Other` is unused. | Categories: Rice, Noodles, Salad, Snack, Drink, Extra, Combo. Add `archived_at timestamptz` (soft delete) to replace `Discontinued`. Agreed in principle; see PLAN.md, round-2 answers. |
| `menu_items.is_active` | — | The cron job `activate-menu-items-daily` sets every item back to active at midnight, so `is_active` really means "available today" (a sold-out switch). | Rename the meaning in the UI to "Sold out today". Keep the cron job. |
| enum `menu_tags` | not used by any column (`tags` is `text[]`) | the enum and the column disagree | either type `tags` as `menu_tags[]` or drop the enum. Values in use: day 60, night 58, recommend 14, signature 7, best-seller 6, must-try 6, popular 3, new 1. `recommend`, `popular` and `must-try` overlap in meaning, so consider merging them. |

## 5. Finance

| Field | Values in use | Problem | Proposal |
|---|---|---|---|
| enum `expense_category` (`monthly_overheads.category` only) | salaries 50, other 19, utilities 15, rent 8, gas 2 | 6 of 11 values are never used: ingredients, equipment, packaging, delivery, marketing, maintenance | keep the 5 values in use. Add others only when needed. |
| `daily_expenses.category` (free text) | 31 distinct spellings for 37 rows (for example "Gas" and "Gas ", and Burmese and English names for the same thing) | not a status, but free text breaks the dashboard breakdown | use a fixed category list plus a free-text note. To decide during dashboard work (item 6). |
| enum `income_category` (`additional_income`, 0 rows) | none | the feature is unused | ask Damian whether additional income stays. |
| enum `ingredient_category` | not used by any column | inventory leftover | **drop** with inventory (item 8) |

## 6. Job queues (print-bridge contract: do not change)

| Field | Values (rows) | Constraint | Verdict |
|---|---|---|---|
| `print_jobs.status` | done 1,040; failed 30 | CHECK pending, printing, done, failed | **keep exactly**: the bridge writes `printing`, `done` and `failed`, and listens on `status=eq.pending` |
| `delivery_pager_jobs.status` | done 1 | the same CHECK | **keep exactly**: delivery-pager-bridge |

## 7. Statuses of features being removed

| Field | Values | Notes |
|---|---|---|
| `order_requests.status` | CHECK: draft, stock_checking, awaiting_payment, paid_pending_approval, converted_to_order, cancelled (0 rows) | `draft` is never written. QR feature, being removed (`removed-features/qr-ordering.md`). |
| `order_requests.stock_status` | CHECK: pending_check, stock_confirmed, change_requested, rejected, cancelled | `cancelled` is never written. The portal also uses step names `stock_check`/`stock_checking`. Removed with QR. |
| `table_sessions.status` | CHECK: active, expired, abandoned (2 rows) | removed with QR |
| `procurement_orders.status` | default `ordered`, no CHECK | removed with procurement |

## 8. UI-only statuses (not stored)

- **Waiting-time load levels:** quick, normal, moderate, busy, rush (`waitingTimeUtils.js`). These are fine as they are, but move the list into the constants module.

## Summary

| Area | Today | Proposed |
|---|---|---|
| Order status | 6 values; 3 have data (completed, cancelled, refunded); `ready` is never written | 4: pending, out_for_delivery, completed, cancelled |
| Payment status | 2 | 3: unpaid, paid, refunded |
| Payment method | 3, including `unpaid` | 2 (cash, qr) or NULL; print payload keeps an "Unpaid" label |
| Unused enums | `serve_type`, `menu_tags` (unattached), `ingredient_category` | drop, or attach `menu_tags` |
| Menu category | 9, including the status-like `Discontinued` and the unused `Other` | 7, plus an `is_archived` flag |
| Expense category | 11 values, 5 used | 5 |
| Unconstrained text "enums" | `order_source`, `delivery_provider` | add CHECK constraints |
| Redundant column | `monthly_sales.payment_status` (always `paid`) | drop |

**Order of change:** do this together with the order-core phase (Phase 3, atomic order functions). Every status write then sits in one database function, so changing an enum touches one place.

**Data migration needed:**
- 193 `refunded` orders: becomes `cancelled` + `payment_status refunded`.
- 145 `unpaid` payment methods: becomes NULL.
- 15 `Discontinued` items: becomes `is_archived`. Their real category needs choosing by hand, or set to `Other` first.

Postgres can't remove a value from an enum in place. Each enum is replaced with a new type through a migration, tested on a Supabase branch first.
