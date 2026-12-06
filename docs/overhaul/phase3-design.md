# Phase 3 design: the order core (option A)

Status: draft for Damian's approval, 2026-12-06. Sources: the conversation logged in `CONVERSATION.md` (2026-12-06 evening), `2026-12-06-database-review.md`, `status-audit.md`, `untangle/README.md` fixes 2, 3, 4, 6 and 7, and `PLAN.md`.

## 1. Why

- **Count everything that's sold.** Damian wants every item counted, main items and extras alike, so a proper inventory and procurement system can be built on top later. Today the extra a customer picked isn't recorded at all: only its name, inside a note, and its price.
- **Normalized and rigid.** Damian asked for tables that are well normalized and rigid: the database refuses bad data instead of the app hoping not to write it.
- **Fix what the review found.** That's:
  - order numbers repeating `…-010` since 2026-06-01
  - the drifting `monthly_sales` copy (106,683 THB of deleted orders; discounts ignored)
  - realtime being the biggest database workload
  - triggers doing heavy work on every write
  - the security and index clean-ups
- **Make completing an order trustworthy.** Today it's several separate browser writes, and the two copies of that code have drifted apart.

## 2. Goals, non-goals, anti-goals

**Goals**
- Each sold item, extra and combo member is one `order_lines` row, linked to its order and its menu item. One query counts quantity sold per menu item over any period.
- Orders are created, paid, completed, cancelled and refunded only through database functions. Each one runs as a single transaction and is safe to call twice.
- **The server works out the money.** Prices come from the menu, and the server computes line totals, subtotal, discount share and total. The client sends choices, not amounts.
- **Order numbers are unique per Bangkok day.** Two tablets saving at the same moment still get different numbers.
- **Statuses are slimmed:**
  - order: `pending`, `out_for_delivery`, `completed`, `cancelled`
  - payment: `unpaid`, `paid`, `refunded`
  - method: `cash`, `qr`, or null until paid
- **Every order records the account that created it**, taken from the sign-in, never from the client.
- **The dashboard and reports read the lines.** `monthly_sales` is retired.
- **Realtime sends small messages** and devices fetch only what changed. Hidden tabs disconnect.
- **Every finding from the 2026-12-06 database review is fixed** (findings 1–7), except moving `pg_trgm`. That one is optional.

**Non-goals**
- Inventory and procurement themselves. This phase only lays the ground they need.
- The dashboard redesign (item 6): it only switches its data source here.
- The new POS order-tab design (item 9) and the design system (Phase 4). The order tab only changes how it saves, not how it looks.
- Changing ticket layout, adding the logo or Thai text (Phase 6).
- The customer delivery-status link (a future feature), beyond adding the `out_for_delivery` status it needs.
- Refunding an order after it's completed. It doesn't exist today.
- Changing the auto-print setting. It stays a shop setting; the server honours it.

**Anti-goals: these would make Phase 3 a failure even if it "works"**
- **Any change to the ticket the kitchen sees.** That covers the `print_jobs` columns and their meaning, and missed or doubled tickets.
- **Losing or changing historical sales totals**, beyond the intended corrections (orphans removed, discounts applied, duplicates removed).
- **The shop unable to take orders during the switch-over.**
- **Two ways to write an order left alive after cut-over.** That's the drift we're removing.

## 3. Constraints

- **Production rules** (CLAUDE.md):
  - test on the local stack only
  - production changes only after 22:00 Mon–Sat or any time Sunday, Bangkok time, with Damian's explicit go
  - never trust `user_metadata`
- **The print-bridge contract** (PLAN.md, "print_jobs contract"): the columns, types and meaning of `print_jobs` stay exactly as they are, and the bridge listens for `status=eq.pending`. Check against `/Users/damianaung/Code/print-bridge` before changing who inserts the row.
- **Devices:** about 12 shop devices may keep an old page open for a while after a deploy. During each stage both the old and the new frontend must keep working, or old pages must be forced to reload.
- **Access:** device accounts with only the `pos` module create and complete orders. Device accounts with only the `menu` module must not. The existing `can_use('pos')` / `is_staff()` / `is_admin()` helpers decide this.

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **One `order_lines` table.** Extras and combo members are lines with a `parent_line_id`. | One place to count everything sold. Combos fit without a special case. The rules that tie a child to its parent need CHECKs and a trigger. | **Chosen by Damian.** |
| B | `order_lines` plus a separate `order_line_extras` table. | Each table is simpler on its own. But counting everything sold means adding up two tables, and combo members need a third table or a special case. | Rejected. |
| C | Keep the JSON and fill a reporting table from a trigger. | The smallest change, but the data isn't normalized and still has two sources of truth. | Rejected: goes against "normalized and rigid". |

