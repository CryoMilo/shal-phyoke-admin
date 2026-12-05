# Untangle pass, 2026-12-06: problem list and redesign (steps 2–3)

This pass followed `.claude/skills/untangle-codebase`, but only through **step 3 (list every problem, then redesign)**. Step 4, actually changing the code, has **not** started: this phase was analysis only, and the order of work is in `../PLAN.md`.

The skill's step 1 question is still open for Damian (see "Waiting on Damian" below).

## Files

- `import-graph.md`: what imports what in `src/` (scripted). Only `utils/soundUtils.js` has no importer.
- `area-orders.md`: orders, POS, delivery and print. Read this one first.
- `area-admin.md`: dashboard, finance pages, employees, auth, routing and the features being removed.
- `area-menu-common.md`: menu, combos, images, shared components and tests.
- `untangle-vs-ponytail.md`: the verdict on keeping both tools.

Evidence comes from git co-change history (files often changed in the same commit):

| Files changed together | Commits |
|---|---|
| Sidebar + router | 19 |
| NewOrderTab + Orders page | 20 |
| ActiveOrdersTab + OrderHistoryTab | 12 |
| MenuForm + menuSchema | 11 |

The busiest file is `NewOrderTab.jsx` (47 commits).

## Redesign: one fix behind several problems

Each fix is listed above the problems it solves. File and line references are in the area files.

### 1. One table of routes and access; one place that decides access

Create a `src/routes.js` list (path, label, icon, component, who can see it). The router, Sidebar, Staff Access settings and the default permissions all derive from it. `ProtectedRoute` enforces both the role and the staff allow-list, and reads the role from `app_metadata`.

Problems it solves:
- The navigation list is kept in 4 files.
- Staff can reach hidden pages by typing the URL.
- `ProtectedRoute` only knows "admin".
- The redirect rule is written 3 times.
- The `profile` shim.
- The roles come from editable `user_metadata`. This is a security problem and must be fixed together with the database side.

### 2. Order lifecycle as database functions

Create one Postgres function each for `create_order`, `pay_order`, `complete_order` (writes `monthly_sales` and the status in one transaction, safe to repeat), `cancel_order` and `approve_request`. The store calls these functions; components never call `.from('orders')` directly.

Problems it solves:
- The completion code is copied twice, and the copies have drifted.
- Half-finished writes: the order is still active but its sales are already written.
- Duplicate orders when "approve" is double-clicked.
- Orphan delivery trips.
- Unchecked errors and false success toasts.
- An in-memory Set used as a guard.
- Order creation lives inside a page.
- `total_revenue` ignores discounts.

### 3. One order-math module (`orderMath.js`)

It holds `lineTotal`, `itemNote`, `tableLabel`, `paymentStatusFor` and `needsTrip`, and the print payload uses it too.

Problems it solves:
- About 10 copies of the line-price formula, two of them already wrong in NewOrderTab.
- Two different orders for looking up a note.
- The printed table label and the on-screen label are worked out separately.
- The payment-status rule is written twice.
- The "needs a delivery trip" check is copied 7 times.

**Print-bridge risk:** the `print_jobs` columns must stay exactly the same. Only how their values are computed moves.

### 4. One constants module

It holds the categories, the order and request status lists, `DEFAULT_TRIP_FEE` and `DEFAULT_OPENING_DAYS`.

Problems it solves:
- The category list exists in 5 copies that disagree, plus a badge switch for categories that no longer exist.
- The trip fee of 20 is hard-coded in about 17 places.
- The opening days are written 8 times.
- The status arrays are scattered.

### 5. Bangkok-time and money helpers in `utils`

Add `bangkokDayOfWeek`, `bangkokHour`, `isBangkokToday`, `bangkokMonthRange` and `formatBaht`.

Problems it solves:
- About 7 places mix local time with Bangkok time.
- About 25 copies of the inline `฿…toFixed(2)` formatting.

### 6. One menu module

One `fetchMenu()` that always includes extras, plus selectors. Availability (inactive extras, combo members) is computed in one place.

Problems it solves:
- Two fetches overwrite the same saved list, so what you see depends on which page you opened first.
- The `requires_addon` guard can never fire (a bug).
- Combos can be sold while one of their items is unavailable.
- Extras don't refresh after they are edited.
- Toasts appear twice.
- Dead filter code.

### 7. Combos store only member IDs

Names and the combo summary are worked out when the combo is shown or printed.

Problems it solves:
- Stale member names.
- Saving a combo wipes 4 fields.
- Editing a combo fails validation in Regular Menu.

### 8. One image service

It resizes images and converts them to WebP on upload, sets long cache headers, and provides one helper for building image URLs. The old file is deleted only after a successful save.

Problems it solves:
- Image egress (fix item 5).
- Image URLs left pointing at deleted files.
- The supabase storage call inside a UI component.
- Three places that bypass the image block.

### 9. Separate the settings that change for different reasons

Shop settings (opening days, auto-print) move into their own store. Night mode moves out of the cart store. The finance pages get a service or store.

Problems it solves:
- One `app_settings` row mixes permissions with shop configuration.
- `App.jsx` and `Sidebar.jsx` import the POS store just to read night mode.
- Five pages call supabase directly.

### 10. Delete surplus and the removed features in one cut (fix item 8)

What goes:
- `soundUtils.js` and `DeliveryNotificationListener.jsx`
- `loadOrder` / `editingOrderId`
- `undoTrip`
- the dead menu filters
- `database.types.ts`, or regenerate it from production
- three unused npm packages: `@google/genai`, `html2canvas` and the router devtools
- `ImageUploadField.jsx`
- all the code for bonus, procurement, inventory and daily cash, plus its route entries and the dashboard's daily-cash fetch

## What this means for token use

Today, a typical change has to read 4–6 files: ActiveOrdersTab is 1,401 lines and NewOrderTab 1,027. After fixes 1–4 and 10, the same kinds of change get much smaller:

- **A new page** touches 1 entry in `routes.js` instead of 4 files.
- **A price rule** changes in 1 function instead of about 10.
- **A status** changes in 1 constant.

Deleting the 4 features removes roughly 4–5k lines: the procurement store alone is 610 lines, and its pages and components add many more.

Splitting ActiveOrdersTab and NewOrderTab along fixes 2 and 3 is the biggest single saving in reading cost.

## Waiting on Damian

**Skill step 1 asks which extras to include:**

| Extra | What it does |
|---|---|
| **Comments** | Remove comments that only restate the code. |
| **Tests** | Remove tests that wouldn't catch a real bug, and fix the ones that fail without one. |

Pick either, both or neither. The test findings are in `area-menu-common.md`, under "Tests".

**Step 4 (the refactor itself):** do it only after fix item 8, area by area. The order is in `../PLAN.md`.
