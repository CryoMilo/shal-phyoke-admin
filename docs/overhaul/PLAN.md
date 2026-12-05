# Overhaul plan: fixes 1–14 plus the security findings (2026-12-06)

This plan comes from three sources: the codebase map (`2026-12-05-codebase-map.md`), the untangle pass (`untangle/`), and read-only queries against the live Supabase database (2026-12-06). Nothing in the code or the database has been changed yet.

**Size:** S is under half a day, M is 1–2 days, L is 3 or more days.

**Print risk:** whether the item can break the kitchen tickets that print-bridge prints from `print_jobs`.

## What the live database showed (2026-12-06)

**Accounts and roles**
- There are only 2 auth users. Staff accounts don't exist yet; that is item 2.
- 5 RLS policies, plus the `is_admin()`/`is_staff()` helpers, trust `user_metadata`, which users can edit themselves. The Supabase advisor rates this ERROR.

**Open access**
- RLS is off on `delivery_trips` and `delivery_pager_jobs`.
- The view `menu_items_with_extras` is SECURITY DEFINER, so it bypasses RLS.
- 8 SECURITY DEFINER functions can be called by anon, without signing in. One of them is `calculate_monthly_employee_bonuses`.
- All 3 storage buckets are public, including `payment-slips`.
- Leaked-password protection is off.

**Scheduled jobs (cron) that fail**
- `daily-order-maintenance` fails every day: the function it calls, `daily_order_maintenance()`, doesn't exist.
- `purge-expired-payment-slips` fails every hour with "Direct deletion from storage tables is not allowed". **Payment slips are never purged.**

**Data correctness**
- `monthly_sales.total_revenue` ignores discounts, and 416 orders have a discount. Revenue on the dashboard is overstated.

**Tickets**
- `print_jobs` has 30 failed jobs and none stuck in pending.
- Both bridges (`index.js` and `delivery-pager-bridge.js`) use the **service-role key**, which bypasses RLS. Tightening RLS will not break them.

**Images**
- The `menu_items` bucket holds just 1 empty file, but 44 menu items still point at Supabase image URLs. The images are gone and the URLs are dead.
- Over the last 24 hours there was no storage traffic. Most requests were `GET /rest/v1/orders` (about 1,100 a day).

**Combos**
- 4 combos are active, and they sold 223 units in the last 90 days.

**Menu names**
- Only 21 of 86 active menu items have a Thai name. Item 14 needs data entry.

**Features being removed**
- Bonus is **still in active use**: the newest `employee_bonus_log` row is from today.
- Daily cash has 0 rows.
- Procurement has 0 orders. The market list has 19 rows.
- Inventory has 88 items, and the newest was added 265 days ago.

## The 14 items

