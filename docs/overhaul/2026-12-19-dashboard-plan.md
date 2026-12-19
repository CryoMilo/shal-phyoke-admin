# Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Dashboard page with the approved design: today, needs attention, the month with estimated profit, the saved pace and Coming up cards, and four charts, responsive on phone and desktop.

**Architecture:** One new admin-only database function, `dashboard_day(p_day, p_now)`, returns the day, its comparisons, the last 14 days and the month figures as JSON. It reuses `telegram_day_report` for the day's sales and delivery nets. Overheads, cash gaps and top dishes come from reads and helpers that already exist (`getOverheadMonth` with `overheadMonth`, `getCashRange` with `cashDay` and `dayStatus`, and `sales_by_item`). Charts are small hand-drawn SVG React components that copy the mockup's geometry. recharts goes.

**Tech Stack:** React 19, Vite, Tailwind/daisyUI theme tokens, TanStack Query, Supabase (Postgres, pgTAP), vitest and Testing Library.

**Spec:** `docs/overhaul/2026-12-19-dashboard-design.md`. The mockup is `docs/overhaul/assets/dashboard-v1.html` (open it in a browser; its CSS and SVG code are the visual source of truth).

## Global Constraints

- The build matches the approved mockup exactly. Any change is proposed, never slipped in.
- The pace card and Coming up card copy the mockup's markup and values unchanged (memory: dashboard-pace-cards).
- Never trust `user_metadata` for roles. `dashboard_day` raises `insufficient_privilege` unless `public.is_admin()`.
- Days are Bangkok days (`Asia/Bangkok`). Open days come from `app_settings` key `sidebar_permissions`, value `openingDays` (Postgres `extract(dow)`, 0 = Sunday), default `{1,2,3,4,5,6}`.
- Day sales = paid `total_amount` by `paid_at` in the day − refunded `total_amount` by `closed_at` in the day (same rows as `telegram_day_report`).
- Never say "rider" in UI copy. Soft red text (theme error) is fine; harsh reds are not.
- No production changes in this plan. Migrations are tested on the local stack (`supabase db reset`, `supabase test db`).
- Do not touch `print_jobs` or `src/services/printerService.js`.
- Chart marks follow the dataviz skill: bars ≤ 24px with 4px rounded data ends and square at the baseline, 2px lines, a 2px gap between segments, text in text colours never series colours, and a native `<title>` hover per mark.
- Colours are the mockup's: ink `#1f1f1f`, now/brand `#f5c518`, comparison `#c4c4c4`/`#9a9a9a`, gain `#2f9e6e`, loss `#e5604f`, muted text `#6f6f6f`.

## Review Focus

1. **A day with no sales** (a closed Sunday, or before opening): charts draw empty with "No sales yet", and the % change shows "—", not `Infinity` or `NaN`. Test in Task 2 (`deltaPct(0,0)` and `deltaPct(5,0)`) and Task 1 (closed day).
2. **The first days of a month:** the estimate must not divide by zero open days. "rough" shows for days 1–7. Test in Task 2.
3. **An estimated loss:** the profit block and number turn red and the bar shows costs over sales without negative widths. Test in Task 2 (`monthEstimate` with costs > sales) and Task 4 (TallBar with a loss).
4. **A past day picked:** Needs attention is hidden, titles say "Sales on Fri 18 Dec", and the "by this time" cut is the end of that day. Test in Task 1 (`p_now` after the day) and Task 6.
5. **Staff opening the page:** `dashboard_day` refuses a non-admin. Test in Task 1.

---

### Task 1: `dashboard_day` database function

**Files:**
- Create: `supabase/migrations/20261220100000_dashboard.sql`
- Create: `supabase/tests/database/dashboard.test.sql`

**Interfaces:**
- Produces: `public.dashboard_day(p_day date, p_now timestamptz default now()) returns jsonb`, granted to `authenticated` and revoked from `public, anon`. Shape:
```json
{
  "day": "2026-12-19", "is_today": true, "open": true,
  "sales": 18420, "cash": 9100, "qr": 9320, "orders": 64, "deliveries": 23,
  "by_now_last_week": 16450,
  "hours": [{"h": 9, "today": 1200, "last_week": 1000, "usual": 900}, …12 rows, h 9..20],
  "days": [{"day": "2026-12-06", "sales": null}, …14 rows ending p_day; null when closed],
  "month": {"sales": 312400, "prev_sales": 294700, "expenses": 38600,
            "open_so_far": 16, "open_in_month": 26,
            "bolt_net": -1040, "home_net": 3620},
  "delivery": {"bolt_count": 9, "bolt_fees": 450, "bolt_rides": 612,
               "home_count": 14, "home_trips": 6, "home_fees": 700, "home_paid": 120},
  "late": [{"id": "uuid", "order_number": "031", "customer": "Ko Zaw", "minutes": 46}],
  "sold_out": ["ရှမ်းခေါက်ဆွဲ", "လက်ဖက်သုပ်"]
}
```

