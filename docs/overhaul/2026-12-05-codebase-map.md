# Shal Phyoke POS: codebase map and overhaul plan (2026-12-05)

Read-only survey of `shal-phyoke-admin` (last commit 2025-10-26) and a read-only look at the live Supabase project (ref wazdjgkqktpujssfnsht, ap-southeast-1, Postgres 17). Nothing was changed. Shared doc: https://claude.ai/artifact/SP7v4sUjZAR788Cxumr9Zh

## TL;DR
- App works and is reasonably organised, but every role check (UI and RLS) trusts `user_metadata.role`, which any signed-in user can edit.
- Anon key can read/write customers, read/update print_jobs and order_requests; RLS off on delivery_trips and delivery_pager_jobs.
- Repo is not the DB source of truth: 3 migration files vs ~30 live tables.
- Money flows (complete order, write monthly_sales, approve request) are multi-step client writes; `settle_pos_order` RPC exists but is unused.
- Order: security, schema capture, atomic settlement, print-bridge hardening, then UI refactor.

## 1. Structure and stack
- React 19 + Vite 7, TanStack Router (`src/router.jsx`), Zustand stores, Tailwind 4 + daisyUI, react-hook-form + zod, Recharts, jsPDF/html2canvas. `@google/genai` unused.
- Netlify hosting; GitHub Actions CI (lint, vitest, build); Husky.
- ~25.6k lines. Largest: ActiveOrdersTab.jsx 1401, NewOrderTab.jsx 1027, MonthlyOverheads.jsx 805, Customers.jsx 725.
- `pages/` 17 screens; `components/` by domain; `stores/` 14 (7 tested); `services/` supabase, printer, sound alerts.

## 2. Features
- POS orders (dine-in/takeaway/delivery), active orders board (realtime), payment (cash/QR), history, notes, extras, waiting clock, sound alerts.
- Online/QR order requests: stock check, payment slip, approve, convert to order, print. Customer-facing QR site is NOT in this repo.
- Delivery trips per staff, transfers, pager tickets.
- Menu, combos, extras, quick notes.
- Admin: dashboard, daily cash, expenses, overheads, additional income, procurement, inventory, customers CRM, employees, absences, bonus, staff access.

## 3. Supabase
- Single client with publishable key; silent placeholder fallback if env missing. No Edge Functions. ~150 direct `.from()` calls.
- Auth: email/password, 2 users. Role from `user_metadata.role`; `ProtectedRoute` is UI-only.
- RLS: `is_admin()`/`is_staff()` read user_metadata; many tables also have `TO authenticated USING (true)` that cancels role checks.
- Realtime: orders, order_requests, inventory, waiting time; broadcast trigger `orders_broadcast_changes`.
- Storage: menu_items, user_profiles, payment-slips buckets, all public.

## 4. Order flow
1. NewOrderTab inserts `orders` (number via trigger) -> triggers sync customer + metrics.
2. `sendToKitchenPrinter()` (`services/printerService.js`) inserts denormalised `print_jobs` row (status pending).
3. `orderRequestStore.approveOrder`: insert order, update request, upsert customer, print (4 separate calls).
4. ActiveOrdersTab: update payment, insert monthly_sales per item, set completed (non-atomic).

