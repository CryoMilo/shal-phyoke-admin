# Untangle scan: orders, POS and delivery (2026-12-06)

This is a read-only scan written by a subagent. Paths are relative to `src/`.

## Direct Supabase calls (file:line → table)

| Table | Where |
|---|---|
| **orders** | ActiveOrdersTab.jsx:59, 653, 684, 700, 1039, 1110, 1168, 1182<br>OrderHistoryTab.jsx:53<br>pages/Orders.jsx:100, 110<br>orderRequestStore.js:260<br>deliveryTripStore.js:69, 116, 148, 176, 205, 277<br>waitingTimeStore.js:28 |
| **monthly_sales** | ActiveOrdersTab.jsx:614, 649, 1060, 1103 |
| **menu_items** | ActiveOrdersTab.jsx:622, 1070 |
| **customers** | Orders.jsx:126<br>orderRequestStore.js:272<br>DeliveryPagerModal.jsx:68, 246 |
| **delivery_pager_jobs** | DeliveryPagerModal.jsx:237 |
| **print_jobs** | printerService.js:43 is the only writer. It is called from Orders.jsx:151, orderRequestStore.js:301 and PrintKitchenTicketButton.jsx:13. |
| **order_requests** | orderRequestStore.js:26, 146, 179, 206, 285 |
| **delivery_trips** | deliveryTripStore.js:18, 50, 100, 218, 252, 290 |
| **quick_notes** | quickNoteStore.js:19, 43, 66, 99, 145, 177 |
| **Realtime on orders** | ActiveOrdersTab.jsx:85<br>waitingTimeStore.js:57 (never subscribed)<br>DeliveryNotificationListener.jsx:9 (does nothing) |

## Hidden links

- **Order completion and the `monthly_sales` writes exist twice.** One copy is in `ActiveOrdersTab.jsx:600-667` (single order) and the other in `:1029-1132` (table bills). They have already drifted:
  - only `:1089` writes `menu_item_name_english`
  - only the table version checks for errors
- **Completion is not atomic.** It runs check, then insert into sales, then update the order (`:613→649→652`). The only guard against double completion is an in-memory Set (`:35`), which does nothing across devices. If the update fails, the sales rows exist but the order stays active.
- **The sales row math is questionable.**
  - `total_revenue` ignores `discount_amount` (`:640`, `:1093`).
  - `delivery_fee` is copied onto every item row (`:646`, `:1099`).
- **The completion code looks up `menu_items` for each item's category** (`:621`, `:1069`), although `order_items[].category` already holds it (`Orders.jsx:76`).
- **The line-price formula is written about 10 ways:**
  - orderStore.js:256
  - Orders.jsx:79-80
  - printerService.js:16-22
  - orderUtils.js:39-40
  - OrderRequestDetailModal.jsx:249-251
  - ActiveOrdersTab.jsx:640, 887, 1093, 1267

  Two of these are already bugs:
  - `NewOrderTab.jsx:646-647` drops extras from the cart line.
  - `NewOrderTab.jsx:987` drops extras, fees and discount from the draft total.
- **Item notes are looked up in a different order.** `printerService.js:30` prefers `item_notes[cart_id]`; `ActiveOrdersTab.jsx:890` and `:1259` prefer `item.note`.
- **The payment-status rule is written twice:** `Orders.jsx:56-57` and `orderRequestStore.js:252-253`. `ActiveOrdersTab.jsx:674` and `:1140` each build the same "paid" update object.
- **Status lists are copied in several places.**
  - Active statuses: ActiveOrdersTab.jsx:61, waitingTimeStore.js:30, waitingTimeUtils.js:50.
  - History: OrderHistoryTab.jsx:25-28, 55.
  - Order requests: orderRequestStore.js:28, OrderRequestCard.jsx:27-35, OrderRequestDetailModal.jsx:40-48, OrderRequestsSection.jsx:44-50.
- **The "needs a delivery trip" check is repeated 7 times:** `order_type==="delivery" && !delivery_fee_paid` in ActiveOrdersTab.jsx.
- **The trip fee of 20 is hard-coded in about 17 places:**
  - deliveryTripStore.js:90, 104, 127
  - DeliveryTripSelectModal.jsx:8, 14, 28
  - DeleteTripModal.jsx:95
  - TransferTripModal.jsx:86
  - TodayTripsModal.jsx:119
  - StaffTripSummary.jsx:75, 86, 362
  - DeliveryTripTracker.jsx:76, 89, 183, 357
- **The trip roll-up is computed twice:** `StaffTripSummary.jsx:70-89` and `DeliveryTripTracker.jsx:55-93`.
- **The ticket's table label and the screen's header label are worked out separately.** `printerService.js:34-41` builds `print_jobs.table_no` its own way; `ActiveOrdersTab.jsx:373-382` and `:731-737` build the on-screen label. print-bridge reads `table_no`.
- **The `print_jobs.order_no` fallbacks rarely fire.** printerService falls back to `id.slice(0,8)` and then `NEW-…` (`printerService.js:44`). In practice the database trigger `set_order_number` fills `order_number` on insert, so the fallback is only reached when an order object without a number is printed (checked in the database).
- **The `print_jobs` payload accepts several input shapes:** `quantity || qty`, and `extra_price ?? item_extra_prices` (`printerService.js:16-26`). It also writes `price` and `final_price` as the same value.
- **Syncing `building_info` to `customers` is done in three places:** Orders.jsx:121-135, orderRequestStore.js:267-281 and DeliveryPagerModal.jsx:242-255. `DeliveryPagerModal.jsx:66-80` also refetches data that the join at `ActiveOrdersTab.jsx:60` already loaded.
- **Approving a QR order is not atomic** (`orderRequestStore.js:259→284`). The order is inserted, then the request update runs, and a failure there is only logged. The request stays approvable, so a second click creates a duplicate order.
- **Trip writes are not atomic.** `deliveryTripStore.js:99→115` can leave an orphan trip; the same applies at `:204→217` and `:276→289`.
- **"This month" uses two time zones.** `deliveryTripStore.js:45-46` uses the device's local `startOfMonth`; everywhere else uses Bangkok time.
- **The auto-print rule is read in two places:** `Orders.jsx:41/145` and `orderRequestStore.js:298`.
- **Opening the new-order tab resets the cart.** `NewOrderTab.jsx:75-77` calls `setOrderType("dine_in")` on every mount, which also zeroes the delivery fee, so switching tabs resets a draft delivery order.
- **Module-level globals.** `orderRequestStore.js:8-9` holds the realtime channel and a debounce timer; `ActiveOrdersTab.jsx:35` holds the in-progress Set. The two debounce delays differ (350 ms and 300 ms).