- [ ] **Step 1: Write the failing pgTAP test** in `dashboard.test.sql`. Follow `settings_telegram.test.sql` for setup: test orders get ids `7f000000-…` and are matched by id, with `paid_at` set after insert, and sign in as admin or staff the same way that file does. Assertions:
  - a non-admin call raises `42501`;
  - with 2 paid orders (฿100 cash at 10:15, ฿250 qr at 12:30 Bangkok) and 1 ฿50 refund closed that day: `sales` = 300, `cash` = 100, `qr` = 250, `orders` = 2;
  - `hours` has 12 rows, `hours[1].today` (h = 10) = 100, and the h = 12 row = 250;
  - a ฿80 order 7 days earlier at 10:00 gives `by_now_last_week` = 80 when `p_now` is 11:00 that day, and 0 when `p_now` is 09:30;
  - `days` has 14 rows, and a Sunday row has `sales` null;
  - `month.open_in_month` for December 2026 = 27 (Mon–Sat count), and `month.open_so_far` for 2026-12-19 = 17 (both counts include the day itself);
  - a pending delivery created 50 minutes before `p_now` appears in `late` with `minutes` = 50, but only when `p_day` is `p_now`'s Bangkok day;
  - an inactive, unarchived menu item is in `sold_out`, and an archived one is not.
  - Add `month.prev_sales`: one ฿500 order on 2026-11-10 counts for `p_day` 2026-12-19, and one on 2026-11-25 does not.

- [ ] **Step 2: Run it.** `supabase db reset && supabase test db`. Expected: `dashboard.test.sql` fails because `function public.dashboard_day does not exist`, and all other files pass.

- [ ] **Step 3: Write the migration.** Use `language plpgsql stable security definer set search_path = ''`. The work in order:
  - First, the `is_admin()` check.
  - Read the day totals from `public.telegram_day_report(p_day)`: `sales` there is the gross paid sum, so the dashboard's `sales` = report `sales` − report `refunds`.
  - `orders` = the count of paid orders in the day.
  - The cut time is `least(p_now, end of p_day)`. `by_now_last_week` is the same rule for `p_day - 7`, up to its same clock time.
  - Hours are Bangkok hours of `paid_at`, clamped to 9..20. Add `-- shortcut: hours outside 9–20 fold into the ends, widen if opening hours change`.
  - `usual` is the average over the last 4 open same weekdays before `p_day`.
  - Open days come from the `openingDays` setting described in Global Constraints.
  - `late` uses `public.telegram_minutes('lateMinutes', 40)` and the same `where` as `telegram_watch`. The customer name comes from the order's customer.
  - `prev_sales` is last month's sales from day 1 up to the same day number.
  - Close the migration with `revoke … from public, anon; grant execute … to authenticated;`.

- [ ] **Step 4: Run it.** `supabase test db`. Expected: all files pass.

- [ ] **Step 5: Commit.** `git add supabase/migrations/20261220100000_dashboard.sql supabase/tests/database/dashboard.test.sql && git commit -m "feat(db): dashboard_day for the Dashboard"`

### Task 2: Dashboard maths, pure functions

**Files:**
- Create: `src/utils/dashboardLogic.js`
- Test: `src/utils/__tests__/dashboardLogic.test.js`

**Interfaces:**
- Consumes: `overheadMonth(...)` from `src/utils/overheadLogic.js` (its output `{sectors, salaries, total, paid, unpaid}`).
- Produces:
  - `deltaPct(now: number, before: number) -> number|null`: null when `before` is 0.
  - `cumulative(values: number[]) -> number[]`: running sums.
  - `monthEstimate({sales, expenses, openSoFar, openInMonth, overheads}) -> {sales, expenses, overheads, profit, margin, rough}`: `rough` is `openSoFar <= 7`. With `openSoFar` 0 every estimate is 0.
  - `pace({month, records, day}) -> {spentBy, onPace, estimate, points: [{day, spent}], sectors: [{name, paid, estimate}]}`:
    - `month` is `overheadMonth` output and `day` is a `YYYY-MM-DD` string;
    - `spentBy` is the sum of records with `paid_date <= day`, plus salary payslips;
    - `onPace` = `month.total`;
    - `estimate` is the sum of line estimates plus `month.salaries.estimate`;
    - `points` holds the cumulative paid amount per day number;
    - the sectors are Groceries, Bills and Salaries.
  - `comingUp({month, day, limit = 4}) -> rows`: unpaid records with `due_date >= day` sorted by due date, each `{date, name, sub, amount, unpaid}`, plus a Salaries row on the month's last day when `salaries.paid` is 0, plus the last row `{date: null, name: "Groceries left", amount}`.

