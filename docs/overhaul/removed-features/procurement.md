# Procurement (removed 2026-12-06)

## 1. Purpose

- A market or grocery list with items grouped by vendor.
- Confirming a list creates a procurement order, which can be exported as a PDF to send to vendors.
- Order statuses and order history.
- **Live data:** `market_list` has 19 rows and `vendors` has 5. `procurement_orders` and `procurement_order_items` have 0, so orders were never placed in practice.

## 2. Screens and routes

- `/procurement`, with the tabs: Market List, Order Status and Order History.
- Vendor editing.
- Sidebar and staff-access entries.
- **Access check missing:** staff can open the route by URL even when it's hidden from them.

## 3. Code

- **Page:** `src/pages/Procurement.jsx`.
- **Components:** all of `src/components/procurement/*`.
- **Store:** `src/stores/procurementStore.js`, which makes 19 database calls.
- **Utilities, constants and packages used only here:**
  - `src/utils/pdfGenerator.js`, plus the `jspdf` and `jspdf-autotable` packages
  - `constants.js` `vendorColors`
  - the procurement toast helpers in `toastUtils.jsx:33-72`
- **`InventoryItems.jsx` imports the procurement store.**

## 4. Database

| Item | Details |
|---|---|
| `market_list` (19 rows) | Foreign keys:<br>• `vendor_id` → `vendors`<br>• `inventory_item_id` → `inventory_items` (cascade)<br>• `added_by` → `auth.users`<br>**RLS lets the public role do anything.** |
| `procurement_orders` (0 rows) | Foreign key: `vendor_id` → `vendors` (cascade). RLS lets the public role insert and update. |
| `procurement_order_items` (0 rows) | Foreign keys:<br>• `order_id` → `procurement_orders` (cascade)<br>• `vendor_id` → `vendors`<br>• `inventory_item_id` → `inventory_items`<br>• `market_list_item_id` → `market_list` |
| `vendors` (5 rows) | Shared with inventory (`inventory_items.default_vendor_id`). Drop it together with inventory. |
| `generate_order_number()` | **Dead function.** It refers to a table, `market_lists`, that doesn't exist, and no trigger uses it. This is NOT the orders number trigger; that one is `set_order_number`, which stays. |
| `update_market_list_counts()` | Function with no trigger attached, so it looks dead. |
| Enums | `ingredient_category` may be used by `inventory_items`. Drop it with inventory. |
| Cron jobs | None. |
| Realtime | None. |

## 5. Links to features that stay

None found in `orders`, `menu_items` or `employees`.

## 6. Data export

Exported to CSV on 2026-12-06 in `exports/2026-12-06/` (gitignored, outside the repo).

## 7. Removal steps

Removed: `/procurement`, `src/components/procurement/`, `procurementStore`, `pdfGenerator.js`, the `jspdf` and `jspdf-autotable` packages, `vendorColors`, and the market-list toasts. Dropped: `procurement_order_items`, `procurement_orders`, `market_list`, `update_market_list_counts()`, `generate_order_number()`.

Code removed in commit `c4907ce` (branch `feat/phase2-remove-features`). Database: migration `20261206075558_remove_dead_features.sql`, tested on the local stack; **not yet applied to production** (see `../phase2-runbook.md`).
