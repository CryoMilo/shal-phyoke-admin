# Untangle scan: admin and shell area (2026-12-06)

This is a read-only scan written by a subagent. **[RF]** marks code that will be deleted anyway (bonus, procurement, inventory, daily cash), so it is not worth refactoring.

## How roles and permissions are checked

The app has two separate access systems, and they don't talk to each other.

### 1. The JWT role, read from `user_metadata.role`

These places read the role or repeat the rule built on it:

- `AuthContext.jsx:50` turns it into `isAdmin` / `isStaff` at `:66-67`.
- `Login.jsx:28-33` reads it again and repeats the redirect rule.
- `RootIndex.jsx:11` repeats the same redirect rule.
- `ProtectedRoute.jsx:23` only understands `"admin"`. Any other `requiredRole` is silently ignored. The fallback route is hard-coded at `:25`.
- `router.jsx:43,53,70,80,100`: only 5 routes require the admin role.
- `Sidebar.jsx:43` rebuilds a role string from the booleans.
- Outside this area: `NewOrderTab.jsx:31,357` and `ActiveOrdersTab.jsx:38,214,542`.

### 2. The page allow-list in `app_settings.sidebar_permissions` (`staffAccessStore.js`)

The allow-list only hides sidebar links (`Sidebar.jsx:44-50`); the router never checks it.

- **Staff can open hidden pages by typing the URL**: `/procurement`, `/daily-cash`, `/bonus-tracker` and others (`router.jsx:90,160,180,190`).
- The list is also cached in localStorage (`staffAccessStore.js:131`).
- A failed save still changes the local state (`:90`).

## Links from features being removed to features that stay

| Link | Where |
|---|---|
| The dashboard fetches `daily_cash`, but no card reads the result | `Dashboard.jsx:141-150,174,48-49,201-202` |
| `processDashboardData` carries `dailyCash`, `cashVariance` and `expectedCash` | `processData.js:247-268,274,284,347-349` |
| A test covers that cash code | `processData.test.js:134-174` |
| Employee Management imports `BonusConfigTab` | `EmployeeManagement.jsx:7,19,45` |
| Absence "points" exist only to feed the bonus penalty | `AbsenceTab.jsx:11-16,31,63,84-120,150,177,223` |
| Bonus wording remains on the employee page | `EmployeeTab.jsx:335,359` |
| Routes and menu entries for removed features are listed in 4 places | `router.jsx` / `Sidebar.jsx:98-119,140-143` / `StaffAccessSettings.jsx:34-40` / `staffAccessStore.js:13-33` |
| Procurement-only toast methods live in the shared toast helper | `toastUtils.jsx:33-72` |
| The menu image upload relies on a default bucket named `"inventory-images"` | `ImageUpload.jsx:7` |
| A procurement-only constant lives in the shared constants file | `constants.js:47-96` `vendorColors` |
| `pdfGenerator.js`, plus `jspdf` and `jspdf-autotable`, are used only by procurement | `pdfGenerator.js` |
| The bonus code reads `orders` and `app_settings.bonus_tracker_reset` | `bonusStore.js:50-72,199` |

## Hidden links

**The navigation list is kept in four places** that must always change together, and nothing enforces it:

- `router.jsx:207-226`
- `Sidebar.jsx:63-163`
- `StaffAccessSettings.jsx:28-44`
- `staffAccessStore.js:6-37` (`DEFAULT_PERMISSIONS`)

Git history backs this up: Sidebar and router changed together in 19 commits.

**The post-login redirect rule is written three times:** `Login.jsx:29-33`, `RootIndex.jsx:11` and `ProtectedRoute.jsx:25`.

**The default opening days `[1,2,3,4,5,6]` appear 8 times:** `staffAccessStore.js:47,86,127`, `StaffAccessSettings.jsx:50,59`, `processData.js:6,203,278` and `AbsenceTab.jsx:11`.

**Bangkok time is handled inconsistently:**

- `processData.js:146` hand-codes `(getUTCHours()+7)%24` instead of using `dateUtils`.
- `processData.js:10,22` and `AbsenceTab.jsx:13,80` use `getDay()` in the device's local time zone.
- `PieChartCard.jsx:28` uses `toDateString()` (local time).
- `Dashboard.jsx:296` compares a raw `Date`.
- `MonthlyOverheads.jsx:81-82` builds the month with date-fns local time.
- `employeeAbsenceStore.js:18-21` builds the month range by hand.

**Money formatting:** about 25 inline `฿…toFixed(2)` calls in `components/dashboard/*`. Separate `formatCurrency` helpers also exist in `MonthlyOverheads.jsx:308` and `EmployeeBonusCard.jsx:4` [RF].

**Totals computed twice:**

- The overhead totals in `MonthlyOverheads.jsx:90-110` duplicate `processData.js:209-220`.
- `ExpenseBreakdownCard.jsx:6` recomputes `totalExpenses`.