| # | Item | What it touches | Print risk | Needs first | Size | Risk |
|---|---|---|---|---|---|---|
| 1 | Login screen redesign | `Login.jsx`, `RootIndex.jsx`, the redirect rule | no | 10 (design system); best done with 2 if staff sign in differently | S | low |
| 2 | Staff accounts tied to employees (**updated**) | Sign in with **username + 6-digit PIN**. The starting PIN is the birthday as DDMMYY; staff can change it themselves. **Device accounts** for shared tablets can only use POS and Menu management; the same account-type idea later covers kiosk, QR ordering and delivery apps. Supabase Auth needs an email or phone, so use a made-up email (`<username>@staff.shalphyoke.local`) with the PIN as the password, or a custom sign-in Edge Function. A 6-digit PIN needs rate limiting and lockout. Role and account type go in `app_metadata` (`role`: admin, staff or device; `employee_id`). The Edge Function (service role) creates the auth user when an employee is created and deletes it when the employee is deleted. New column `employees.username`; `employees.auth_user_id` is unique. | no | 11a | L | high (auth) |
| 3 | Sidebar animation | **The admin Sidebar:** make the open/close animation smooth on every screen size (transform-based slide, no layout jump, respect `prefers-reduced-motion`) | no | 10 | S | low |
| 4 | Combo manager | `ComboManager.jsx`, `menuStore`, `NewOrderTab`, `menu_items.combo_*`. **Keep and fix; don't remove** (combos are in active use). Store only member IDs, check member availability, stop wiping fields on save, allow price 0. | small: the combo summary prints as an item note | untangle fixes 6 and 7 | M | medium |
| 5 | Egress (**it is realtime, not images**) | See "Item 5: realtime egress" below. Menu photos are not needed for now. Keep `image_url` as an optional field so a Cloudflare R2 bucket can be plugged in later. | no | Phase 3 (order core) | M | medium |
| 6 | Dashboard remaster (**discuss later**: needs F&B business knowledge first) | `Dashboard.jsx`, `processData.js`, `components/dashboard/*`, `monthly_sales` | no | 8, 11c, 10, plus a brainstorm session | L | medium |
| 7 | One employee page with delivery trips | `EmployeeManagement`, `EmployeeTab`, `AbsenceTab`, `DeliveryTripTracker`, `StaffTripSummary`, `deliveryTripStore` | no | 2, 8 (bonus gone), 11a (RLS on `delivery_trips`) | L | medium |
| 8 | Remove bonus (including penalty points), procurement, inventory, daily cash **and QR ordering** | See `removed-features/` (5 docs) | no | Data export, 11b | M | medium |
| 9 | Professional POS order tab | `NewOrderTab` (1,027 lines), `Orders.jsx`, `orderStore`, `PaymentModal`, `AddonSelectionModal` | **YES**: order creation feeds `sendToKitchenPrinter` | 11c (atomic order functions), untangle fixes 3 and 6, 10 | L | high |
| 10 | Design system on DaisyUI | Tailwind/DaisyUI theme, shared components (buttons, modals, drawers, inputs, money and date display) | no | nothing; the base for 1, 3, 6, 9 and 12 | M | low |
| 11 | Critical checks | See "Item 11" below | partly | — | L | high |
| 12 | UI pass on every page with Impeccable | Every page, one at a time | only on the order pages | 10, and 8 (don't polish pages that will be deleted) | L (many S) | low |
| 13 | Shop logo on tickets (**deferred until all fixes are done**) | **print-bridge only**: print a logo bitmap where `printer.println("SHAL PHYOKE")` is (`index.js:321`) | **YES** (bridge) | everything else | S | medium |
| 14 | Thai text on tickets (**deferred until all fixes are done**) | **Clarified:** tickets already print English and Burmese through the canvas render, but Thai text shows as rectangles. Fix: register a Thai-capable font (for example Noto Sans Thai) in print-bridge as a fallback alongside Pyidaungsu. No POS change is needed unless Thai names are added to the payload. | **YES** (bridge) | everything else | S–M | medium |

### print_jobs contract (must not change during the overhaul)

**Columns:**
- `id`, `status` (`pending` → `printing` → `done` / `failed`)
- `order_no`, `table_no`, `items` (jsonb), `note`
- `customer_name`, `customer_phone`, `delivery_address`
- `payment_method`, `subtotal`, `discount_amount`, `delivery_fee`, `total_amount`
- `created_at`, `printed_at`

**Keys inside each `items[]` entry:** `name`, `qty`, `price`, `extra_price`, `final_price`, `note`.

Rules:
- New keys may be **added**. Nothing may be renamed or removed.
- Realtime must stay on for `print_jobs`.
- The bridge filters on `status = pending`.

## Item 11: what I consider critical

- **11a. Roles and RLS (security, urgent).**
  - Move roles to `app_metadata`.
  - Rewrite `is_admin()`/`is_staff()` and the 5 policies that check `user_metadata`.
  - Remove the "anyone signed in can do anything" policies (`USING (true)`).
  - Turn on RLS for `delivery_trips` and `delivery_pager_jobs`.
  - Revoke anon EXECUTE on the 8 SECURITY DEFINER functions.
  - Make the `menu_items_with_extras` view security-invoker.
  - Make `payment-slips` private, served through signed URLs.
  - Turn on leaked-password protection.
  - **Before any of this:** find out what the customer QR site needs as anon (question 3). It reads `menu_items` and writes `order_requests`, `table_sessions` and probably `customers`.
- **11b. Put the schema under version control.** The repo has no migrations now. Pull the live schema into `supabase/migrations/` as a baseline before changing anything. Test every change on a Supabase branch first.
- **11c. Atomic order functions.** Create `complete_order`, `approve_request`, `create_trip`, `pay_order` and `cancel_order` as Postgres functions, with a unique `order_id` on `monthly_sales` so completing twice is harmless. Fix `total_revenue` for discounts from now on (question 12).
- **11d. The two failing cron jobs.**
  - Remove `daily-order-maintenance`, or recreate its function (question 7).
  - Move the payment-slip purge to a scheduled Edge Function that uses the Storage API.
- **11e. Harden print-bridge.**
  - The de-duplication Set is in memory only, so a restart can reprint jobs.
  - The USB device ID is hard-coded.
  - Retry failed jobs (30 failed so far) and alert someone when a job fails.
  - The service key sits on the shop laptop.
  - Note: `sendToKitchenPrinter` never throws, so the POS shows "Kitchen ticket sent" even when the insert failed.
- **11f. The customer QR site's location is unknown** (question 3). It shares tables with this app.
- **11g. Small but real bugs found during untangle.**
  - The `requires_addon` guard can never fire.
  - The cart line and the draft total leave out extras (`NewOrderTab.jsx:646,987`).
  - Approving a request twice creates a duplicate order.
  - The menu list in the store changes depending on which page was opened first.
  - Opening the tab resets a draft delivery order.

## Item 5 options (image egress)

The images were already deleted from storage, and today's traffic is mostly `orders` API reads. Check the Usage page first to see which kind of egress was spiking: storage, database or realtime.

**If storage was the cause** (photos loaded on about 12 devices):
1. **Resize on upload:** about 800 px WebP, around 60–120 KB, done with a canvas in the browser. This alone usually cuts egress 10–30× compared with phone photos.
2. **Cache headers:** upload with `cacheControl: '31536000'` and a unique filename per upload. Devices then download each image once.
3. **Service worker:** let `sw.js` cache-first the Supabase storage images, with a size cap. This survives reloads on the shop tablets.
4. **Optional:** Supabase image transformations (`/render/image/...?width=`) for thumbnails. This is billed per transformation, so it's only worth it if the 3 options above aren't enough.

**If the database or realtime was the cause:**
- Select only the columns each screen needs instead of `*` with `order_items`.
- Page the order history.
- Make the 3 realtime `orders` channels one channel.
- Stop `WaitingTimeClock` refetching on every mount.

**Cleanup either way:** clear the 44 `image_url` values that point at deleted files, or re-upload the images through the new pipeline.

## Phases and where to start

| Phase | What | Items | Why this order |
|---|---|---|---|
| **0. Safety net** (start here) | Pull the schema into migrations; set up a Supabase branch for testing; export the data of the 4 features being removed; write the print_jobs contract test (the POS payload shape) | 11b | Every later database change needs a baseline and a way back. No production change. |
| **1. Security and accounts** | Roles to `app_metadata` and RLS rewrite, designed with staff accounts (Edge Function); RLS on the delivery tables; revoke anon function access; fix or remove the cron jobs; private payment slips | 11a, 11d, 2 (backend) | Real risk today. The design of item 2 decides how roles work, so it's done once. |
| **2. Remove features** | Bonus, procurement, inventory, daily cash: code, then the database, in that order | 8 | Less code means every later phase is cheaper and the untangle doesn't touch dead code. |
| **3. Order core** | Untangle fixes 2, 3, 4 and 6: atomic order functions, `orderMath`, constants, the menu module; combo fix | 11c, 11g, 4 | The order flow is the riskiest and most-changed code. Make it correct before redesigning its UI. |
| **4. Design system** | DaisyUI theme and shared components; drawer; login | 10, 3, 1 | Gives every page the same building blocks. |
| **5. Features** | Employee page with trips and the staff-account UI; dashboard; POS order tab | 7, 2 (UI), 6, 9 | These are built on phases 1–4. |
| **6. Tickets** (any time, separate repo) | Logo, then the three languages, tested with `fake-printer.js` | 13, 14 | Mostly print-bridge work; can run alongside phases 2–5. |
| **7. Polish** | Impeccable pass on each page; image pipeline if images come back | 12, 5 | Last, on the final page set. |

**Recommended start: Phase 0, then Phase 1.**

- **Phase 0** is all read-only or additive, so it carries no risk to the live shop.
- **Phase 1** closes the holes that exist today: anyone can edit their own role, anon can call the bonus function, and payment slips are public and never purged. Its design choices also settle how staff accounts (item 2) will work.
- **Quick wins inside Phase 1:** revoke anon EXECUTE and enable RLS on the two delivery tables with service-role-safe policies. Both are small, safe for the bridges, and need Damian's OK because they change the production database.

## Open questions for Damian (round 1: answered 2026-12-06, see below)

1. Bonus is still being used (the newest log entry is from today). Confirm you want it removed, and say whether to keep a CSV export of the 65 log rows.
2. Absence records: keep them as plain absence records without the bonus "points", or remove the points concept entirely?
3. Where is the customer QR ordering site (repo and host)? Security changes must not break its anon access.
4. Staff sign-in for item 2: email and password, phone, username or PIN? Should shared shop tablets keep one "POS" account?
5. Item 3: which drawer (mobile sidebar, cart, order details), and what looks wrong?
6. Item 5: what does the Supabase Usage page show for the egress spike (storage, database or realtime)? Do you want menu photos back?
7. The cron job `daily-order-maintenance` calls a function that no longer exists. What was it supposed to do? OK to remove it?
8. Item 13: where is the logo file? Is the printer 58 mm or 80 mm?
9. Item 14: all three languages on every item line, or a per-ticket choice? Only 21 of 86 items have Thai names; who fills in the rest?
10. Untangle step 1: should it also remove comments that just restate the code, and/or weak tests?
11. Item 6: which numbers matter most to you on the dashboard?
12. `monthly_sales.total_revenue` ignores discounts (416 discounted orders). Fix it from now on only, or also correct past rows?

## Update 2026-12-06: Damian's answers and new findings

### Decisions

**Removals and feature scope**
- **Bonus:** remove it, together with the absence penalty points. Absences stay as plain records.
- **QR ordering and delivery portal:** not used now, but planned for the future. Remove the admin side and its database access, and document it the same way (`removed-features/qr-ordering.md`). The portal repo stays as it is.

**Staff sign-in and the Sidebar**
- **Staff sign-in:** username plus a 6-digit PIN; device accounts for shared tablets (see item 2).
- **Item 3:** smooth, responsive open/close for the admin Sidebar.

**Images, cleanup and orders**
- **Egress:** the spike is in **realtime**. Menu photos are not needed now. Keep an optional image URL for a future Cloudflare R2 bucket.
- **Cron:** remove `daily-order-maintenance`. Replace it with a cleanup job for old `print_jobs` (for example, delete `done` jobs older than 7 days and keep `failed` ones for 30 days).
- **Order data:** Damian feels the way order data is stored "feels a little off". We'll brainstorm the data model when we reach Phase 3 (order core).

**Tickets, untangle and the dashboard**
- **Items 13 and 14:** deferred until all other fixes are done.
- **Untangle step 1:** remove **both** comments that only restate the code and weak tests.
- **Item 6 (dashboard):** discuss later, starting from F&B business knowledge.

**Revenue (item 12)**
- Fix it from now on only.
- What was wrong: each `monthly_sales` row records the item's full price × quantity. An order-level discount is only stored on `orders`, so it never reduces the sales rows.
- Completed orders since the start: discounts total 14,899 THB. The sales rows sum to 1,779,143 THB for completed orders, against 1,763,883 THB actually charged for food. The gap of about 15k is the discounts.

### New findings (read-only, 2026-12-06)

**Data**
- **Sales rows for orders that no longer exist:** 925 orders that were deleted from `orders` still have `monthly_sales` rows, worth 106,683 THB. Nothing links the two tables (`monthly_sales.order_id` has no foreign key), so dashboard revenue counts these deleted orders.
- **Possible duplicate sales rows:** 519 groups of `monthly_sales` rows repeat the same order, item, quantity, price and note. Some may be genuine separate cart lines, and some may be double completions. This needs checking in Phase 3.

**Security (adds to 11a)**
- **Anyone can read and change every order:** `orders` has public-role policies "All users can create/update/view orders". Anyone holding the publishable key can read and modify every order, including customer names, phones and addresses.
- **Anyone can change menu images:** `storage.objects` has "allow-all" policies that let the public role select, insert, update and **delete** files in the `menu_items` bucket.
- **The portal's Telegram bot token is public:** it is bundled into the portal's JavaScript (`VITE_TELEGRAM_BOT_TOKEN`). Rotate it.
- **Unused view:** `menu_items_with_extras` (SECURITY DEFINER) isn't used by the admin, the portal or the bridge. Drop it.

**Statuses:** see `status-audit.md`. Order status goes from 6 values to 4, and payment status gains `refunded`. 3 enums are unused, and `Discontinued` is a status hiding inside the menu category.

### Item 5: realtime egress

Every event is sent to every device that is subscribed, so the number of devices multiplies everything below.

**What is subscribed today, on each admin device:**

1. **`DeliveryNotificationListener` does nothing, but receives every new order on every device.** It is mounted globally in `main.jsx:55` and subscribes to `postgres_changes` INSERT on `orders`. Its handler is a no-op.
2. **`ActiveOrdersTab` receives every order change and then reloads all active orders.** It subscribes to `postgres_changes` `event:*` on `orders` with no filter, so every insert and update arrives with the whole row (about 900 bytes, including the `order_items` JSON). On each event, every device then re-fetches all active orders with `select *, customers(building_info)`.
3. **Admin request listener:** `orderRequestStore` subscribes to `event:*` on `order_requests` (the QR feature, removed).
4. **Inventory listener:** `inventoryStore` subscribes to `inventory_items` (removed).
5. **Unused broadcast trigger:** `orders_broadcast_trigger` copies every `orders` insert, update and delete into `realtime.messages` (topic `orders:changes`). **No client listens to that topic.**
6. **Sound alerts:** the broadcast channel `shop-sound-alerts` is small and used on purpose. Keep it.
7. **print-bridge:** one listener, filtered to `status=eq.pending`. It is efficient. Keep it.

**Roughly:** each order causes about 4–6 `orders` events (insert, payment, status changes, completion, trip link). Each event is sent to about 2 listeners per device across about 12 devices, and each one triggers a full re-fetch. That is around 100 realtime messages plus about 50 re-fetches per order.

**Fixes, in order of value:**
1. **Delete `DeliveryNotificationListener`.** This cuts about 1 of every 2 messages per device.
2. **Replace the unfiltered `postgres_changes` in `ActiveOrdersTab`** with one small broadcast per change (`id`, `pos_order_status`, `payment_status`, `updated_at`). Reuse the existing `orders_broadcast_trigger`, trimmed to send only those fields on a private channel. Clients then fetch **only the changed order**, not all active orders.
3. **Drop the broadcast trigger** if fix 2 uses `postgres_changes` with a filter instead. Either way, there must be exactly one mechanism.
4. **Disconnect realtime when the tab is hidden or the screen is off** (`visibilitychange`), and reconnect plus re-sync once on wake. Shop tablets stay open 24/7.
5. **Fetch only the columns each screen needs** instead of `*`, and page the order history.
6. **Fetch the waiting clock once per screen**, not once per mount (it's mounted 3 times in `PaymentModal`).
7. Remove the `order_requests` and `inventory_items` channels (they go with item 8).

**Measure before and after:** use Supabase Usage → Realtime messages and peak connections. Fixes 1, 4 and 7 are small. Fix 2 belongs in Phase 3.

### Future feature (logged, not scheduled): shareable delivery status link

- **The link:** for each delivery order, staff can share a link. Anyone who has it sees the status: cooking (`pending`), being delivered (`out_for_delivery`) or delivered.
- **Proof of delivery:** a staff or device account takes a photo from the link page. That marks the order Delivered.
- **Expiry and cleanup:** the link expires 4 hours after it is created. The photo is deleted from storage when the link expires; a scheduled Edge Function using the Storage API does this, not SQL.
- **Trips stay with the admin:** delivery trip records are still entered by an admin, as today.
- **Design sketch:**
  - Columns: `orders.public_token` (random, unguessable), `token_expires_at`, `delivered_at`, `delivery_photo_path`.
  - Reads: a read-only Edge Function, `GET /order-status?token=…`, returns only status, timestamps and a signed photo URL. No anon table access.
  - Storage: a private bucket `delivery-proofs`.
- **Depends on:** Phase 1 (account types, Edge Functions), Phase 3 (status set, including `out_for_delivery`) and the realtime work (status pushes).

### UX principle (applies to Phase 4 and every page in Phases 5 and 7)

Many screens use pop-up cards and dialogs, and some are nested 2–3 deep (for example ActiveOrdersTab → TableBillsModal → PaymentModal → confirm).

- **Redesign rules:**
  - no dialogs inside dialogs
  - replace modals with inline panels, side sheets on desktop and full-screen sheets on mobile
  - use routes for detail views
  - keep confirmations for destructive actions only
- **Layout:** design mobile-first and responsive to any device size.
- **Design system:** the design system (item 10) should provide a Sheet/Panel and a page layout, and limit modals to confirm and alert.

### Revised phase notes

- **Phase 1** now also covers:
  - the `orders` public policies
  - the storage allow-all policies
  - the QR anon policies
  - device and staff account types with username + PIN
  - the `print_jobs` cleanup job, replacing `daily-order-maintenance`
- **Phase 2** removes 5 features (QR ordering added).
- **Phase 3** adds:
  - the status slimming (`status-audit.md`)
  - the order-data model brainstorm
  - the orphan and duplicate `monthly_sales` check
  - realtime fix 2
- **Quick realtime wins** (fixes 1 and 4) can ship early, together with Phase 2 code removal. They are frontend-only.
- **Phase 6** (tickets) moves to the very end.

## Open questions (round 2)

1. Additional income (`additional_income`, 0 rows, enum `income_category`): keep it or remove it?
2. Device accounts: one shared account per tablet, or one for all tablets? Should sign-in for these also be username + PIN?
3. The 15 menu items in category `Discontinued`: archive them as they are, or reassign their real categories first?
4. `menu_items.requires_stock_check` (QR stock check): drop the column now, or keep it for the future portal?

### Round-2 answers (2026-12-06)

1. **Additional income** (`additional_income` and enum `income_category`): **remove it.** It becomes the 6th removed feature (`removed-features/additional-income.md`).
2. **Device accounts:**
   - **Admins** can create, read, update and delete them.
   - Each one needs only a **username and PIN**: no employee record and no other personal details.
   - They are groundwork for kiosks and other future devices.
   - Model: an auth user with `app_metadata = { account_type: "device", allowed_modules: ["pos", "menu"] }` and no `employee_id`, managed through the same staff-account Edge Function.
3. **"Discontinued":** I recommend **archiving instead of deleting** (soft delete). See below.
4. **`menu_items.requires_stock_check`:** **keep it** for future automated order acceptance and in-house delivery apps. Hide it from the admin form until those exist, or keep it as an advanced option.

#### Archiving menu items (replaces the `Discontinued` category)

**Why deleting fails today.** `monthly_sales.menu_item_id` has a foreign key to `menu_items` with no ON DELETE rule, so Postgres refuses to delete any item that has ever been sold. `orders.order_items` is a JSON snapshot with no foreign key, so it doesn't block deletion. `menu_item_extras` cascades, and `recipes` will be removed.

**Recommended:** add an `archived_at timestamptz` column, NULL while the item is live.
- "Delete" in the admin UI sets `archived_at = now()`. It also sets `is_active = false`.
- Archived items are hidden from the POS, the menu manager, combos and the extras pickers. The menu manager gets a "Show archived" filter with a Restore button.
- The item keeps its real category, so past sales reports still group correctly.
- Nothing is lost, and an archive can be undone.
- **Watch the midnight cron.** The job `activate-menu-items-daily` turns every item back on at midnight. It must skip archived items: `where archived_at is null`.
- **Hard delete stays possible** for items that were never sold, for example ones created by mistake.
- **Use the same soft-delete pattern for other records that history refers to:** employees (orders, trips and absences point to them; this also disables the linked auth account), combos and extras. Archive them; never hard-delete them once they are referenced.
- **Access for device accounts:** the POS and Menu management pages only. This is enforced by the route table (untangle fix 1) and by RLS (`app_metadata.account_type = 'device'`).

**Migration:**
1. Set `archived_at = now()` for the 15 `Discontinued` items.
2. Give each of them its real category. I can suggest one from its name and its `monthly_sales.menu_item_category` history, for Damian to confirm.
3. Remove `Discontinued` from the enum.

**Alternative (not recommended as the default):** change the `monthly_sales.menu_item_id` foreign key to `ON DELETE SET NULL`. `monthly_sales` already stores the name, price and category as a snapshot, so real deletes would work. The cost is losing the link between an item and its sales history, and deletes can't be undone.

The open questions are all answered. Next: Damian's OK to start Phase 0.

## Order attribution: who created each order (Damian, 2026-12-06)

Damian: until now nobody can tell which staff member placed an order. Staff accounts (item 2) must add an attribute on orders that records the account the order came from.

- **Today:** `orders.served_by uuid` (FK to `auth.users`) already exists, but 0 of 13,828 rows set it and no code reads or writes it.
- **Plan:**
  - Phase 1 (accounts): every staff and device account is a real auth user, so `auth.uid()` identifies it.
  - Phase 3 (order core): `create_order()` sets `created_by` (reuse `served_by`, renamed) from `auth.uid()` on the server. The client never sends it. Add a `created_by_name` snapshot so history still reads well after an account is archived.
  - Optional: `settled_by` / `cancelled_by` set the same way in `complete_order()` / `cancel_order()`.
- **Open question for later:** on a shared tablet the order is attributed to the device account. Should staff identify themselves on the tablet (for example a quick PIN tap) so the order carries their own name?
- **print-bridge:** not affected; nothing is added to `print_jobs`.

## Testing rule: local stack only (Damian, 2026-12-06)
No paid Supabase branches, ever. Every migration is replayed on the local stack (`supabase start`, `supabase db reset`) before it goes to production, and production still needs Damian's OK per change. Step 2 (Phase 1) outline: `step2-security-accounts-outline.md`.

## Step 2 decisions (2026-12-06)
- **Sign-in:** approach B, the `staff-login` Edge Function, with a lockout of 5 wrong PINs → 15 minutes.
- **Unlocking:** an admin only.
- **Public sign-up:** off.
- **Deploy window:** after 22:00 Mon–Sat, or any time Sunday (Asia/Bangkok).