- [ ] **Step 1: Write failing tests:**
  - `deltaPct(18420, 16450)` ≈ 12 (rounded), `deltaPct(5, 0)` = null, `deltaPct(0, 0)` = null.
  - `cumulative([1, 2, 3])` = `[1, 3, 6]`.
  - `monthEstimate({sales: 312400, expenses: 38600, openSoFar: 16, openInMonth: 26, overheads: 421000})` gives `sales` 507650, `expenses` 62725, `profit` 23925 and `rough` false.
  - The same with `openSoFar: 3` gives `rough` true. With `openSoFar: 0`, `profit` = −overheads and no NaN.
  - A loss case gives `profit` < 0 and `margin` < 0.
  - `pace` on a two-line fixture: Makro estimate 110000 with a 92000 record paid on the 5th, and Electricity estimate 8000 with a 9200 record due on the 20th, unpaid. It gives `spentBy` 92000 on the 19th, `onPace` = `overheadMonth(...).total`, and `points` with 92000 from day 5 onwards.
  - `comingUp` on the same fixture lists Electricity first with `unpaid` true, and ends with "Groceries left".

- [ ] **Step 2:** `npx vitest run src/utils/__tests__/dashboardLogic.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the functions in `src/utils/dashboardLogic.js`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): month estimate, pace and coming-up maths`.

### Task 3: Data hooks

**Files:**
- Modify: `src/api/dashboard.js` (replace `getDashboardData`)
- Modify: `src/queries/dashboard.js`
- Test: `src/api/__tests__/dashboard.test.js` (create, mocking `supabase` the way `src/api/__tests__/settings.test.js` does)

**Interfaces:**
- Produces:
  - `getDashboardDay(day: string)`, which calls `rpc("dashboard_day", { p_day: day })`;
  - `getTopDishes(from: string, to: string)`, which calls `rpc("sales_by_item", …)` and returns `[{name, quantity}]`, the top 5 by `quantity_sold`, with `name` = `name_burmese || name_english`;
  - the hooks `useDashboardDay(day)` and `useTopDishes(from, to)`, query keys `["dashboard", "day", day]` and `["dashboard", "dishes", from, to]`, `staleTime` 60_000.

- [ ] **Step 1:** Tests: `getDashboardDay("2026-12-19")` calls the rpc with `{p_day: "2026-12-19"}`, and `getTopDishes` sorts, cuts to 5 and names the rows.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Delete `getDashboardData` and `useDashboardData`.
- [ ] **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): day and top-dish reads`.

### Task 4: Chart components

**Files:**
- Create: `src/components/dashboard/charts.jsx`
- Test: `src/components/dashboard/__tests__/charts.test.jsx`

**Interfaces:**
- Produces (props as named). Each draws an `<svg className="w-full block" viewBox=…>` with geometry copied from the mockup's `cumulative`, `hours`, `days` and `dishes` functions:
  - `SalesLine({today: number[], lastWeek: number[], nowHour: number, compact: boolean})`;
  - `HourBars({hours: [{h, today, usual}], nowHour: number|null, compact})`;
  - `DayColumns({days: [{day, sales}], compact})`;
  - `DishBars({dishes: [{name, quantity}]})`;
  - `SplitBar({parts: [{label, value, color}]})`, the thin 8px bar with a legend;
  - `TallBar({sales, overheads, expenses, profit})`, the 28px segmented bar. Profit is green when ≥ 0. When it's a loss, there is no profit block, and the legend says "Loss ฿X" with a red swatch;
  - `NetBar({bolt: number, home: number})`;
  - `PaceChart({points, estimate, onPace, daysInMonth, today})`, which reproduces the saved SVG (viewBox 0 0 600 170, the same strokes, dashes and dot).
- `compact` is true under the `sm` breakpoint. Use the shorter heights and sparser ticks the mockup gives for the phone.

- [ ] **Step 1:** Tests:
  - `HourBars` renders one `<title>` per bar with "today ฿" text.
  - `DayColumns` renders "—" for a null day and labels the average with "average ฿".
  - `TallBar` with a profit of −5000 renders "Loss ฿5,000" and no element with a negative width.
  - `SalesLine` with all zeros renders the text "No sales yet".
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Format money with the existing baht formatter if `src/utils` has one; otherwise use `"฿" + n.toLocaleString("en-US")`.
- [ ] **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): chart components`.