**Expense category labels:** `ExpenseBreakdownCard.jsx:9-23` keeps its own label map, separate from `MonthlyOverheads.jsx:28-30`.

**The dashboard's empty state is written twice:** `Dashboard.jsx:34-59` and `:187-212`.

**Implicit call orders:**

- The dashboard waits for `openingDays` before it can compute (`Dashboard.jsx:79-86`).
- `Customers.jsx:57-59` relies on state that was just set, and fetches twice on mount.

**Settings that don't belong together share one `app_settings` row:** sidebar permissions, `openingDays` and `autoPrintKitchenTicket` (`staffAccessStore.js:66-77`).

**Auth read through a side channel:** `DailyExpenses.jsx:142` calls `supabase.auth.getUser()` directly.

## Needless links

- **Pages call Supabase directly** instead of going through a store:
  - `Dashboard.jsx:96-167` (5 queries)
  - `DailyExpenses.jsx` (5 calls)
  - `MonthlyOverheads.jsx` (7 calls)
- **`processDashboardData` takes 8 positional parameters** and has exactly one caller.
- **`AuthContext` keeps a `profile` shim** (`:54-62`) whose only reader is `Sidebar.jsx:276`.
- **`employeeStore` holds UI tab state** (`activeTab`).
- **`Sidebar.jsx:221-228` probes the store** with `typeof store.toggleNightMode === "function"` instead of calling one known action.
- **`App.jsx` and `Sidebar.jsx` import the large POS `orderStore`** only to read `isNightMode`.

## Surplus

- **Unused dependencies:**
  - `@google/genai`, `html2canvas` and `@tanstack/react-router-devtools` are not used.
  - `jspdf` and `jspdf-autotable` are used only by procurement [RF].
  - Keep `react-is`; vite needs it for recharts.
- **Dead code:**
  - the `AuthContext` profile shim
  - the dashboard's `daily_cash` fetch
  - the unused `otherCategoryInput` in `DailyExpenses.jsx:30-31`
  - the stale comment at `Dashboard.jsx:394`
- **Over-fetching:** `DailyExpenses.jsx:58-60` fetches every `daily_expenses` row each time the form opens, only to rank categories.

## Special cases

**Swallowed errors:**

- `Dashboard.jsx:137-139,148-150,165-167`
- `DailyExpenses.jsx:78-80,110-112`
- `staffAccessStore.js:64-65,79-80`
- `staffAccessStore.js:109-117` says "saved locally" when the save actually failed.

**Hard-coded rules and timers:**

- `ProtectedRoute` only handles `"admin"`.
- `Sidebar.jsx:170-183` special-cases Staff Access outside the menu list.
- `staffAccessStore.js:39-55` has a module-level 5-minute cache that saving doesn't reset.

## Proposed structural fixes

**1. One route table, `src/routes.js`** (path, label, icon, category, component, adminOnly, default roles). Router, Sidebar, StaffAccessSettings and `DEFAULT_PERMISSIONS` all derive from it. Deleting a feature then means removing one entry.

- Fixes: the four-place navigation list, the removed-feature entries scattered across those files, and the Staff Access special case.

**2. Put every access decision in `ProtectedRoute`**: role plus `allowedPaths`, with one `homeFor(role)` helper. The role comes from `app_metadata`.

- Fixes: URL access to hidden pages, admin-only `requiredRole`, the triple redirect rule, the profile shim, and the Sidebar rebuilding the role.

**3. A separate `shopSettings` store**, with a single `DEFAULT_OPENING_DAYS` constant.

- Fixes: the 8 copies of the opening days, the dashboard and absence pages fetching permissions just to get opening days, and the mixed `app_settings` row.

**4. Bangkok helpers in `dateUtils`** (`bangkokDayOfWeek`, `bangkokHour`, `isBangkokToday`, `bangkokMonthRange`), and use `BangkokDatePicker` on the dashboard.

- Fixes: all the time-zone findings above.

**5. One `formatBaht()` helper** to replace the inline money formatting.

**6. A `finance` service or store** for expenses, overheads and the dashboard fetch. `processDashboardData` should take one object.

- Fixes: the direct Supabase calls in the finance pages, the totals computed twice, the 8 parameters, the duplicated empty state and the swallowed errors.

**7. Delete the removed features first, as one cut.**

- The daily-cash plumbing and its test.
- The BonusConfigTab, and the absence points (unless the points should stay).
- The bonus wording on the employee page.
- The procurement toasts, `vendorColors`, `pdfGenerator` and the unused dependencies.
- Pass the image bucket to `ImageUpload` explicitly.

## Risks to check before deleting

- **Absence points:** decide whether absence points stay before cutting the bonus code; `AbsenceTab` is built around the penalty model.
- **Delete-employee wording vs. the database:** `EmployeeTab.jsx:359` says deleting an employee also removes "related absence and bonus records". The database confirms this: `employee_bonus_log` and `employee_absences` both cascade on employee delete.
