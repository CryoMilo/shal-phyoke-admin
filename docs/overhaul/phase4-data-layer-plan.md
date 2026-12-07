# Phase 4 data layer: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Supabase call moves into `src/api/`. Server data moves to TanStack Query hooks in `src/queries/`. zustand keeps only phone state. Menu changes go live through a `shop:menu` broadcast. Nothing changes visibly.

**Architecture:**
- `src/api/<area>.js`: plain async functions over one shared `run()` helper, which unwraps `{data, error}` into a value or throws an `ApiError`.
- `src/queries/<area>.js`: hooks and query keys built on those functions.
- One `QueryClient`, with a persister for the menu, quick notes and settings.
- One realtime hook, mounted once, that turns `shop:orders` and `shop:menu` messages into merged invalidations.
- An ESLint rule makes `src/api/` the only importer of the Supabase client.

**Tech Stack:** React 19, Vite, zustand 5, Supabase JS 2, `@tanstack/react-query` 5, `@tanstack/react-query-persist-client` + `@tanstack/query-sync-storage-persister`; vitest (node; jsdom per file for hooks), pgTAP on the local stack.

**Spec:** `docs/overhaul/phase4-data-layer-design.md` (approved 2026-12-07).

## Global Constraints

- **No visible change:** same screens, flows and wording. Success toasts stay where they are today.
- **`src/api/` functions:** plain `async`; never toast, never touch stores, never import React.
- **QueryClient defaults:**
  - `staleTime` 60 000 ms. Expenses, overheads, employees, accounts and settings: 300 000 ms.
  - `retry` 2 for queries, 0 for mutations.
  - No `refetchInterval` anywhere.
- **Errors:**
  - A failed mutation shows one error toast, from the mutation cache's `onError`, unless `meta: { silentError: true }` is set.
  - A failed query never toasts.
- **Realtime:**
  - Private channels, joined after `await supabase.realtime.setAuth()`.
  - Messages within 1 000 ms are merged into one invalidation per key.
- **Persisted cache:**
  - Only the query keys `['menu']`, `['quickNotes']` and `['settings']`. Settings are included because `staffAccessStore` is persisted today, so the sidebar's allowed pages show at once on open (plan call; the design named the menu and quick notes only).
  - `buster` = `import.meta.env.VITE_BUILD_ID`, `maxAge` 7 days.
  - The old `menu-store` localStorage key is removed on load.
  - Cleared on sign-out.
- **Paging:** only the customers page is infinite (50 a page, offset). Order history loads the whole selected Bangkok day (`limit(1000)`).
- **Search:** debounced 300 ms.
- **Untouched:** `print_jobs` columns and `src/services/printerService.js`.
- **Roles:** never from `user_metadata`. The `shop:menu` receive policy is `can_use('pos') or can_use('menu')` (the modules are `["pos", "menu"]`).
- **Tests:** every task ends with `npm test`, `npm run lint` and `npm run build` green. Tasks touching SQL also run `npm run test:db`.
- **Commits:** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A phone opens the POS on a slow or dead connection:** the menu and quick notes render at once from the persisted copy, as they do today. Task 1 and Task 5 tests.
2. **A burst of `shop:orders` messages** (Reset all trips sends one per order): each orders query refetches once, not once per message. Task 2 test.
3. **A double tap on "Place order", or a retry after an error:** one order, because the same `client_request_id` is reused until the cart clears. Task 7 test.
4. **Sign out on a shared phone, then sign in as another account:** nothing of the previous account's cached data renders. Task 4 test.
5. **A save fails** (network down): exactly one error toast, and the cart or form stays as it was. Task 1 and Task 7 tests.

## Store audit (fate of each store)

