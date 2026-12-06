# Removed features (fix item 8)

One file per feature. **Write each file before anything is deleted.** Written 2026-12-06 from the code and the live database. **Removed in Phase 2 (2026-12-06):** code on `feat/phase2-remove-features`, database migration `20261206075558_remove_dead_features.sql` waiting for production (`../phase2-runbook.md`).

| Feature | File | Live data (2026-12-06) | Still in use? |
|---|---|---|---|
| Bonus tracker, penalty and pooling | `bonus.md` | bonus_config: 1 row; employee_bonus_log: 65 rows | **Yes: the newest log entry was written today** |
| Procurement | `procurement.md` | market_list: 19; vendors: 5; procurement_orders: 0 | Lightly (market list only) |
| Inventory management | `inventory.md` | inventory_items: 88 (last added 265 days ago); recipes, audits, prep logs: 0 | No |
| Daily cash | `daily-cash.md` | daily_cash: 0 rows | No (the dashboard still fetches it) |
| Additional income | `additional-income.md` | additional_income: 0 rows | No |
| QR table ordering + delivery portal (admin side, plus database access) | `qr-ordering.md` | order_requests: 0; table_sessions: 2; 9 QR orders | No (planned for the future) |

## Suggested removal order

Delete things that depend on others before the things they depend on.

1. **Daily cash and additional income.** Nothing else depends on them; additional income is read only by the daily cash page.
2. **Bonus.** First decide what happens to the absence "points".
3. **Procurement.** `market_list` and `procurement_order_items` point at `inventory_items` and `vendors`.
4. **Inventory**, together with vendors, measurement units and recipes.
5. **QR ordering:** remove it together with the Phase 1 security work, because dropping the anon policies is part of both.

**Decisions from Damian (2026-12-06):**
- Bonus: remove it entirely.
- Penalty points: drop them. Absences stay as plain records.
- QR ordering: remove it for now and document it for later reuse.

Before dropping any table:
- export its data to CSV and keep the export outside the repo
- write a migration that can be re-applied
- test on a Supabase branch first

## Template for each feature file

1. What it was for, and who used it
2. Screens and routes
3. Code: files, stores, utilities and dependencies
4. Database: tables (with row counts), columns, foreign keys, triggers, functions, RLS policies, enums, cron jobs and realtime
5. Links to features that stay, and how each link is cut
6. Data export: where it went
7. Removal steps and the commits or migrations that did them
