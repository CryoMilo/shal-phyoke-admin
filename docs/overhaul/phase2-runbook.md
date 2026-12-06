# Phase 2 production runbook: remove the dead features

**When:** after 22:00 Mon–Sat, or any time Sunday (Asia/Bangkok), and only after Damian says go.
**What changes:** the Netlify frontend (PR from `feat/phase2-remove-features`) and one migration, `20261206075558_remove_dead_features.sql`.
**Tested:** local stack. `npm run test:db` passed (pgTAP 54/54, including `removed_features.test.sql`; e2e 18/18). vitest 57/57, lint and build also pass.

The order matters: the frontend goes first. The new code never touches the dropped tables, so it works with the database before and after the migration. The old frontend only reads them on pages that are being removed, plus the dashboard's daily-cash read, which only logs an error if it fails.

| # | Step | Who | Check |
|---|---|---|---|
| 1 | Re-export the bonus tables, because bonus was still written to on 2026-12-06. Then dump everything this migration drops: `supabase db dump --linked --data-only -f exports/<date>-phase2/data.sql` plus `--schema public -f .../schema.sql`. | Claude | The files exist and `employee_bonus_log` has ≥ 65 rows. |
| 2 | Drift check: the objects listed in the migration exist on production, and no kept table has a foreign key into them (the queries are in LOG.md, 2026-12-06 Phase 2). | Claude | Same result as on the local stack. |
| 3 | Merge the PR. Netlify deploys. | Damian | The production bundle has no `daily_cash` or `order_requests` string. Orders, Dashboard and Employees load. |
| 4 | `supabase db push --dry-run` lists exactly one migration; then `supabase db push`. | Claude | The 17 tables, 7 functions and 2 enums are gone; `employee_absences`, `orders`, `print_jobs` and `menu_items` are untouched. 0 pending `print_jobs`. |
| 5 | Supabase dashboard → Storage → `payment-slips`: delete the 4 files, then the bucket. | Damian | The bucket is gone. |
| 6 | Smoke test: place one order (ticket prints, `print_jobs` row `done`), record an absence, open the dashboard. | Damian | All work. |

## Rollback

- **Frontend:** Netlify → publish the previous deploy.
- **Database:** restore the dropped objects from the step 1 dump: their DDL is in `schema.sql`, their rows in `data.sql`. The `step2-rollback.sql` script **no longer applies once this migration is live**, because it recreates policies on these tables. If Step 2 ever needs rolling back, restore these tables first.

## Not in this phase

- Untouched by this migration: `orders.session_token`, `orders.order_source` and `menu_items.requires_stock_check`. Also the unused enums `serve_type` and `menu_tags`, which go with the Phase 3 status work.
- `app_settings.sidebar_permissions` on production still lists the removed paths. This is harmless: there are no routes or menu items for them now. Saving Staff access keeps them in the list. Clear them out in the Phase 4/5 navigation work.
- Realtime fix 1 (removing `DeliveryNotificationListener`) ships with this PR. Fix 7 (the request and inventory channels) is done by the same code removal. Fix 4 (disconnect when hidden) is not done yet.