## 5. The design

### 5.1 Tables

**`order_lines`** (new)

| Column | Type | Rule |
|---|---|---|
| `id` | uuid PK | |
| `order_id` | uuid not null → `orders(id)` on delete cascade | Indexed. |
| `parent_line_id` | uuid null → `order_lines(id)` on delete cascade | Indexed. Null only for `kind = 'item'`. |
| `menu_item_id` | uuid not null → `menu_items(id)` on delete restrict | Indexed with `order_id`. |
| `kind` | text not null, CHECK in (`item`, `extra`, `combo_member`) | |
| `position` | smallint not null | Order of lines on the ticket and screen. Unique per `(order_id, parent_line_id, position)`. |
| `quantity` | integer not null, CHECK > 0 | For child lines, the quantity **per one parent**. |
| `unit_price` | numeric(10,2) not null, CHECK >= 0 | A snapshot at the moment of sale: menu price for items, `menu_item_extras.additional_price` for extras, 0 for combo members. |
| `line_total` | numeric(10,2) not null | `unit_price × quantity × parent quantity`. Written by the server and checked in tests. |
| `discount_share` | numeric(10,2) not null default 0 | This line's share of the order discount (5.4). |
| `name_burmese`, `name_english` | text | Snapshots of the names. `name_burmese` is not null. |
| `note` | text null | Free text only: taste levels, quick notes, custom text, "Takeaway". It never holds extra names. |

Rules enforced by CHECKs and one constraint trigger:
- `kind = 'item'` ⇔ `parent_line_id is null`.
- The parent of an `extra` or `combo_member` is a line of the same order with `kind = 'item'`. So there's one level of nesting, and an extra can't hang off another extra.
- For a `combo_member` line, the parent's menu item is a combo, and this menu item is one of its members (via `combo_members`).
- For an `extra` line, the pair (parent menu item, this menu item) exists in `menu_item_extras` **at the time of sale**. That's checked inside `create_order()`, not by the trigger, because extras can be unlinked later and history must stay valid.

**`combo_members`** (new; replaces the `menu_items.combo_members` JSON, untangle fix 7)
- `combo_id → menu_items(id)` on delete cascade
- `member_item_id → menu_items(id)` on delete restrict
- `quantity int > 0`
- `position`
- PK `(combo_id, member_item_id)`
- A CHECK trigger ensures `combo_id` points at an item with `is_combo` set.
- `combo_slots`, `combo_type` and `combo_note_summary` are dropped. Only fixed combos exist; the summary is worked out when the combo is shown or printed.

**`order_counters`** (new): `day date primary key`, `last_number int not null`. It's only touched inside `create_order()`, via `insert … on conflict (day) do update set last_number = order_counters.last_number + 1 returning last_number`.

**`orders`** (changed)

| Change | Detail |
|---|---|
| `order_number` | Format `ORD-YYYYMMDD-NNN`, built from the Bangkok date, at least 3 digits. Add a **unique index on new rows**: `create unique index … on orders(order_number) where created_at >= '<cut-over>'`. Old duplicates stay as history. |
| `pos_order_status` | Becomes a new enum `order_status` (`pending`, `out_for_delivery`, `completed`, `cancelled`). Data: `refunded` → `cancelled` plus `payment_status = refunded`. `preparing` and `ready` don't exist in any row. |
| `payment_status` | Gains `refunded`. |
| `payment_method` | Becomes a new enum `payment_method` (`cash`, `qr`), nullable, no default. Data: `unpaid` → null. |
| Status rule | CHECK `(payment_status = 'unpaid') = (payment_method is null)`. |
| `served_by` | Renamed to `created_by` (FK `auth.users`, on delete set null, indexed). Plus a new `created_by_name text`. Old orders stay null. |
| `created_at` | Not null. |
| `updated_at` | Not null, maintained by a trigger. |
| `subtotal`, `discount_amount`, `delivery_fee`, `total_amount` | Become `numeric(10,2)` not null. CHECK `total_amount = subtotal - discount_amount + delivery_fee`. CHECK `discount_amount between 0 and subtotal`. |
| Removed after cut-over (stage 3) | `order_items`, `item_notes`, `item_extra_prices`, `selected_extras`, `session_token`. |

`order_source` and `delivery_provider` keep their existing CHECKs. `delivery_fee_paid` and `delivery_trip_id` stay as they are.