| Store | Fate | Where its pieces go |
|---|---|---|
| orderStore | **kept, shrunk** | Keeps the cart, drafts, order type, customer and table being typed, fee, discount, payment choice, notes, editing ids, `clientRequestId`, `isNightMode` (removed in project 2), persistence and migration. `submitOrder` stays (it owns the idempotency key) but calls `api/orders`. `payOrder`, `completeOrder`, `setOutForDelivery`, `cancelOrder` and `reprintTicket` become mutation hooks. |
| menuStore | **kept, shrunk** | Keeps only `searchQuery`, `activeCategory`, `showActiveOnly`, `showRegularOnly` and their setters, with no persistence. The data comes from `useMenu()`. Derived lists become `src/utils/menuSelectors.js`. |
| quickNoteStore | removed | `queries/quickNotes.js` |
| staffAccessStore | removed | `queries/settings.js` (persisted like today) |
| customerStore | removed | `queries/customers.js`; search, sort and filter become Customers page state |
| deliveryTripStore | removed | `queries/trips.js` |
| employeeStore | removed | `queries/employees.js`; `activeTab` becomes EmployeeManagement page state |
| employeeAbsenceStore | removed | `queries/employees.js` |
| accountStore | removed | `queries/accounts.js` |
| waitingTimeStore | removed | `queries/orders.js` `useKitchenLoad()` |

---

### Task 1: Foundations: api helper, QueryClient, persistence, toasts

**Files:**
- Create: `src/api/client.js`, `src/queries/client.js`, `src/api/__tests__/client.test.js`, `src/queries/__tests__/client.test.js`
- Modify: `package.json`, `src/main.jsx`, `vitest.config.js` (jsdom available per file via `// @vitest-environment jsdom`)

**Interfaces:**
- Produces:
  - `class ApiError extends Error { cause; code }`
  - `run(promise) → Promise<data>`: awaits a Supabase builder or call, returns `data`, throws `ApiError(message, { cause: error, code: error.code })` on `error`. The message is `error.message`, with a "Network problem, try again" fallback when the fetch fails.
  - `queryClient` (singleton)
  - `persistOptions` (for `PersistQueryClientProvider`)
  - `clearQueryCache() → Promise<void>`: clears the client and removes the persisted entry.
  - `PERSISTED_KEYS = ['menu', 'quickNotes', 'settings']`

- [ ] **Step 1: Install** `@tanstack/react-query @tanstack/react-query-persist-client @tanstack/query-sync-storage-persister`, and as dev dependencies `jsdom @testing-library/react`.
- [ ] **Step 2: Write failing tests.**
  - `run` returns data.
  - `run` throws an `ApiError` carrying `code` and `cause`.
  - A `TypeError("Failed to fetch")` becomes "Network problem, try again".
  - The queryClient defaults match Global Constraints (`getDefaultOptions()`).
  - A failing mutation calls `showToast.error` exactly once with the ApiError message (mock `utils/toastUtils`). With `meta.silentError` it calls none. A failing query calls none.
  - `persistOptions.dehydrateOptions.shouldDehydrateQuery` is true only for keys whose first part is in `PERSISTED_KEYS` and whose status is `success`.
  - `persistOptions.buster === import.meta.env.VITE_BUILD_ID` and `maxAge === 7 * 24 * 3600 * 1000`.
- [ ] **Step 3: Run** `npx vitest run src/api src/queries`. Expected: FAIL (modules missing).
- [ ] **Step 4: Implement** `src/api/client.js` and `src/queries/client.js`. Use `createSyncStoragePersister({ storage: window.localStorage, key: 'sp-query-cache' })` and a `MutationCache` `onError`. In `main.jsx`, wrap the router in `PersistQueryClientProvider`, and remove `localStorage['menu-store']` once on load.
- [ ] **Step 5: Run** `npm test && npm run lint && npm run build`. Expected: all green.
- [ ] **Step 6: Commit** `feat(data): api helper, QueryClient with persistence and one error toast`.

### Task 2: Realtime: one module, merged invalidations

**Files:**
- Create: `src/api/realtime.js`, `src/queries/realtime.js`, `src/queries/__tests__/realtime.test.js`
- Modify: `src/App.jsx` (mount `useShopRealtime()` once, signed-in only), `src/services/soundAlertService.js` (its channel moves into `api/realtime.js`)
- Delete: `src/hooks/useShopOrdersChannel.js` and its test, once the callers move (Tasks 7–8). Until then it re-exports from `api/realtime.js`.