## Needless links

- **Components write to the database directly instead of through a store.** ActiveOrdersTab.jsx makes 13 calls. Orders.jsx:100-131 creates the order in the page and passes `processOrder` down. OrderHistoryTab.jsx:53 and DeliveryPagerModal.jsx do the same. Meanwhile `orderStore.js` saves nothing to the database.
- **PaymentModal mounts `WaitingTimeClock` up to 3 times**, and each mount fetches orders.
- **Night mode lives in the cart store** (`orderStore.js:20, 33-41`), although it is app-wide UI state.
- **`orderRequestStore` reads `useStaffAccessStore.getState()` directly.**
- **`deliveryTripStore` uses one shared `loading` flag** for unrelated actions.
- **`Orders.jsx:230` passes `onOpenSoundAlerts`**, which nothing reads.

## Surplus

- **`soundUtils.js`**: the file is never imported, and `playDeliveryNotificationSound` is a no-op.
- **`DeliveryNotificationListener.jsx`**: a realtime subscription that does nothing, mounted at `main.jsx:55`.
- **`orderStore.loadOrder`** has no callers. `editingOrderId` is therefore always null, and the edit branch at `Orders.jsx:98-107` is dead.
- **`Orders.jsx:146-150`**: the `orderToPrint` fallback is dead.
- **`waitingTimeStore.subscribeToOrders`** is never used, so the waiting clock never updates live. `lastUpdated` is unused too.
- **`deliveryTripStore.undoTrip`** is an unused pass-through.
- **TableBillsModal leftovers**: the "Delivery Hub"/"Takeaway Hub" labels can never show, and `confirmAction.type` is never read.
- **PaymentModal's `title` prop** is never passed by any caller.

## Special cases

**Supabase results never checked** (supabase-js returns errors instead of throwing): ActiveOrdersTab.jsx:613, 621, 649, 652 (completion), 683 (shows "Payment recorded" even on failure) and 699 (cancel or refund).

**try/catch blocks that can never fire**, because the awaited calls don't throw:
- Orders.jsx:124-134
- orderRequestStore.js:270-280
- DeliveryPagerModal.jsx:244-254
- `orderRequestStore.js:300-305` and `Orders.jsx:160`: `sendToKitchenPrinter` never throws, so the "Kitchen ticket sent" toast appears even when the print request failed.

**Errors that are only logged** (console.error and nothing else):
- ActiveOrdersTab.jsx:691, 1157
- orderRequestStore.js:43, 294
- deliveryTripStore.js:37
- quickNoteStore.js:56
- waitingTimeStore.js:45

**Timers and hacks:**
- `soundAlertService.js:86-97` polls every 100 ms with a 2 s timeout, and `:106` treats "timed out" as success.
- `deliveryTripStore.js:292` deletes every row with `.neq("id", zero-uuid)`.
- `ActiveOrdersTab.jsx:98` has a `console.log` left in production.

**Single-use parameters:** `deleteTrip(successMessage)` exists only for `undoTrip`.

**Disabled tests:** none.

## Proposed structural fixes

**1. Order lifecycle as one Postgres function per step: create, pay, complete, cancel/refund.**

`complete_order` should write `monthly_sales` and the status change in one transaction, and be idempotent through a unique `order_id`. Decide the discount and delivery-fee rules once there. Solves:
- the two completion copies, the unchecked errors and the in-memory Set
- payment and cancel written twice
- the order being created inside the page
- the dead edit branch

**2. One `orderMath.js`** with `lineTotal`, `itemNote`, `tableLabel`, `paymentStatusFor` and `needsTrip`, used everywhere, including the print payload. Solves:
- the ~10 price formulas (and the NewOrderTab bugs)
- the two note-lookup orders
- the separate table labels
- the payment-status rule
- the 7 trip checks

**3. One constants module** for the status lists and `DEFAULT_TRIP_FEE`.

**4. One store helper for side effects after an order is created or approved** (customer `building_info` sync and auto-print), which checks every error. Solves the swallowed errors and the false "sent" toast.

**5. Make the multi-step trip and approval writes atomic** (Postgres functions), so a double click can't create a duplicate order.

**6. Delete dead code:**
- `soundUtils.js` and `DeliveryNotificationListener.jsx`
- `loadOrder`/`editingOrderId`
- `undoTrip`
- `subscribeToOrders` (or use it to keep the clock live)
- the `onOpenSoundAlerts` prop and the unreachable hub labels

Also move `WaitingTimeClock` out of PaymentModal and night mode out of `orderStore`.