**`menu_items`** (changed)
- `archived_at timestamptz null`. The 15 `Discontinued` items are archived and given back a real category. Damian picks the categories; the default is the category of their most-sold history line, or `Rice`.
- The `menu_category` enum drops `Discontinued` and `Other`.
- `is_combo` stays. The `Combo` category is dropped and combos use `is_combo`.
- The midnight cron that re-activates items skips archived ones.
- Delete stays possible only for items that never sold. The FK restrict from `order_lines` enforces that.

**`monthly_sales`**: dropped in stage 3. Reports read `order_lines` through:
- view **`sales_lines`**: one row per line of a `completed` order, with `day` (Bangkok date of `created_at`), `menu_item_id`, `kind`, `quantity_sold` (quantity × parent quantity), `gross` (`line_total`), `net` (`line_total - discount_share`), `order_type`, `payment_method`
- function **`sales_by_item(from date, to date)`**: what the dashboard and the item details dialog call

The view is `security_invoker = true`, so RLS applies.

**Unused enums dropped:** `serve_type`, and the old `pos_order_status` once replaced. `menu_tags` is already attached (`menu_items.tags menu_tags[]`), so it stays.

### 5.2 Functions (all `security definer`, `set search_path = ''`, `execute` granted to `authenticated` only, each checks `can_use('pos')` first)

| Function | What it does, in one transaction |
|---|---|
| `create_order(p jsonb) returns orders` | Validates the payload (5.3). Takes the next number from `order_counters`. Inserts `orders`, then the `order_lines` with snapshotted prices from the current menu (an archived or inactive item is refused). Computes the totals and discount shares. If `p.payment_method` is given, the order is saved `paid` with that method, as the cart allows today. Sets `created_by` / `created_by_name` from `auth.uid()` and the `shop_accounts` username or the employee's name. Inserts the `print_jobs` row (5.5) **only when the shop setting `autoPrintKitchenTicket` is on**; it is `true` on production. **Idempotent:** the client sends `p.client_request_id uuid`, stored in a unique column `orders.client_request_id`; a repeat returns the existing order. |
| `update_order_lines(order_id, p jsonb)` | For editing a pending order: replaces its lines and recomputes totals in one step. Only while `pending`. Reprints when auto-print is on, as `Orders.jsx` does after an edit today. |
| `pay_order(order_id, method)` | `unpaid` → `paid` with a method. Idempotent when already paid with the same method. |
| `complete_order(order_id)` | `pending`/`out_for_delivery` → `completed`. Requires `paid`; the Complete button only appears on paid orders today. A delivery order must also be assigned to a staff trip or to Bolt. Today the two code copies check that differently (`isDeliveryUnassigned` versus `delivery_fee_paid`), so the builder writes one check and confirms it matches what staff see. Idempotent. |
| `set_out_for_delivery(order_id, trip_id null)` | Delivery orders only. Links the trip in the same step. |
| `cancel_order(order_id, reason)` | Any open order (`pending` / `out_for_delivery`) → `cancelled`. If it was paid, `payment_status` becomes `refunded`. That's today's "Refund Bill", which any POS account uses during service: 193 times so far, the latest on 2026-12-04. If unpaid, it stays `unpaid`. There's no refund after an order is completed; today there isn't either. |
| Trip functions | Create trip + link orders, transfer, delete: these replace today's separate writes in `deliveryTripStore`, so trips are never orphaned. |

The old `orders` insert and update policies for `pos` are removed in stage 3. From then on the functions are the only write path. Select stays.

### 5.3 What the tablet sends to `create_order()`

```json
{
  "client_request_id": "uuid",
  "order_type": "dine_in | takeaway | delivery",
  "table_number": 4,
  "customer": { "id": null, "name": "", "phone": "", "delivery_address": "" },
  "delivery_provider": null,
  "delivery_fee": 0,
  "discount_amount": 0,
  "payment_method": null,
  "notes": "",
  "lines": [
    { "menu_item_id": "uuid", "quantity": 2, "note": "Less spicy",
      "extras": [ { "menu_item_id": "uuid", "quantity": 1 } ] }
  ]
}
```

- Prices aren't sent.
- Combo members aren't sent. The server expands a combo from `combo_members`.
- `payment_method` is optional: `cash` or `qr` when the customer pays at the counter while ordering.
- `delivery_fee` and `discount_amount` are entered by staff, so they are sent. The server checks them: the fee is ≥ 0, and the discount is between 0 and the subtotal.

