# Phase 4, project 1: the data layer

Status: draft for Damian's approval (2026-12-07). Part of Phase 4 (four projects in order: data layer, UI foundations, app shell, page redesigns). Branch policy: work lands in `develop` through a PR; nothing goes to `main` until Damian says so.

## Why

Every later Phase 4 project redesigns screens. Today 22 files call Supabase directly, and the 10 zustand stores (1,858 lines) each mix three jobs: fetching, caching server data and holding screen state. Each store invents its own loading, error and toast handling. Damian wants every API call in one modular place that's easy to maintain, the stores audited, request rate limits, and lazy-loading lists. Doing this first means the page redesigns start from clean data code and never untangle data and layout at the same time.

## Goals

- Every Supabase call lives in `src/api/`, one module per area. Nothing else imports the Supabase client.
- Server data is read and written through TanStack Query hooks in `src/queries/`. zustand holds only what lives on the phone.
- Fewer requests: shared caching, merged duplicate requests, debounced search, no refetch storms.
- Long lists load page by page.
- Menu changes reach every open phone live, the way orders already do.
- One consistent rule for where errors appear.

## Non-goals

- No visual change. Same screens, same flows, same wording. Skeletons, loaders, toast styling and layouts belong to project 2 (UI foundations) and project 4 (page redesigns).
- No offline mode or offline order queue.
- No change to `print_jobs` or how tickets print.
- No new server features. The one database change is the menu broadcast.

## Anti-goals (a failure even if it technically works)

- A screen that behaves differently for staff during service: a slower POS, a cart that empties, a menu that's blank on open where today it shows instantly.
- A refetch storm: one realtime message causing many requests per phone.
- An abstraction layer on top of TanStack Query (a generic "resource" factory, a custom cache). The api modules are plain functions, and the query files are plain hooks.

## Constraints

- **Mobile first:** the daily device is an Android phone.
- **Stack:** React 19, Vite, zustand 5, Supabase JS, vitest in a node environment (no jsdom today).
- **Production database rules (CLAUDE.md):** the migration is tested on the local stack only and ships to production with the rest of the overhaul, only on Damian's word.
- **Roles:** never trust `user_metadata` for roles; the realtime policy uses `can_use()` like `shop:orders` does.
- **Realtime auth:** `await supabase.realtime.setAuth()` before joining a private channel.

## Approaches considered

- **A. Plain api modules; stores keep the data.** No new library, but every store keeps writing its own loading, caching and refetch logic. We'd hand-build the rate limits and paging.
- **B. Api modules plus TanStack Query for server data; zustand for phone state.** One library (about 13 KB) gives deduping, freshness windows, infinite lists, loading flags and retries in one standard way. It's a bigger rewrite now.

**Damian chose B** (2026-12-07): the things he asked for (rate limits, lazy lists, skeletons, toasts only where they matter) are what it standardises.

**Menu freshness:** live through a broadcast (Damian, 2026-12-07). Polling would cost more bandwidth (every phone fetching the menu every minute, all day) and, without polling, a phone left open could sell a sold-out item for hours.

## Design

### 1. `src/api/`: the only place that talks to Supabase

