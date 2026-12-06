# QR table ordering and nearby-delivery customer portal (removed 2026-12-06)

Damian, 2026-12-06: "not being used right now but I have plans for its future use. You can remove them for now and log it like any other removed features." Keep this file complete enough to rebuild the feature later.

## 1. Purpose and history

- **Original idea:** customers scan a QR code on their table, get a table session, order from their phone and see their table's bill.
- **Later version:** a nearby-delivery ordering portal. The customer's location is checked against the shop's position, they pick items, and admins confirm stock ("stock check"). The customer then pays by PromptPay QR and uploads a payment slip, and an admin approves the request in the admin app, which turns it into a real order. A Telegram bot notifies the shop.
- **Live data (2026-12-06):** `order_requests` has 0 rows, `table_sessions` has 2, `orders` with `order_source='qr'` has 9, and the `payment-slips` bucket holds 4 files.

## 2. The portal app (separate repo, not deleted)

- Repo: `github.com/CryoMilo/shalphyoke-customer-portal`. Local copy: `/Users/damianaung/Code/shalphyoke-customer-portal`. Vite + React, hosted on Netlify.
- **Pages:** OrderLanding, QROrder, QRStatus, QRComplete, LocationRequest.
- **Flow:** menu, then cart, then contact details, then stock check, then payment, then waiting for approval.
- **Supabase calls (all as anon):**
  - `menu_items`, `menu_item_extras`: read
  - `weekly_menu`, `weekly_menu_items`: **these tables no longer exist**
  - `customers`: read and write, plus the `search_customers` RPC
  - `order_requests`: insert, update and read, plus realtime `postgres_changes` per request
  - `orders`: insert and read; `session.js` reads active orders for a table; realtime per table (`useRealtimeOrders.js`)
  - `table_sessions`: insert and read
  - Storage `payment-slips`: upload, update and public URL
- **Status values it uses:**
  - `order_requests.status`: stock_checking, awaiting_payment, paid_pending_approval, cancelled
  - `stock_status`: pending_check, stock_confirmed, rejected
  - Its `types/index.d.ts` lists an order status `delivered` that the database enum doesn't have.
- **Security:** `VITE_TELEGRAM_BOT_TOKEN` is a `VITE_` variable, so it is bundled into the public JavaScript. Anyone could read it. **Rotate the bot token** before the portal goes live again, and send notifications from an Edge Function instead.

## 3. Admin-side code (this repo)

- **Store and test:**
  - `src/stores/orderRequestStore.js` (323 lines; realtime channel `order-requests-admin-realtime`, approve, stock confirm, change request, reject)
  - `src/stores/__tests__/orderRequestStore.test.js`
- **Components:**
  - `src/components/orders/OrderRequestsSection.jsx`
  - `OrderRequestCard.jsx`
  - `OrderRequestDetailModal.jsx` (shows the payment slip at full size)
- **Mounted from:** `ActiveOrdersTab.jsx` (the `OrderRequestsSection` block).
- **Menu field:** `menu_items.requires_stock_check` (12 items) is edited in `MenuForm.jsx` and `menuSchema.js`. It exists only for the QR stock check. Remove it from the form, and drop the column or keep it for the future (to decide).

## 4. Database

| Kind | Item | Notes |
|---|---|---|
| Table | `order_requests` (0 rows, 28 columns) | FKs: `customer_id` → `customers`, `final_order_id` → `orders`. CHECK constraints on `status` and `stock_status`. Trigger `trg_order_requests_updated_at` with function `update_order_requests_updated_at()`. In the realtime publication. **Policies allow the public role to insert, update and select.** |
| Table | `table_sessions` (2 rows) | CHECK on status (active, expired, abandoned). Anon insert and select policies. |
| Policies on tables that stay | `orders`: `qr_insert_orders`, `qr_select_orders`, `qr_no_update_orders`, `qr_no_delete_orders` (anon), plus **"All users can create/update/view orders" (public role)**<br>`customers`: "Allow anon read/write to customers" (ALL anon)<br>`menu_items`: `public_read_menu` (anon)<br>`menu_item_extras`: `public_read_menu_extras` (anon) | Remove all anon access. **Today the anon key can read and update every order, including customer names, phones and addresses.** |
| Columns on tables that stay | `orders.session_token`, `orders.order_source` (keep the column for future channels), `menu_items.requires_stock_check` | decide on each |
| Function | `search_customers` | **Keep**: the admin customer search uses it. Revoke anon EXECUTE. |
| Function | `delete_expired_payment_slips()` plus cron `purge-expired-payment-slips` (hourly, **failing**) | remove both |
| Storage | bucket `payment-slips` (public, 5 MB, images only, 4 files), policies "Allow anonymous uploads/update to payment-slips" | export or delete the files, then drop the bucket and its policies |
| Realtime | `order_requests` in `supabase_realtime` | remove from the publication |

## 5. Links to features that stay

- **`orders`:** 9 past orders have `order_source='qr'`. Keep them as history.
- **`customers`:** the portal created or updated customer rows. Keep them; the admin uses them.
- **`ActiveOrdersTab`:** remove the requests section.

## 6. Data export

- `table_sessions`: 2 rows.
- The 4 payment slips: delete them (they're personal data), or export them if Damian wants to keep them.

## 7. Removal steps

Removed: `orderRequestStore` and its test (and its realtime channel), OrderRequestsSection, OrderRequestCard, OrderRequestDetailModal, and their block in ActiveOrdersTab. Dropped: `order_requests`, `table_sessions`, `update_order_requests_updated_at()`, `delete_expired_payment_slips()`. The anon policies and the purge cron went in Step 2. **Kept:** `orders.session_token`, `orders.order_source`, `menu_items.requires_stock_check`, `search_customers`. **Manual step:** empty and delete the private `payment-slips` bucket in the dashboard (4 files; SQL can't delete storage objects).

Code removed in commit `c4907ce` (branch `feat/phase2-remove-features`). Database: migration `20261206075558_remove_dead_features.sql`, tested on the local stack; **not yet applied to production** (see `../phase2-runbook.md`).

## Bringing it back later

Rebuild on top of the new design:
- an account type for the channel (kiosk, QR or delivery app; see the PLAN staff-auth section)
- Edge Functions for writes from outside the shop
- private storage with signed URLs
- the delivery-link feature (PLAN, future features)