### 5.4 Money rules (one place: the database; `orderMath.js` mirrors them for the live cart preview only)

- An item line's line total = `unit_price × quantity`.
- An extra line's line total = `unit_price × quantity × parent quantity`.
- A combo member's line total = 0.
- `subtotal` = sum of all line totals.
- `total_amount` = `subtotal - discount_amount + delivery_fee`.
- `discount_share`: the order discount split across lines in proportion to their line totals, rounded to 0.01. The rounding remainder goes to the largest line, so the shares add up exactly.

### 5.5 Kitchen ticket

`create_order()` inserts the `print_jobs` row itself, with the same columns and values `printerService.sendToKitchenPrinter` produces today:

| Column | Value |
|---|---|
| `items[]` | One entry per `kind = 'item'` line: `name` (Burmese, falling back to English), `qty`, `price` / `final_price` = unit price + sum of its extras' per-unit prices, `extra_price` = that extras sum. `note` = the extra names first, then the free-text note, joined by `", "`. For a combo, the member names go into the note the way `combo_note_summary` does today. |
| `table_no` | Same rule as today: `T-<n>`, `TA-T<n>`, `Takeaway`, `Delivery`. |
| `payment_method` | Null prints as "Cash" in the bridge, so the function writes the label the bridge prints today when unpaid. The builder confirms what the bridge shows for null versus `unpaid`, and keeps the printed text identical. |

**Ticket change, flagged:** today extras sit in the note wherever the note dialog put them. From now on they always come first. The kitchen sees the same words in a fixed order. *(My call; see 7.)*

The "reprint" button keeps calling a reprint function that builds the same row from the lines.

### 5.6 Customer triggers

- **`trg_sync_order_customer`:** runs only `before insert`, and `before update of customer_name, customer_phone, delivery_address`.
- **`trg_recalc_customer_after_order`:** runs only on insert, `after update of status, customer_id` when the value changed, and on delete. Its favourites query reads `order_lines` instead of the JSON.

### 5.7 Realtime

- `orders_broadcast_trigger` and `orders_broadcast_changes()` are dropped.
- A new `after insert or update` trigger on `orders` calls `realtime.send` on a **private** topic `shop:orders`. The payload is `{id, status, payment_status, updated_at, op}`. It's authorized by an RLS policy on `realtime.messages` for `can_use('pos')`.
- `orders` is removed from the `supabase_realtime` publication. `print_jobs` and `delivery_pager_jobs` stay, for the bridges.
- On a message, clients refetch only that order, and only the columns the screen shows.
- `ActiveOrdersTab` and the waiting-time store subscribe to the one topic.
- Tabs unsubscribe on `visibilitychange` to hidden. When they become visible again they resubscribe and refetch the active orders once.

### 5.8 Frontend

- **`src/utils/orderMath.js`:** line total, cart subtotal and total for the live preview, `tableLabel`, `needsTrip`. All the copies in `NewOrderTab`, `ActiveOrdersTab`, `PaymentModal` and the rest are replaced (untangle fix 3).
- **One constants module** (untangle fix 4): categories, statuses, `DEFAULT_TRIP_FEE = 20`, `DEFAULT_OPENING_DAYS`.
- **One menu module** (untangle fix 6): it fetches items with extras and combo members, applies archived and inactive rules, and fixes the `requires_addon` guard.
- **The note and addon dialogs return structured extras:** `[{menu_item_id, quantity}]` plus a free-text note, instead of a combined string and a price.
- **`orderStore`:** owns `createOrder`, `payOrder`, `completeOrder` and the rest, as thin `rpc()` calls. Components never call `.from('orders').insert/update`.
- **Screens read lines.** Order history, the order details dialog, the customer page and the delivery trip lists read `order_lines`, with pagination on history (50 per page).
- **`printerService.sendToKitchenPrinter`:** removed for new orders, because the server prints. The reprint button calls the reprint function.

### 5.9 Database-review clean-ups (same migrations)

- Partial indexes `where status = 'pending'` on `print_jobs` and `delivery_pager_jobs`.
- Drop the view `menu_items_with_extras`.
- `set search_path = ''` on the 6 flagged functions.
- Revoke `execute` on trigger functions from `anon` and `authenticated`.
- Index `daily_expenses.recorded_by` and `delivery_pager_jobs.order_id`.
- Drop `idx_employee_absences_employee_date` and the 4 unused indexes.
- `numeric(10,2)` on `menu_item_extras.additional_price`, `employees.daily_rate` and `employees.salary`. Not on `print_jobs`.
- The `updated_at` trigger on `employees`, `monthly_overheads`, `customers` and `quick_notes`.
- **Damian, in the dashboard:** turn on leaked-password protection.