## 5. print-bridge
- Node script with service-role key; Realtime INSERT on print_jobs status=pending + drain on subscribe.
- pending -> printing -> done/failed; Burmese text rendered to canvas, ESC/POS raster over USB (hard-coded usb://0x1fc9/0x2016).
- Live: 1040 done, 30 failed. No retry, no stuck-job recovery, non-atomic claim (double print possible).
- Any change to print_jobs columns or printerService.js payload must ship with a bridge update.

## 6. Security risks
1. user_metadata role -> privilege escalation.
2. customers: anon FOR ALL USING true (~970 records).
3. print_jobs: SELECT/UPDATE public USING true.
4. order_requests: anon SELECT/UPDATE all rows.
5. RLS disabled: delivery_trips, delivery_pager_jobs.
6. Public payment-slips bucket.
7. 8 SECURITY DEFINER functions callable by anon; 18 functions with mutable search_path.
8. SECURITY DEFINER view menu_items_with_extras.
9. Leaked-password protection and MFA off.
10. Service-role key on shop laptop.

## 7. Tech debt
- Schema drift; god components; non-atomic money writes; duplicated RLS policies; scattered timezone utils; committed dist/; JS only; no error monitoring.

## 8. Recommended order
1. Safety net: pull live schema to migrations, regenerate types from prod, branch/local stack, stop committing dist/.
2. Security fixes (test with POS, QR site, print-bridge together).
3. Atomic RPCs for create/settle order and approve request.
4. Harden print-bridge.
5. Frontend refactor (data layer, split big tabs, gradual TS).
6. Monitoring, auth hardening, cleanup.

## After Phase 3 (built 2026-12-06, on `develop` / `feat/phase3-order-core`, not yet in production)
- **Orders are written only by database functions** (security definer, `can_use('pos')`): `create_order(p)`, `update_order_lines`, `pay_order`, `complete_order`, `set_out_for_delivery`, `cancel_order`, `reprint_kitchen_ticket`. Each is one transaction: the order, its lines, the money and the kitchen ticket. `client_request_id` makes a retry return the same order.
- **`order_lines`** replaces the JSON in `orders.order_items`: kinds `item`, `extra` (child of an item) and `combo_member`, with prices, `line_total` and `discount_share`. Old orders were backfilled; old extras are lines of the archived "Unrecorded extra (before 2026-12)" item.
- **Menu:** `archived_at` instead of the `Discontinued` category; combos as `combo_steps` + `combo_step_options` (phase 4, replaced `combo_members`); extras from `menu_item_extras`. Categories: Salad, Rice, Noodles, Drink, Extra, Snack.
- **Statuses:** `order_status` = pending, out_for_delivery, completed, cancelled; a refund is cancelled + `payment_status` refunded.
- **Sales:** `sales_lines` view and `sales_by_item(from, to)` (completed orders) replace `monthly_sales`, which is dropped.
- **Trips:** functions `create_staff_trip`, `mark_bolt`, `unmark_bolt`, `delete_trip`, `transfer_trip`, `reset_all_trips`.
- **Realtime:** private broadcast topic `shop:orders` (POS accounts only); `orders` left the `supabase_realtime` publication. Frontend: `src/hooks/useShopOrdersChannel.js`.
- **Printing:** `create_order` writes the `print_jobs` row in the same shape as before (print-bridge unchanged); `src/services/printerService.js` is gone.
- **Frontend:** `src/utils/orderMath.js` (preview money, the server decides), `src/utils/orderLines.js`, a "new version" banner (`useVersionCheck`, `dist/version.json`).

## After the data layer (Phase 4 project 1, built 2026-12-07 on `feat/phase4-data-layer`, not yet in `develop`)

**Rule:** only `src/api/` imports the Supabase client. ESLint (`no-restricted-imports` in `eslint.config.js`) fails any other file that does. Screens read and write through the hooks in `src/queries/`.

**`src/api/`**: plain async functions that return data or throw an `ApiError` (`client.js`: `run()` unwraps `{data, error}`; a thrown network error becomes "Network problem, try again"). No toasts, no React.

| Module | What it covers |
|---|---|
| `auth` | session, sign-in (email and PIN), sign-out, `getUserId` |
| `realtime` | `subscribeShop(topic, fn)` (one private channel per topic, leaves while hidden, `RESYNC` on return), sound-alert channel |
| `menu`, `storage` | menu items, extras, combo steps (`saveComboSteps` → `save_combo_steps` RPC), archive; image upload and removal |
| `quickNotes`, `settings` | quick notes; the `sidebar_permissions` row (permissions, auto-print, opening days) |
| `orders` | `create_order`, `update_order_lines`, `pay_order`, `complete_order`, `set_out_for_delivery`, `cancel_order`, `reprint_kitchen_ticket`; active orders, one Bangkok day of history (≤1000), kitchen load |
| `customers`, `delivery` | autocomplete RPC, paged list (50, offset, id tiebreak), overview, a customer's orders, building info; delivery pager jobs |
| `trips`, `employees`, `accounts` | trip functions; employees and absences; `shop_accounts` and the `staff-accounts` Edge Function |
| `expenses`, `dashboard` | daily expenses, top categories, monthly overheads (and copy-recurring); the dashboard's four reads in parallel |

**Query keys** (`src/queries/`): `['menu']` and `['quickNotes']` (persisted, refreshed by `shop:menu`), `['settings','staffAccess']` (persisted, 5 min), `['orders','active']`, `['orders','history',day]` and `['kitchenLoad']` (refreshed by `shop:orders`), `['customers',…]` (infinite list), `['trips','today']`, `['trips','month',yyyy-MM]`, `['employees']`, `['absences',yyyy-MM]`, `['accounts']`, `['expenses',day]`, `['expenses','topCategories']`, `['overheads',yyyy-MM]` (all 5 min), `['dashboard',day]` (1 min). `queries/client.js` holds the one `QueryClient` (60 s fresh, read retry 2, write retry 0, one error toast per failed write unless `meta.silentError`) and the localStorage persister (`sp-query-cache`, build-id buster, 7 days, cleared on sign-out). `queries/realtime.js` merges broadcast bursts into one refetch per key per second.

**Store audit** (what happened to each zustand store):

| Store | Fate | Where its pieces went |
|---|---|---|
| orderStore | kept, shrunk | Cart, drafts, order type, customer and table being typed, fee, discount, payment choice, notes, editing ids, `clientRequestId`, persistence and migration. `submitOrder` stays (it owns the idempotency key) and calls `api/orders`. Pay, complete, cancel and reprint are mutation hooks in `queries/orders`. |
| menuStore | removed | Its filter state had no readers. The menu is `useMenu()`; derived lists are `utils/menuSelectors.js`. |
| quickNoteStore | removed | `queries/quickNotes.js` |
| staffAccessStore | removed | `queries/settings.js` (persisted) |
| customerStore | removed | `queries/customers.js`; search, sort and filter are Customers page state |
| deliveryTripStore | removed | `queries/trips.js` |
| employeeStore | removed | `queries/employees.js`; `activeTab` is EmployeeManagement page state |
| employeeAbsenceStore | removed | `queries/employees.js` |
| accountStore | removed | `queries/accounts.js` |
| waitingTimeStore | removed | `useKitchenLoad()` in `queries/orders.js` |

**Database:** one migration, `20261207100000_phase4_menu_broadcast.sql` (statement-level triggers on `menu_items`, `menu_item_extras`, `combo_members`, `quick_notes` broadcast `shop:menu`; receive policy `can_use('pos') or can_use('menu')`). Not in production.

## UI kit (Phase 4 project 2, 2026-12-07)

- **Theme:** one DaisyUI theme, `shal`, in `src/index.css` (`data-theme="shal"` in `index.html`). daisyUI bumblebee colours (2026-12-11): white and light greys, yellow for actions and selections, orange secondary, soft red for errors (soft red text is fine). Badges, the danger button and toast dots use theme tokens, no hex. Radii 6/8/12 px, `--depth`/`--noise` 0. Utilities: `shadow-card`, `shadow-raised`, `shadow-overlay`, `press` (tap feedback), `text-muted`, `animate-fade-in`; all motion off under `prefers-reduced-motion`. The `dim` theme is gone; the night **menu** switch (`isNightMode` in `orderStore`, per phone) is `NightMenuSwitch` on Menu items (`src/components/menu/NightMenuSwitch.jsx`).
- **Components** (`src/components/ui/`): `Button`, `Segmented`, `ChoiceTile`, `ListRow`, `Badge`, `Money` (`formatBaht` in `src/utils/money.js`), `Field`/`MoneyInput` (react-hook-form `register()` works; box style in `fieldStyles.js`), `Sheet` (vaul bottom drawer below 768 px, centred panel above; `WIDE` and `useMediaQuery` in `src/hooks/useMediaQuery.js`), `Skeleton`/`SkeletonRows`, `ErrorState`, `DatePicker` (`variant` stepper | field, `mode` date | month, Bangkok days).
- **App shell** (`src/components/shell/`): `nav.js` (the page groups, `visibleNav(allowedPaths)` hides group titles at 5 pages or fewer, `pageTitle(pathname)`), `SidebarNav` (header, scrolling pages, fixed Staff access / Change PIN / Sign out), `AppShell` (from 1024 px, `DESKTOP` in `useMediaQuery.js`, the sidebar stays open on the left; below that a top bar and a vaul drawer from the right). Who sees what is still `allowedPathsFor`. The old `Sidebar.jsx` is gone.
- **Login** (`src/pages/Login.jsx` + `src/components/login/`): one plain card (`LoginForm`) on every screen size, username + PIN for staff and devices, `EmailFields` for the admin; the same `signInWithPin` / `signIn` calls. The keypad login was tried and dropped (2026-12-08).
- **Rules:** one sheet at a time (multi-step flows switch the sheet's content); failed loads show `ErrorState`, not a toast; toasts are short, dark, top-centre on phones (`src/components/common/ToastContainer.jsx`, `showToast` in `src/utils/toastUtils.jsx`).
- **Preview:** `/ui-preview` (admin-only, not in the sidebar) shows every component and a sample payment sheet.
- Not yet applied: the 29 pop-up files, tables and pages keep their old markup until projects 3–4.

## POS New Order screen (Phase 4 project 4, page 1, 2026-12-08, on `feat/phase4-pos-order-screen`)

- `src/components/orders/NewOrderTab.jsx` is now only the composer. From 1024 px: `MenuPanel` (3/5) beside a sticky card with `OrderPanel` and `OrderActions`; note and payment open in a `Sheet`. Below that: the menu, a yellow cart bar ("{count} View order · ฿total") and one order `Sheet` whose view is cart, note or payment ("‹ Back to order"). `AddonSheet` and `DraftsSheet` open over the menu in both. Same props (`processOrder`, `isProcessing`); `processOrder` in `src/pages/Orders.jsx` is unchanged. Staff never see Delivery; a stored delivery falls back to dine in.
- Parts in `src/components/orders/new/`: `newOrderLogic.js` (order types per role, categories, cart count, change due), `MenuPanel`, `MenuCard`, `OrderPanel`, `CartLine`, `AmountRow` (discount, delivery fee), `TablePicker` (1–20 in place), `DeliverTo` (customer search; Name, Phone, Building, Address), `OrderActions`, `NoteForm` (same note format as the old modal), `PaymentForm` (cash received and change, or the QR), `AddonSheet`, `DraftsSheet`.
- Gone: `ItemNoteModal`, `AddonSelectionModal`, `TableSelectionModal`, `MenuItemCard`. `common/PaymentModal.jsx` stays for Active orders.
- `Orders.jsx`: the New / Active / History tabs are a `Segmented`; Sound alerts kept.
- Old layouts: `docs/overhaul/legacy-ui.md`, tags `legacy-shell-2026-12-08` and `legacy-ui-2026-12-08`.

## Menu page (Phase 4 project 4, page 4, 2026-12-11, on `feat/phase4-menu-page`)

- `/regular-menu` is a layout route (`src/router.jsx`). Its index is the list (`src/pages/RegularMenu.jsx`): `SearchFilterBar` ("Name, price or tag", a + that asks Dish or Combo), `NightMenuSwitch`, then sections per category (menu order, other categories A–Z, Combos last) of `MenuRow` (photo, names, price, a sold-out switch; archived rows have no switch). Search, filters and grouping are pure in `src/components/menu/menuFilters.js`.
- `/regular-menu/$itemId` (`"new"` for a new dish) is `MenuItemEditor`: one react-hook-form draft in a `FormProvider` plus `useMenuItemEditor()` (`item, itemId, isNew, archived, title, save, saving, leave`). Children: `DishPage` (index), `QuickNotesPage` (`quick-notes`, with search), `DetailsPage` (`details`). Extras / toppings is `ExtrasSheet`, a kit sheet opened from the dish page (list with reorder, Add and Edit in place; saves at once; saved dishes only). One Save writes `toPayload` (`menuDraft.js`), which never sends taste profile, sensitive ingredients or stock check. Leaving the dish with unsaved edits asks "Discard changes?" (`useBlocker` + `shouldBlock`). A removed or replaced photo is deleted from storage only after Save.
- Phones: the top bar shows "‹ Menu  Mohinga" through `useShellHeader` (`src/components/shell/useShellHeader.js`, `ShellHeader.jsx`). Computers: `MenuTrail` ("Menu / Mohinga / Quick notes") with Cancel/Save or Done.
- Combos open their own page, `src/components/menu/combo/ComboPage.jsx` (phase 4 combos; `ComboModal` is gone). `/combo-manager` redirects to `/regular-menu`; it left the sidebar, `MODULE_PATHS.menu`, `DEFAULT_PERMISSIONS` and Staff access. Device accounts open nested paths through `canOpenPath` (exact or prefix plus "/").
- Gone: `pages/ComboManager.jsx`, `MenuFormModal`, `common/MenuForm.jsx`, `RegularMenuCard`, `orders/MenuItemExtrasManager.jsx`.

## Phase 4: Combos (branch feat/phase4-combos)
- **DB** `20261212100000_combo_steps.sql`: `combo_steps` (label, min_pick, max_pick, position) and `combo_step_options` (extra_price, quantity, is_default), backfilled from `combo_members` (dropped). `order_lines.combo_step_id` (on delete set null). `write_order_lines` takes `choices:[{step_id, menu_item_id, note}]` per combo line (defaults when absent); `kitchen_ticket_items` adds `children` and `own_note`, and its price includes pick charges. `save_combo_steps(p_combo_id, p_steps)` keeps step ids. Tests: `supabase/tests/database/combo_steps.test.sql`.
- **Logic** `src/utils/comboLogic.js`: `defaultPicks`, `comboAvailability`, `picksValid`, `comboUnitPrice`, `dishesTotal`, `stepSummary`, `stepsError`.
- **Menu**: `ItemPage` picks `DishPage` or `combo/ComboPage` (+ `StepEditor`); new combo is `/regular-menu/new?kind=combo`; `ItemActions` (Archive/Restore/Delete) is shared. Steps ride in the editor's form as `steps`.
- **POS**: `orders/new/ComboSheet.jsx`; cart lines carry `choices` and `choicesStale`; `CartLine` lists picks; `OrderActions` blocks a stale line. `itemLines` returns `members`; `orders/ComboMembers.jsx` renders them. Colour utilities `text-extra` and `text-note` in `src/index.css`.

## Phase 4: Customers + note suggestions (branch feat/phase4-customers)
- DB `20261212110000_customers_notes.sql`: `customers.last_delivery_fee` (kept by `recalculate_customer_metrics`), `search_customers` (invoker, matches building), `suggestion_hidden(kind, text)`, `note_suggestions(p_customer_id)`.
- `src/api/suggestions.js` + `src/queries/suggestions.js` (RPC cached 1 h per customer id). `src/utils/noteSuggest.js` (typedPiece, replacePiece, pickSuggestions).
- `src/components/notes/`: `SuggestionBar` (3 buttons), `useSuggestedNotes` (customer first, then shop), `SuggestedNotes` (Quick notes page section, Hide / Show again).
- Customers page: `src/components/customers/` (customerFilters, CustomerRow, CustomerSheet). `orderStore.startDelivery` / `takeStartedDelivery` hand a customer to New Order.

## Phase 4: Daily expenses (branch feat/phase4-expenses)
- DB `20261212120000_expenses.sql`: `description` is the name (category optional), `paid_by` cash_drawer | admin_transfer, `recorded_by_name` set by trigger `daily_expenses_set_recorder`, staff RLS through `expense_day_open(date)` (today and yesterday, Bangkok), `expense_suggestions()` (definer, staff and up).
- `src/utils/expenseLogic.js`: ranges, `groupByDay`, `monthGrid`, `dayPills`, `dayTitle`, `expenseBreakdown` (Dashboard, top 5 + Other).
- `src/components/expenses/`: ExpenseSheet (detail → edit, SuggestionStrip), ExpenseRows, ExpenseCalendar, ExpenseSuggestions. Page `src/pages/DailyExpenses.jsx` (AdminView / StaffView).