**Interfaces:**
- Produces:
  - `subscribeShop(topic, onMessage) → unsubscribe`, keeping today's behaviour: one channel per topic, shared listeners, leaves on hidden, rejoins on visible and sends `{ op: 'RESYNC' }`.
  - `useShopRealtime()`:
    - `shop:orders` → invalidates `['orders']` and `['kitchenLoad']`;
    - `shop:menu` → invalidates `['menu']` and `['quickNotes']`;
    - `RESYNC` → `queryClient.invalidateQueries({ stale: true })`.
  - `createSoundAlertChannel(onAlert)` (same channel name and config as today).

- [ ] **Step 1: Failing tests** (jsdom, fake timers, mocked `subscribeShop`).
  - 25 `shop:orders` messages within 900 ms → `invalidateQueries` called once with `['orders']` and once with `['kitchenLoad']`.
  - One message at 0 ms and one at 1 500 ms → twice each.
  - A `shop:menu` message → `['menu']` and `['quickNotes']`.
  - `RESYNC` → `invalidateQueries({ stale: true })`.
  - Port the existing channel test (`hooks/__tests__/useShopOrdersChannel.test.js`) to `subscribeShop`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The merge is a per-key trailing timer of 1 000 ms held in the hook's ref.
- [ ] **Step 4: Run** the suite. Expected: green.
- [ ] **Step 5: Commit** `feat(data): shared realtime with merged invalidations`.

### Task 3: Migration: `shop:menu` broadcast

**Files:**
- Create: `supabase/migrations/<timestamp after 20261206120100>_phase4_menu_broadcast.sql`, `supabase/tests/database/menu_broadcast.test.sql`

**Interfaces:**
- Produces: topic `shop:menu`, payload `{ table, op }`.

- [ ] **Step 1: Failing pgTAP test** (`plan(6)`).
  - An `update public.menu_items set price = price` touching 3 rows adds exactly 1 row to `realtime.messages` with topic `shop:menu`.
  - One insert each into `menu_item_extras`, `combo_members` and `quick_notes` adds 1 message per statement.
  - The policy `shop menu: receive` exists on `realtime.messages`, for select, to authenticated.
  - An authenticated account whose `allowed_modules` is `{}`, with `set_config('realtime.topic', 'shop:menu', true)`, sees 0 `shop:menu` rows in `realtime.messages`. A device account with `{pos}` sees them.
- [ ] **Step 2: Run** `supabase test db`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `public.menu_broadcast_shop()`: security definer, `search_path = ''`, `perform realtime.send(jsonb_build_object('table', tg_table_name, 'op', tg_op), tg_op, 'shop:menu', true)`; revoke execute from public, anon and authenticated.
  - `after insert or update or delete ... for each statement` triggers on the four tables.
  - Policy `using (realtime.topic() = 'shop:menu' and ((select public.can_use('pos')) or (select public.can_use('menu'))))`.
- [ ] **Step 4: Run** `npm run test:db`. Expected: all pass.
- [ ] **Step 5: Regenerate the types** (`supabase gen types typescript --local > src/types/database.types.ts`). Commit `feat(db): shop:menu broadcast`.

### Task 4: Auth through the api, cache cleared on sign-out

**Files:**
- Create: `src/api/auth.js`, `src/api/__tests__/auth.test.js`
- Modify: `src/contexts/AuthContext.jsx`

**Interfaces:**
- Produces:
  - `getSession()`, `onAuthChange(cb) → unsubscribe`
  - `signInWithEmail(email, password)`, `signInWithPin(username, pin)` (the `staff-login` function, then `setSession`)
  - `signOut()`, `setSession(tokens)`, `getUserId() → string|null`

- [ ] **Step 1: Failing tests.**
  - `signInWithPin` calls `functions.invoke('staff-login', { body: { username, pin } })` and then `auth.setSession` with the returned tokens.
  - A wrong PIN throws an ApiError with the function's message.
  - AuthContext's `signOut` calls `clearQueryCache()` before resolving (jsdom render with Testing Library and a mocked api).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** AuthContext keeps its public shape (`user`, `loading`, the sign-in and sign-out functions) and calls `api/auth`.