### 5.10 History (backfill)

Every existing order gets lines built from its JSON:
- Each `order_items` entry becomes an `item` line.
  - **name, quantity:** from the JSON
  - **unit price:** the entry's `price`
  - **note:** from `item_notes[cart_id]`
- The 7 lines that point at 2 deleted menu items get two placeholder `menu_items`, archived, named from the line snapshot.
- **Extras in history can't be identified.** Only a price and a note were stored. For the 3,375 old lines with `extra_price > 0`, one `extra` line is written per item line, pointing at one archived placeholder item, "Unrecorded extra (before 2026-12)", with `unit_price = extra_price`.
  - So old revenue stays exact.
  - Old extras are counted as "unrecorded" rather than as fried eggs and so on.
- **Combo members in history:** not expanded (393 old combo lines). The current member list may differ from what was served then.
- **Discount shares** are computed for history with the same rule.
- **Reconciliation:** for every order, the sum of `line_total` = the stored `subtotal`, except the 6 orders that already don't match today. They are listed, kept as they are, and logged.

### 5.11 Stages (each tested on the local stack, then shipped in a shop-closed window with Damian's go)

| Stage | Database | Frontend | Old pages still working? |
|---|---|---|---|
| **1. Quick fixes** | New order-number counter in the existing `set_order_number` trigger. The 5.9 clean-ups. Customer trigger conditions (5.6). Status data migrated (refunded, unpaid) **with compatibility kept**. | None, or the minimal changes for status labels. | Yes. |
| **2. Lines and functions** | `order_lines`, `combo_members`, `order_counters`, `archived_at`, the functions, the `sales_lines` view, history backfill. A trigger keeps `order_lines` in sync from the old JSON for orders written by old pages. | The new order flow, dashboard, history, trips and realtime ship. A "new version, reload" banner forces old pages to reload. | Yes: the sync trigger covers their writes until they reload. |
| **3. Lock down** | Drop the sync trigger, the JSON columns, `monthly_sales`, the old broadcast trigger and the old enums. Remove the direct insert and update policies on `orders`. Add the unique order-number index. | Remove leftovers. | No longer needed. |

**Print test at each stage:** `print-bridge/fake-printer.js` against the local stack, then one real ticket on production before opening.

## 6. Decided by Damian

- Option A: one `order_lines` table, with extras and combo members as child lines.
- Extras must be countable like items, for future inventory and procurement.
- The tables must be normalized and rigid.
- Every finding from the database review is fixed in Phase 3.
- Statuses (4 order, 3 payment, method nullable), from the status audit: agreed earlier.
- Archive instead of delete, replacing `Discontinued`: agreed in round 2.
- Record who created each order, from the sign-in.

## 7. Claude's calls (check these)

1. **Old orders:** extras become one "Unrecorded extra" line per item line; combo members aren't expanded (5.10).
2. **Discount split** in proportion to line totals, remainder to the largest line (5.4).
3. **`create_order()` inserts the ticket itself** (5.5), only when auto-print is on, as today. Extras always come first in the ticket note.
4. **The server is the only source of prices.** The client sends `menu_item_id`s and quantities. Staff-entered discount and delivery fee are checked, not recomputed.
5. **`client_request_id`** makes a double-tap on "Place order" safe.
6. **Three stages**, with a sync trigger in stage 2 so devices on old pages can't break history.
7. **Default category for the 15 Discontinued items:** the category of their history, otherwise Rice, unless Damian picks.
8. **`menu_tags` stays**, because it is in use.
9. **Cancel and refund keep today's floor rules.** Any POS account can cancel an open order, and a paid one becomes refunded. There's no admin-only refund and no refund after completion.
10. **Paying while ordering stays possible:** an optional `payment_method` in the order.

## 8. Left to the builder

- **Exact SQL**, migration split and names, pgTAP tests per function. Every rule in 5.1 gets a test that it refuses bad data. Reconciliation tests (5.10).
- **What `print_jobs.payment_method` must hold** for unpaid orders, so the printed text stays identical. Read the bridge.
- **The edit flow for pending orders:** whether today's edit reprints, and whether `update_order_lines` must.
- **The "new version, reload" mechanism:** a version check against a `/version.json` that Netlify serves, or similar.
- **`realtime.messages` RLS policy** and private-channel setup on the local stack.
- **The UI for picking the category of each archived item**, or a one-off SQL list Damian confirms.
