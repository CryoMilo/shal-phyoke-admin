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
| 2 | Staff accounts tied to employees | **Server-side:** an Edge Function using the service role to create, disable and delete auth users, a new `employees.auth_user_id` column, and roles stored in `app_metadata`. Also `EmployeeTab`, `employeeStore`, the RLS helpers and `AuthContext`. | no | 11a (roles to app_metadata). **Design these two together.** | L | high (auth) |
| 3 | Drawer animation | Which drawer? (question 5) | no | 10 | S | low |
| 4 | Combo manager | `ComboManager.jsx`, `menuStore`, `NewOrderTab`, `menu_items.combo_*`. **Keep and fix; don't remove** (combos are in active use). Store only member IDs, check member availability, stop wiping fields on save, allow price 0. | small: the combo summary prints as an item note | untangle fixes 6 and 7 | M | medium |
| 5 | Image egress | `ImageUpload`, `getSafeImageUrl`, `sw.js`, buckets. See "Item 5 options" below. | no | Usage-page numbers (question 6) | M | low |
| 6 | Dashboard remaster | `Dashboard.jsx`, `processData.js`, `components/dashboard/*`, `monthly_sales` | no | 8 (removes daily cash); 11c (sales numbers correct); 10 | L | medium |
| 7 | One employee page with delivery trips | `EmployeeManagement`, `EmployeeTab`, `AbsenceTab`, `DeliveryTripTracker`, `StaffTripSummary`, `deliveryTripStore` | no | 2, 8 (bonus gone), 11a (RLS on `delivery_trips`) | L | medium |
| 8 | Remove bonus, procurement, inventory and daily cash | See `removed-features/`. About 20 files, 13 tables, 5 functions, 1 trigger, the route entries, and 2–3 npm packages. | no | Export the data; 11b (schema in migrations); Damian answers questions 1 and 2 | M | medium (bonus is in use) |
| 9 | Professional POS order tab | `NewOrderTab` (1,027 lines), `Orders.jsx`, `orderStore`, `PaymentModal`, `AddonSelectionModal` | **YES**: order creation feeds `sendToKitchenPrinter` | 11c (atomic order functions), untangle fixes 3 and 6, 10 | L | high |
| 10 | Design system on DaisyUI | Tailwind/DaisyUI theme, shared components (buttons, modals, drawers, inputs, money and date display) | no | nothing; the base for 1, 3, 6, 9 and 12 | M | low |
| 11 | Critical checks | See "Item 11" below | partly | — | L | high |
| 12 | UI pass on every page with Impeccable | Every page, one at a time | only on the order pages | 10, and 8 (don't polish pages that will be deleted) | L (many S) | low |
| 13 | Shop logo instead of "SHAL PHYOKE" on tickets | **print-bridge only**: print a logo bitmap where `printer.println("SHAL PHYOKE")` is (`index.js:321`). The POS sends nothing new. | **YES** (bridge) | The logo file (question 8) | S | medium: test with `fake-printer.js` / `test-render.js` |
| 14 | Thai, Myanmar and English on tickets | **POS:** add `name_english` and `name_thai` inside each `print_jobs.items[]` entry. These are new keys inside the JSON, with no column change, and existing keys are never renamed. **Bridge:** register a Thai font (Noto Sans Thai; Pyidaungsu has no Thai glyphs) and print the extra lines. **Data:** 65 items still need Thai names. | **YES** | Deploy the bridge first; it ignores unknown keys, so either order is safe as long as no key is renamed | M | medium |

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

## Open questions for Damian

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
