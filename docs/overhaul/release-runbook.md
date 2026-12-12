# Release runbook: the overhaul goes live

Rehearsed on 2026-12-13 on a copy of production (schema and data dumped read-only, restored locally at production's version, then every pending migration). Older notes: `phase3-runbook.md` (stages 1–3), LOG.md (order status link).

## When

**Sunday 20 Dec 2026, from about 22:00 Asia/Bangkok, one window, only on Damian's go.**

Why Sunday: production is at `20261206075558`, so 26 migrations go out together, Phase 3's stage 3 lockdown among them. It refuses to run if any order was written the old way in the last 24 hours. The shop is closed on Sunday, so by Sunday night Saturday's last order is over 24 hours old and everything goes in one push. On another night the push stops at stage 3 and the rest waits a day, and the new frontend can't go out without it.

Gate check (read-only), right before the push. It must return 0:

```sql
select count(*) from orders where order_items <> '[]' and updated_at > now() - interval '24 hours';
```

## Before (Claude, read-only)

1. Dump production: `D=exports/2026-12-20-release; mkdir -p $D && supabase db dump --linked -f $D/schema.sql && supabase db dump --linked --data-only -f $D/data.sql`. This is the only copy of what stage 3 drops (`monthly_sales`, the JSON columns).
2. Monthly sales hard copy: `scripts/release/export-monthly-sales.sh $D` writes `$D/monthly_sales_to_2026-11-30.csv` (rehearsal: 26,983 rows, ฿1,814,101). Damian keeps it outside the repo (it holds sales data).
3. Realtime settings in the dashboard allow public channels (the customer status page needs them).

## Steps

| # | Step | Who | Check |
|---|---|---|---|
| 1 | `supabase db push --dry-run` lists the 26 migrations `20261206104739` … `20261213210000`; then `supabase db push`. | Claude | No error. **If it stops at `20261212130000_employees` with "cache lookup failed for type"**, run `supabase db push` again: each migration is its own transaction, and a new session finishes (seen in the rehearsal: a cached plan from earlier migrations in the same session). |
| 2 | Read-only checks. | Claude | Orders without lines = 0. Orders breaking the money rules = 0. Orders whose lines don't add up to the subtotal = 6 (the 6 known from phase 3). Trips before 1 Dec = 0. Paid orders without `paid_at` = 0. |
| 3 | Vault and secrets for the photo purge: `select vault.create_secret('https://<ref>.supabase.co','project_url'); select vault.create_secret('<random>','purge_proofs_secret');` then `supabase secrets set PURGE_PROOFS_SECRET=<same random>`. | Claude, Damian's OK | Both secrets listed. |
| 4 | `supabase functions deploy purge-proofs staff-accounts staff-login` | Claude | All three deployed. |
| 5 | Security advisors. | Claude | Nothing new above the known list. |
| 6 | Merge `develop` into `main`: Netlify deploys. | Damian | The deploy is green; `version.json` is served. |
| 7 | Reload every shop device. | Damian | Each shows the new login. |
| 8 | Shop laptop (print-bridge): merge `feat/cash-slips` into `main` on GitHub, then on the laptop `git pull` and `pm2 restart all`. | Damian | `pm2 logs` shows "Bridge connected". |
| 9 | Smoke test: one order with an extra and a combo (ticket prints the dishes), pay, complete; one refund; a close count prints a cash slip; open Overheads and Cash; copy a status link and open it on a phone. | Damian | All work. |

The bridge (step 8) must come after the push (step 1): the new bridge listens to `cash_slips`. If the laptop isn't updated that night, kitchen tickets still print; only the slips wait.

## Data changed by the push (rehearsal results)

- 9 old orders get their discount brought into range so the new money rules hold, with totals unchanged. 8 are free orders (total ฿0) whose discount was above the subtotal. ORD-20260731-010 had a −฿19 discount used as an extra delivery charge; it becomes a ฿39 delivery fee and no discount.
- Trips before 1 Dec 2026 are deleted (rehearsal: 155; 59 remain).
- `monthly_sales` and the JSON order columns are dropped (kept in the step "Before" dump and the CSV).

## Rollback

- Frontend: Netlify → publish the previous deploy. Only safe before step 1's push; after it, the old page doesn't match the database, so roll forward instead.
- Database: no rollback; each migration is its own transaction, so a failed one leaves the earlier ones in place and nothing half-done. The step "Before" dump is the restore point.
- Print-bridge: on the laptop `git checkout <previous commit>` and `pm2 restart all`.