- [ ] **Step 4: Run** the suite. Expected: green.
- [ ] **Step 5: Commit** `refactor(data): auth through api; sign-out clears cached data`.

### Task 5: Menu, extras, combos, images

**Files:**
- Create: `src/api/menu.js`, `src/api/storage.js`, `src/queries/menu.js`, `src/utils/menuSelectors.js`, tests for each
- Modify: `src/stores/menuStore.js` (filters only), `NewOrderTab.jsx`, `MenuItemExtrasManager.jsx`, `AddonSelectionModal.jsx`, `ComboManager.jsx`, `RegularMenu.jsx`, `utils/menuAvailabilityUtils.js`, `validations/menuSchema.js`, `components/common/ImageUpload.jsx`, `stores/__tests__/menuStore.test.js`

**Interfaces:**
- Produces:
  - **api:**
    - `listMenuItems() → {active, archived}` (same select and split as today's `fetchAllMenuItems`)
    - `createMenuItem(data)`, `updateMenuItem(id, data)`, `deleteMenuItem(id)`
    - `archiveMenuItem(id)`, `unarchiveMenuItem(id)`, `setMenuItemActive(id, isActive)`
    - `saveComboMembers(comboId, members)`
    - `listExtras(menuItemId)`, `addExtra(data)`, `updateExtra(id, updates)`, `removeExtra(id)`
    - `uploadImage(bucket, file) → publicUrl`, `removeImage(bucket, path)`
  - **queries:**
    - `useMenu()` → `{ data: {active, archived}, isPending, isError }`, key `['menu']`
    - `useMenuExtras(menuItemId)`, key `['menu', 'extras', id]`
    - one mutation hook per api write, each invalidating `['menu']`. `useToggleMenuActive` uses `setQueryData` so the toggle flips instantly, as it does today.
  - **selectors** (pure): `filterMenu(items, filters)`, `regularItemsByCategory(items, category)`, `regularCategories(items)`, `activeFixedCombos(items)`, with the same rules as the store's `applyFilters` and getters.
  - **Success toasts:** the ones today's store actions show move into the mutation hooks' `onSuccess`, with the same wording.
- [ ] **Step 1: Failing tests.**
  - The selectors, ported from the menuStore tests.
  - `listMenuItems` splits on `archived_at`.
  - `useMenu` renders persisted data with no network: seed the persister, then render with the api mocked to never resolve, and expect `data.active` from the seed (Review Focus 1).
  - `useToggleMenuActive` updates the cached item before the request resolves.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, then move each caller. Screens read `useMenu()` plus `menuStore` filters. The store loses data, fetch and persist.
- [ ] **Step 4: Run** the suite, then check in the browser on the local stack (dev-proxy): the menu page lists, filters, edits and archives; the POS shows the menu; a combo saves.
- [ ] **Step 5: Commit** `refactor(data): menu through api and queries`.

### Task 6: Quick notes and settings (staff access)

**Files:**
- Create: `src/api/quickNotes.js`, `src/api/settings.js`, `src/queries/quickNotes.js`, `src/queries/settings.js`, tests
- Modify: `MenuForm.jsx`, `ItemNoteModal.jsx`, `ComboManager.jsx`, `Orders.jsx`, `QuickNoteSettings.jsx`, `Sidebar.jsx`, `StaffAccessSettings.jsx`, `Dashboard.jsx`
- Delete: `src/stores/quickNoteStore.js`, `src/stores/staffAccessStore.js`

**Interfaces:**
- Produces:
  - **api:** `listQuickNotes()` (all, ordered as today), `addQuickNote`, `updateQuickNote`, `duplicateQuickNote(id)`, `deleteQuickNote`; `getStaffAccess() → {permissions, autoPrintKitchenTicket, openingDays}` (defaults `DEFAULT_PERMISSIONS`, `DEFAULT_OPENING_DAYS` when there's no row), `saveStaffAccess({permissions, autoPrintKitchenTicket, openingDays})`.
  - **queries:** `useQuickNotes()` with key `['quickNotes']`, plus `select` helpers `activeNotes` and `notesByIds(ids)`; `useStaffAccess()` with key `['settings', 'staffAccess']`, staleTime 300 000. One mutation per write.
- [ ] **Step 1: Failing tests.**
  - `getStaffAccess` falls back to the defaults on an empty result.
  - `notesByIds` keeps the order of `ids`.
  - `activeNotes` filters `is_active`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, move the callers, delete both stores.
- [ ] **Step 4: Run** the suite. Browser check: the sidebar shows the same pages for an admin and a staff login; auto-print still follows the setting.
- [ ] **Step 5: Commit** `refactor(data): quick notes and staff access through queries`.

### Task 7: Orders: api, queries, orderStore

**Files:**
- Create: `src/api/orders.js`, `src/queries/orders.js`, tests
- Modify: `src/stores/orderStore.js`, `stores/__tests__/orderStore.test.js`, `stores/__tests__/waitingTimeStore.test.js` (becomes the `useKitchenLoad` test)
- Delete: `src/stores/waitingTimeStore.js`

**Interfaces:**
- Produces:
  - **api:**
    - `createOrder(p)`, `updateOrderLines(orderId, p)`, `payOrder(id, method)`, `completeOrder(id)`, `setOutForDelivery(id, tripId)`, `cancelOrder(id, reason)`, `reprintKitchenTicket(id)` (same RPCs and argument names as today)
    - `listActiveOrders()` and `getOrder(id)` (`ORDER_SELECT`)
    - `listOrdersForDay(date)` (completed and cancelled, Bangkok day, `limit(1000)`)
    - `listKitchenOrders(sinceIso)` (pending, the select `waitingTimeStore` uses today)
  - **queries:**
    - `useActiveOrders()`, key `['orders', 'active']`
    - `useOrderHistory(date)`, key `['orders', 'history', yyyy-mm-dd]`
    - `useKitchenLoad()`, key `['kitchenLoad']`; the select runs `calculateWaitingTime`
    - mutations `usePayOrder`, `useCompleteOrder`, `useSetOutForDelivery`, `useCancelOrder`, `useReprintTicket`, each invalidating `['orders']`
  - **orderStore:** `submitOrder()` keeps its signature and its `clientRequestId` handling, but calls `api.createOrder` / `api.updateOrderLines`. The other order actions (`payOrder` … `reprintTicket`) become one-line delegates to `api/orders` for now. Task 8 deletes them once no screen calls them, so the build stays green between the two tasks.
- [ ] **Step 1: Failing tests.**
  - Keep and adapt the existing test "submitOrder retries with the same client_request_id until the cart is cleared", mocking `api/orders` (Review Focus 3).
  - A rejected `createOrder` leaves the cart, drafts and `clientRequestId` unchanged (Review Focus 5).
  - `useKitchenLoad` returns today's `dishCount` and `timeWindow` for the current test fixture.
  - `listOrdersForDay` sends the Bangkok day range and `limit(1000)`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `WaitingTimeClock` uses `useKitchenLoad()`.
- [ ] **Step 4: Run** the suite. Expected: green.
- [ ] **Step 5: Commit** `refactor(data): orders through api and queries`.

### Task 8: Order screens

**Files:**
- Modify: `ActiveOrdersTab.jsx`, `OrderHistoryTab.jsx`, `NewOrderTab.jsx`, `PrintKitchenTicketButton.jsx`, `POSCrashBoundary.jsx`, `Orders.jsx`, `DeliveryPagerModal.jsx`, `WaitingTimeClock.jsx`
- Create: `api/customers.js` functions used here (`getCustomer(id)`, `updateBuildingInfo(id, info)`), `api/delivery.js` (`queueDeliveryPager(job)`)
- Delete: `src/hooks/useShopOrdersChannel.js` and its test; the delegate order actions left in `orderStore` by Task 7

**Interfaces:**
- Consumes: Task 7 hooks; Task 2 realtime.

- [ ] **Step 1: Write a test first only where logic moves:**
  - OrderHistoryTab's day-wide search and filter become a pure `filterHistory(orders, {search, status})` in `utils/orderLines.js`, tested with an order beyond position 50;
  - the refunded relabel stays and is tested.
- [ ] **Step 2: Run.** Expected: FAIL, then implement and move every screen to the hooks:
  - **ActiveOrdersTab** reads `useActiveOrders()`. Its per-message `refreshOrder` fetch is removed, since the realtime invalidation covers it.
  - **OrderHistoryTab** reads `useOrderHistory(date)`. "Load more" and its paging state are removed.
- [ ] **Step 3: Run** the suite. Browser check on the local stack with two tabs:
  - place, edit, pay, complete and cancel an order;
  - the other tab updates within about 1 s;
  - history search finds an order past the 50th;
  - the waiting clock changes with a pending order.
- [ ] **Step 4: Commit** `refactor(data): order screens on queries`.

### Task 9: Customers

**Files:**
- Create: `src/api/customers.js` (finish it), `src/queries/customers.js`, `src/hooks/useDebouncedValue.js`, tests
- Modify: `pages/Customers.jsx`, `NewOrderTab.jsx` (autocomplete)
- Delete: `src/stores/customerStore.js`, its test (ported)

**Interfaces:**
- Produces:
  - **api:**
    - `searchCustomers(q)` (the `search_customers` RPC, 8 rows)
    - `listCustomers({search, sortBy, onlyRepeat, offset, limit = 50})`, with today's four sort options and the repeat filter on the server
    - `getCustomerOverview()` (the `get_customer_dashboard_overview` RPC)
    - `listCustomerOrders(customerId)`
  - **queries:**
    - `useCustomerSearch(q)`: debounced 300 ms, enabled when `q.trim().length >= 2` as today
    - `useCustomers(filters)`: `useInfiniteQuery`, key `['customers', 'list', filters]`; `getNextPageParam` returns the next offset when the last page held 50
    - `useCustomerOverview()`, `useCustomerOrders(id)`
  - `useDebouncedValue(value, ms)`
- [ ] **Step 1: Failing tests.**
  - `listCustomers` maps each sort option to the same `.order()` as today, and the offset to `.range(offset, offset + 49)`.
  - `getNextPageParam` returns `undefined` after a page of 49.
  - `useDebouncedValue` updates only after 300 ms (fake timers).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The Customers page keeps search, sort, filter and the selected customer in local state, and shows a "Load more" button while `hasNextPage`.
- [ ] **Step 4: Run** the suite. Browser check: the customer list, its search, sort and repeat filter, and POS autocomplete picking a customer.
- [ ] **Step 5: Commit** `refactor(data): customers through queries, paged list`.

### Task 10: Trips, employees, absences, accounts

**Files:**
- Create: `src/api/trips.js`, `src/api/employees.js`, `src/api/accounts.js`, `src/queries/trips.js`, `src/queries/employees.js`, `src/queries/accounts.js`, tests
- Modify: `TodayTripsModal`, `ResetTripsModal`, `TransferTripModal`, `DeleteTripModal`, `DeliveryTripSelectModal`, `ActiveOrdersTab`, `DeliveryTripTracker`, `StaffTripSummary`, `EmployeeTab`, `AbsenceTab`, `EmployeeManagement`, `DeviceAccounts`, `ChangePinModal`
- Delete: `deliveryTripStore.js`, `employeeStore.js`, `employeeAbsenceStore.js`, `accountStore.js` (their tests ported)

**Interfaces:**
- Produces:
  - **api trips:** `listTodayTrips()`, `listMonthTrips(date)` (trips plus their orders, as today), `recordStaffTrip({employeeId, orderIds, tripFee, notes})`, `recordBoltDelivery({orderIds})`, `unmarkBoltDelivery(orderId)`, `deleteTrip(id)`, `transferTrip(id, employeeId)`, `resetAllTrips()`. Same RPCs and arguments as `runTripWrite` today.
  - **api employees:** `listEmployees()`, `createEmployee(data, username)` (the `staff-accounts` function, `create_employee`), `updateEmployee(id, updates)`, `deleteEmployee(id)` (`delete_employee`), `listAbsences(month)`, `addAbsence`, `updateAbsence`, `deleteAbsence`.
  - **api accounts:** `listAccounts()`, `accountAction(action, params)` (the `staff-accounts` function).
  - **queries:** keys `['trips', 'today']`, `['trips', 'month', yyyy-mm]`, `['employees']`, `['absences', yyyy-mm]`, `['accounts']`. Trip writes invalidate `['trips']` and `['orders']`. Employee writes invalidate `['employees']` and `['accounts']`. Success toasts keep today's wording.
- [ ] **Step 1: Failing tests:** port the deliveryTripStore and accountStore tests to the api functions (same RPC names and arguments, and errors surfaced).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** and move the callers. `activeTab` becomes `useState` in EmployeeManagement.
- [ ] **Step 4: Run** the suite. Browser check:
  - record a staff trip, transfer it and delete it;
  - mark and unmark Bolt;
  - add and edit an absence;
  - create a PIN account and change its PIN.
- [ ] **Step 5: Commit** `refactor(data): trips, employees and accounts through queries`.

### Task 11: Expenses, overheads, dashboard

**Files:**
- Create: `src/api/expenses.js`, `src/api/dashboard.js`, `src/queries/expenses.js`, `src/queries/dashboard.js`, tests
- Modify: `pages/DailyExpenses.jsx`, `pages/MonthlyOverheads.jsx`, `pages/Dashboard.jsx`

**Interfaces:**
- Produces:
  - **api:** `listExpensesForDay(date)`, `listTopExpenseCategories()`, `addExpense(data)` (sets `recorded_by` from `getUserId()`), `updateExpense`, `deleteExpense`; `listOverheadsForMonth(month)` and the overhead writes as today; `getDashboardData({from, to})` → `{orders, salesByItem, expenses, overheads}` (the four reads Dashboard makes today, run in parallel).
  - **queries:** `['expenses', yyyy-mm-dd]`, `['expenses', 'topCategories']`, `['overheads', yyyy-mm]` (staleTime 300 000); `['dashboard', from, to]` (staleTime 60 000).
- [ ] **Step 1: Failing tests.**
  - `addExpense` sends `recorded_by` from the session.
  - `getDashboardData` calls `sales_by_item` with `p_from` and `p_to`, and returns all four parts.
  - The day total on DailyExpenses is computed from the whole day (pure helper, if one is extracted).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** and move the three pages.
- [ ] **Step 4: Run** the suite. Browser check: add, edit and delete an expense; add an overhead; the dashboard totals for today match before and after.
- [ ] **Step 5: Commit** `refactor(data): expenses, overheads and dashboard through queries`.

### Task 12: Lock it in, log it

**Files:**
- Modify: `eslint.config.js`, `docs/overhaul/2026-12-05-codebase-map.md`, `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`

- [ ] **Step 1: Add the rule.** `no-restricted-imports` blocks any path ending in `services/supabase`, except in `src/api/**` and `src/api/__tests__/**`. Run `npm run lint`. Expected: green. If not, a missed caller exists: move it.
- [ ] **Step 2: Check nothing direct is left.** `grep -rnE "supabase\.(from|rpc|auth|storage|functions|channel)" src --include='*.js' --include='*.jsx' | grep -v "^src/api/"`. Expected: no output.
- [ ] **Step 3: Full run.** `npm run test:db && npm test && npm run build`. Expected: green.
- [ ] **Step 4: Docs.**
  - The codebase map gets an "After the data layer" section: the api modules, the query keys and the store audit table above.
  - Log the work in LOG.md and CONVERSATION.md.
- [ ] **Step 5: Commit** `chore(data): only src/api may import the Supabase client; docs`.