### Task 5: Cards

**Files:**
- Create: `src/components/dashboard/TodayCard.jsx`, `AttentionCard.jsx`, `MonthCard.jsx`, `PaceCard.jsx`, `ComingUpCard.jsx`, `HoursCard.jsx`, `DaysCard.jsx`, `DishesCard.jsx`, `DeliveriesCard.jsx`
- Rewrite: `src/components/dashboard/index.js` (export these only)
- Test: `src/components/dashboard/__tests__/cards.test.jsx`

**Interfaces:**
- Consumes: Task 2 functions, Task 4 charts, and Task 1's JSON shape.
- Each card takes plain props (the slice of data it shows) and renders a `.card`-equivalent: `bg-base-100 rounded-[14px] p-4 shadow-card`. Copy is exactly the mockup's.
  - `AttentionCard({late, cashStatus, soldOut})`: `cashStatus` is the `dayStatus` result. Rows link to `/orders` (late), `/cash` (short/over) and `/menu` (sold out). With nothing to show it reads "All clear".
  - `MonthCard({month, estimate, overheadsPaid, overheadsEstimate, monthName})`.
  - `TodayCard({data, isToday, dayLabel})`: `isToday` false switches the title to "Sales on <dayLabel>" and the comparison to "vs <weekday> <date>".

- [ ] **Step 1:** Tests:
  - `AttentionCard` with no rows shows "All clear".
  - With `late` it shows "Delivery late" and the order number.
  - `MonthCard` with a loss shows the estimate in the error colour class.
  - `TodayCard` with `isToday` false shows "Sales on".
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dashboard): cards`.

### Task 6: The page, and removing the old dashboard

**Files:**
- Rewrite: `src/pages/Dashboard.jsx`
- Delete: `src/components/dashboard/{SummaryCards,PieChartCard,TrafficAnalyticsCard,PerformanceCard,ExpenseBreakdownCard,ItemDetailsModal}.jsx`, the dashboard parts of `src/utils/processData.js` and its test (delete both files if nothing else imports them)
- Modify: `package.json` (remove `recharts`)
- Test: `src/pages/__tests__/Dashboard.test.jsx`

**Interfaces:**
- Consumes:
  - `useDashboardDay`, `useTopDishes` (Task 3);
  - `useOverheadMonth(month)` (`src/queries/overheads.js`);
  - `useCashRange(day, day)` and `useCashSettings()` (`src/queries/cash.js`), feeding `splitByDay`, `cashDay` and `dayStatus` the way `src/pages/Cash.jsx` lines 499–502 do;
  - `useShellHeader` for the title.

- [ ] **Step 1:** Tests, with the queries mocked:
  - it renders "Needs attention" only when the picked day is today;
  - the ‹ button moves the day back and the title becomes "Sales on";
  - the Top dishes toggle switches between Today and This week, calling `useTopDishes` with `day,day` and then `day−6,day`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the layout from the mockup:
  - the header has the day stepper ‹ "Today · Sat 19 Dec" › and Refresh;
  - desktop is a 6-column grid: Today `col-span-4`, Attention `col-span-2`, Month `col-span-6`, a pace row `grid-cols-[1.6fr_1fr]`, then pairs of `col-span-3`;
  - the phone is one column in the same order (Today, Attention, Month, Pace, Coming up, Hours, Days, Dishes, Deliveries);
  - each card shows a skeleton while loading.
- [ ] **Step 4:** Delete the old files, then run `npm uninstall recharts`. Then `npx vitest run && npm run lint && npx vite build`. Expected: all green, and `grep -rn recharts src` is empty.
- [ ] **Step 5: Commit** `feat(dashboard): new Dashboard page; remove old cards and recharts`.

### Task 7: Visual check and log

- [ ] **Step 1:** With the local stack and seed data running, take shots of the page at 1440×900 and 390×844 (`impeccable shot`). Compare them with the mockup, and fix any gap in spacing, type sizes or chart geometry.
- [ ] **Step 2:** Append the build to `docs/overhaul/CONVERSATION.md` and `LOG.md`, including every ruling.
- [ ] **Step 3: Commit** `docs: log the Dashboard build`.