- One file per area: `orders`, `menu` (items, extras, combo members), `quickNotes`, `customers`, `trips`, `employees` (employees, absences), `expenses` (daily expenses, monthly overheads), `accounts` (shop accounts, staff-accounts Edge Function), `settings` (app_settings, staff access), `storage` (image upload), `auth`, `dashboard` (the dashboard's orders, `sales_by_item`, expenses and overheads reads), `realtime` (the shared channel, moved from `hooks/useShopOrdersChannel.js`, plus the sound-alert channel from `soundAlertService.js`). Every file that imports the client today moves its calls here, including `Dashboard.jsx`, `Orders.jsx`, `DeliveryPagerModal.jsx`, `ImageUpload.jsx`, `imageUtils.js` and `soundAlertService.js`.
- Functions are plain `async` and return data. On a Supabase error they throw an `ApiError` with the original error attached and a short, human message. They never toast, never touch stores and never import React.
- `src/services/supabase.js` stays where it is. An ESLint `no-restricted-imports` rule allows importing it only from `src/api/` (and `src/api/__tests__`).
- `AuthContext` keeps its role, but its Supabase calls move to `api/auth.js`.

### 2. `src/queries/`: TanStack Query hooks

- One file per area matching `src/api/`, holding its query keys and hooks, for example `useMenu()`, `useActiveOrders()`, `useOrderHistory(day)` (infinite), `useCustomers(search)` (infinite, debounced), `useCreateOrder()`, `useSaveMenuItem()`.
- Query keys are arrays starting with the area (`['orders', 'active']`, `['menu']`), so one area can be refreshed at once.
- One `QueryClient` in `main.jsx` with these defaults:
  - `staleTime` 60 s. Lists that only change through our own writes (expenses, overheads, employees, accounts, settings) use 5 min. Orders and the menu stay fresh through realtime.
  - `refetchOnWindowFocus` only when stale (the library default with the staleTimes above).
  - `retry` 2 for reads, 0 for writes. `create_order` already has its own idempotent retry (`client_request_id`), which stays as it is.
- Mutations refresh the affected keys when they succeed. Where the screen today updates in place instead of refetching (for example toggling an item active), the mutation does the same through `setQueryData`, so nothing looks slower.

### 3. zustand after the audit

- **`orderStore`** keeps the cart, drafts, order type, customer details being typed, the discount and fee being typed, payment choice, editing ids and `clientRequestId`, plus its persistence and the old-cart migration. Its RPC calls (`create_order`, `update_order_lines`, `pay_order` …) move to `api/orders.js`, and the screens call them through mutation hooks.
- **`menuStore`** keeps only the screen filters (search, category, active-only, regular-only). The menu itself comes from `useMenu()`. Derived lists (regular items by category, active combos) become small pure selector functions, tested.
- **Server-data stores removed:** `customerStore`, `deliveryTripStore`, `employeeStore`, `employeeAbsenceStore`, `quickNoteStore`, `accountStore`, `staffAccessStore` and `waitingTimeStore`. Any phone-only state left in them (an open filter, a selected tab) moves into the page's own state or a tiny store if two screens share it.
- **The waiting-time clock** becomes a query (`useKitchenLoad()`) refreshed by the orders broadcast. `calculateWaitingTime` stays as the pure function it is.
- The builder records each store's fate in the plan (kept, shrunk or removed, and where each piece went), as the audit Damian asked for.

### 4. Realtime

- **One shared private channel per phone,** joined after `setAuth()`, as today.
- **Orders:** a `shop:orders` message refreshes the orders keys (`['orders']`) and the kitchen-load query. Refreshes are merged, so a burst of messages within about 1 s causes one refetch per query, not one per message (this also fixes the "Reset all trips" flood from the Phase 3 review).
- **Menu (new):**
  - A trigger on `menu_items`, `menu_item_extras`, `combo_members` and `quick_notes` sends a "menu changed" broadcast. It runs once per statement, not per row, so a bulk edit sends one message.
  - Topic `shop:menu`, private. The receive policy allows any signed-in shop account that can use the POS or the menu pages (`can_use('pos') or can_use('menu')`, or whatever module names the code actually uses).
  - On a message, phones refresh `['menu']` and `['quickNotes']`.
- **On return:** when the page is hidden it leaves the channel. On return it rejoins and refreshes everything stale, as `RESYNC` does today.

### 5. Rate limits and paging

- **Duplicate requests** for the same key in flight are merged (built into TanStack Query).
- **Search inputs** (customers, menu search if it ever hits the server) wait 300 ms after typing stops.
- **Freshness windows** as in section 2. No interval polling anywhere.
- **Paging only where a list is actually long.** Production, read-only on 2026-12-07: at most 159 orders on the busiest day, at most 7 expenses a day, 94 overheads in total, 7 employees and 973 customers.
  - **Order history** loads the whole selected day in one query (capped at 1,000), so search, the status filter and totals cover the whole day without extra code. This replaces Phase 3's "Load more".
  - **Daily expenses, monthly overheads and employees** load their whole period at once, so day and month totals stay exact.
  - **The customers page** is the one infinite list: 50 a page, with search, the four sort options and the repeat-only filter on the server, and the next page loading when the user scrolls near the end. Offset paging is fine (a row shifting while orders come in is harmless on this screen). The customer autocomplete in the POS (`search_customers`, 8 rows) stays a separate, non-paged query.
  - Until project 2 adds a proper list footer, a plain "Load more" button stays as the visible fallback for the customers page.
- **Unbounded scans** (the "most used categories" lookup on expenses) get their own cached query with a 5 min freshness window.

### 6. Errors and toasts

- **A failed write:** one shared `onError` on the QueryClient's mutation cache shows one error toast using the `ApiError` message. Individual mutations can opt out when the screen shows the error itself (for example a form field).
- **A failed read:** no toast. The hook returns `isError`, and the screen shows its current empty or error state. Project 2 designs the real inline error state.
- **Success toasts:** unchanged in this project (same calls, moved next to the mutation). Project 2 decides which ones stay.

### 7. Menu on open

Today `menuStore` persists the menu in localStorage, so the POS shows it instantly on open, even on a slow connection. That has to stay true. The `['menu']` query is persisted to localStorage (TanStack Query's persister, menu and quick notes only), so it renders the saved copy at once and refreshes behind it.

- **The persisted copy uses a version stamp** (the build id from `VITE_BUILD_ID`). A new release throws away an old copy instead of rendering a stale or differently shaped menu. Copies older than 7 days are dropped.
- **The old `menu-store` localStorage key** is removed on first load.
- **On sign-out** the persisted cache and the whole QueryClient cache are cleared, so the next account never sees the last account's data.

## Testing

- **`src/api/`:** unit tests with a mocked Supabase client, at least one per function that maps data or errors (not one per trivial passthrough).
- **Query hooks and the realtime refresh:** add `jsdom` and `@testing-library/react` as dev dependencies, with the jsdom environment only for those test files. Tests cover: a broadcast burst causes one refetch; the menu query renders the persisted copy and then refreshes; a mutation failure toasts once; the order-history pages load in order.
- **Database:** a pgTAP test that a menu change sends one `shop:menu` message per statement, and that the topic's policy refuses accounts without the module.
- **The whole suite stays green:** `npm run test:db`, vitest, lint, build. Then a browser pass on the local stack: place, edit, pay and cancel an order; edit the menu on one tab and watch another tab update; scroll order history.

## Shipping

- One PR from a feature branch into `develop`.
- The migration (menu broadcast) joins the production queue behind Phase 3's stages and ships only when Damian says so.
- **The frontend can't reach production before its migration.** `main` only gets the overhaul when Damian says so, and the database pushes go first in that window. On the local stack the trigger is always there. If the frontend ever did run without the trigger, it would just never hear `shop:menu` and fall back to the 60 s freshness and refresh on focus: no error, but no live menu either.

## Left to the builder

- Exact file names inside `src/api/` and `src/queries/` where an area splits naturally.
- `staleTime` values per query, within the rules above.
- Whether the menu broadcast trigger is one shared function or one per table.
- The exact module names in the `shop:menu` policy, read from `can_use` and the accounts' `allowed_modules`.
- The order pages are migrated in, as long as each step leaves the suite green.

## Calls Claude made (for Damian to check)

- Paging only for the customers page; order history, expenses and overheads load their whole day or month (from the production row counts above).
- The dashboard gets its own `api/dashboard` module; the sound-alert channel moves into `api/realtime`.
- The persisted menu is stamped with the build id, dropped after 7 days and cleared on sign-out.

- Write retries are off by default (0). Only `create_order` retries, as today, because only it is idempotent.
- Read errors don't toast.
- The menu is persisted through TanStack Query, replacing zustand's persistence of it.
- jsdom and Testing Library are added for hook tests (dev only).
- Expenses, overheads, employees, accounts and settings are fresh for 5 minutes, because only our own writes change them, and those writes refresh them.
