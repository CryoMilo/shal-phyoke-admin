# Daily cash (removed 2026-12-06)

## 1. Purpose

End-of-day cash reconciliation: opening and closing cash, expected versus counted cash, and the variance between them. The `daily_cash` table has **0 rows**, so the feature was never used in production.

## 2. Screens and routes

- **Route:** `/daily-cash`, plus its sidebar and staff-access entries.
- **Access:** staff can open it by URL even when the sidebar hides it.

## 3. Code

- **Page:** `src/pages/DailyCash.jsx`.
- **Dashboard:**
  - `Dashboard.jsx:141-150,174,48-49,201-202` fetches `daily_cash`, but **no dashboard card reads it**.
- **Data processing:**
  - `processData.js:247-268,274,284,347-349` (`processCashData` / `cashVariance` / `expectedCash`)
  - its test, `processData.test.js:134-174`

## 4. Database

- **Table:** `daily_cash`, with 0 rows and 14 columns.
- **Foreign key:** `verified_by` → `auth.users`.
- **RLS:** the public role can insert, update and view.
- **Not tied to it:** no functions, triggers, enums, cron jobs or realtime.

## 5. Links to features that stay

- **Dashboard:** the dashboard fetch shown above is the only link. Removing it saves one query on every dashboard load.

## 6. Data export

No export needed: the table is empty.

## 7. Removal steps

Removed: `/daily-cash` route and page, sidebar and staff-access entries, the dashboard's `daily_cash` fetch, `processCashData` and its test. Dropped: table `daily_cash`.

Code removed in commit `c4907ce` (branch `feat/phase2-remove-features`). Database: migration `20261206075558_remove_dead_features.sql`, tested on the local stack; **not yet applied to production** (see `../phase2-runbook.md`).
