# Additional income (removed 2026-12-06)

Decision (Damian, 2026-12-06): remove it.

## 1. Purpose

Recorded income outside POS sales: categories dine_in, takeaway, delivery, subscription and other. It fed the daily cash reconciliation (expected cash).

**Live data:** 0 rows. The feature was never used.

## 2. Screens and routes

There is no separate page. The only reader is `DailyCash.jsx`, which is also being removed.

## 3. Code

- `src/pages/DailyCash.jsx:28,125-158` reads `additional_income` and adds it to expected cash.
- Nothing else references it. It goes away together with daily cash.

## 4. Database

**Table `additional_income`** (0 rows):
- Columns: `id`, `date`, `category` (enum `income_category`), `description`, `amount`, `payment_method` (enum `payment_method`, default `cash`), `notes`, `recorded_by`, `created_at`.
- Foreign key: `recorded_by` → `auth.users`.
- RLS: "Only admins can manage additional income" (ALL) and "Only admins can view additional income" (SELECT), both for the public role.

**Enum `income_category`:** dine_in, takeaway, delivery, subscription, other. Only this table uses it, so drop it as well.

**Not affected:** `payment_method` is shared and stays.

**None:** functions, triggers, cron jobs and realtime.

## 5. Links to features that stay

None.

## 6. Data export

None needed: the table is empty.

## 7. Removal steps

Page code went with daily cash. Dropped: table `additional_income` and enum `income_category`.

Code removed in commit `c4907ce` (branch `feat/phase2-remove-features`). Database: migration `20261206075558_remove_dead_features.sql`, tested on the local stack; **not yet applied to production** (see `../phase2-runbook.md`).
