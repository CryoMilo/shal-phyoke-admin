# Phase 3 production runbook

Plan: `phase3-plan.md`. Design: `phase3-design.md`.

**When:** after 22:00 Mon–Sat, or any time Sunday (Asia/Bangkok), and only after Damian says go. Each stage has its own go.

## Stage 1: quick fixes

**What changes:** 5 migrations, plus small frontend label changes (refunds shown from `payment_status`). No `print_jobs` column changes.

| Migration | What |
|---|---|
| `20261206104739_stage1_order_numbers` | Per-day counter `order_counters`; `set_order_number()` uses the Bangkok date; unique index on `order_number` from the moment it runs. |
| `20261206104813_stage1_status_values` | Adds `payment_status 'refunded'` and `pos_order_status 'out_for_delivery'`. |
| `20261206104815_stage1_status_data` | 193 refunded orders → `cancelled` + `refunded`; 145 `'unpaid'` methods → null. Normaliser trigger maps old-page writes the same way. `delivery_fee` / `created_at` / `updated_at` not null; `updated_at` maintained. |
| `20261206104923_stage1_order_triggers` | Customer sync and recalculation only when customer fields or status change. Drops the unused broadcast trigger. |
| `20261206105500_stage1_review_cleanups` | Pending-job partial indexes, drop `menu_items_with_extras`, pinned search paths, revokes, index tidy, `numeric(10,2)`, `updated_at` triggers. |

**Tested:** local stack. `npm run test:db` passed: pgTAP (`order_numbers` 8, `order_status` 9, `order_triggers` 5, `review_cleanups` 25, plus the existing files) and the 18 account e2e checks. vitest 62/62, lint passes.

**Old pages keep working:** they still write `'unpaid'` / `'refunded'`, and the normaliser maps those.

**The frontend must ship after the push, never before.** It writes `payment_status = 'refunded'`, which production only accepts once `stage1_status_values` has run. On 2026-12-06 the stage 1 frontend was merged first; refunds would have failed, so it was reverted (PR #12) and now lives on `develop`.

| # | Step | Who | Check |
|---|---|---|---|
| 1 | Dump: `supabase db dump --linked --data-only -f exports/<date>-phase3-s1/data.sql` and `--schema public -f …/schema.sql`. | Claude | Files exist. |
| 2 | Drift check (read-only): `set_order_number`, the two customer triggers, `orders_broadcast_trigger`, `menu_items_with_extras` and the 5 dropped indexes exist on production; no orders with a payment combination the new CHECKs refuse (checked 2026-12-06: none). | Claude | Same as local. |
| 3 | `supabase db push --dry-run` lists exactly the 5 migrations; then `supabase db push`. | Claude | No error. `select count(*) from orders where pos_order_status = 'refunded' or payment_method = 'unpaid'` = 0. |
| 4 | Merge the stage 1 PR. Netlify deploys. | Damian | History "Refunded" filter shows the refunded orders; dashboard refunded count unchanged for a past day. |
| 5 | Security advisors on production. | Claude | No `function_search_path_mutable` for the 6 functions; no `security_definer_view`. |
| 6 | Smoke test: place one order. | Damian | Ticket prints with today's number continuing the sequence (not `-010` again). |
| 7 | Dashboard → Auth → turn on leaked-password protection. | Damian | On. |

**Rollback:**
- Frontend: Netlify → publish the previous deploy.
- Database: each migration is small. Reverse in this order: re-create the old triggers (definitions in `20261205000000_remote_baseline.sql`), drop `orders_normalize_status`, drop the two CHECKs, restore the old `set_order_number()` body. Keep the data mapping: an old frontend shows a refunded order as cancelled, and nothing is lost.
- Not tested live: the print-bridge itself (no bridge dependencies on the dev Mac). Stage 1 doesn't change any `print_jobs` column or value apart from the order number, so step 6's real ticket is the check.

## Stage 2: lines, functions, new frontend

### Damian to confirm before the push: categories for archived and combo items

The 15 `Discontinued` items are archived and get back the category they sold most under, else `Rice` (read from production 2026-12-06):

| Item | New category | Times sold |
|---|---|---|
| Beef fried | Extra | 118 |
| Dumplings in thick gravy | Noodles | 19 |
| Fatty (Omelette) | Rice (never sold) | 0 |
| Fatty Rice (Pork Intestines Curry) | Rice | 22 |
| Fired beans | Extra | 1 |
| Fired snack | Extra | 1 |
| Fried rice + pork innards | Rice | 82 |
| Fried spring rolls | Snack | 48 |
| Fried vermicelli | Noodles | 81 |
| Giant chicken | Extra | 26 |
| Peanut (Topping) | Rice (never sold; probably should be Extra) | 0 |
| Phat Tee Beef | Rice | 922 |
| Pork | Extra | 12 |
| Rice vermicelli + pork innards | Noodles | 107 |
| Thick chicken noodle soup | Noodles | 92 |

The 4 combos leave the `Combo` category for their first member's category, and the menu shows them in their own combo group: SET A → Noodles, SET B → Rice, SET C → Rice, set D → Noodles.

### History backfill: expected reconciliation

The backfill migration raises a notice listing orders whose lines don't add up to their stored subtotal, and fails if there are more than 6. Read-only dry run on production, 2026-12-06: exactly these 6 (they already didn't match their own items):

`cd899297-cacc-4f33-b41c-6a93c7d5f441`, `e7d50526-d24b-48e3-a158-5f8d7f90164f`, `65b51981-9503-4929-a3ea-c6c4940e4a0b`, `bb949cd3-574c-4020-b80f-0f409a97e18d`, `00fc9c4d-2766-4b66-bed6-bc34188fe25e`, `7aa0c1e4-04a0-4993-a38e-ecc1ad728b7c`.

Same dry run: 3,375 item lines get an "Unrecorded extra" line; 7 lines point at 2 deleted menu items, which get archived placeholders; no negative or missing prices.

### Old-page compatibility check (local, 2026-12-06)

The stage 1 frontend (`feat/phase3-stage1`, what the shop runs before the stage 2 deploy) ran against the stage 2 local database, beside the new frontend.

| Step (old page) | Result |
|---|---|
| Place a takeaway order with an extra (฿40 + ฿9) | **Failed first**: "permission denied for function order_lines_from_legacy". The sync trigger ran as the signed-in user. Fixed: `orders_sync_legacy_lines` is now `security definer`; pgTAP `backfill.test.sql` places and edits an old-style order as a POS device. After the fix: 1 order, 1 ticket, lines = item ฿40 (with its note) + unrecorded extra ฿9. |
| Edit an order | The old page has no edit entry point; the device edit path is covered by the pgTAP test (lines rewritten). |
| Pay cash, complete | `completed`/`paid`; the new dashboard and `sales_by_item` count it (item 1, extra 1, ฿49). |
| Refund a paid order placed by the new page | `cancelled`/`refunded`; not in `sales_by_item`. The new page's Active list dropped it live. |

Side by side:

- **New page sees old-page writes live** (the `shop:orders` broadcast fires on every orders write).
- **Old page does not update live, before or after stage 2.** Its `postgres_changes` channel can join before supabase-js has attached the user's token, so the subscription is stored as `anon`. Since Phase 2, `anon` can't read `orders`, so no change is delivered. A manual Refresh works. Production showed the same thing on 2026-12-06 (one `orders` subscription, `anon`, since 18:37). The new frontend calls `realtime.setAuth()` before subscribing.
- The old page shows orders made by `create_order` with no item list (it reads the empty JSON), and the modal's subtotal can be wrong for them. Cosmetic; it ends when the page reloads onto the stage 2 frontend.

So at the stage 2 deploy: reload every shop device right away (old pages have no "new version" banner).


## Shipping order (from 2026-12-06: `develop` holds the overhaul, `main` stays what production runs)

1. Stage 1 database push.
2. Stage 2 database push (below).
3. Merge `develop` into `main`: Netlify deploys the stage 2 frontend. Reload every shop device.
4. Stage 3 database push, only once every device runs the stage 2 frontend.

**Steps 1–3 go in one shop-closed window, ending with every device reloaded** (final review, 2026-12-06). Production's tablets run `main`, the page from before stage 1 (stage 1 was reverted there). On a stage 1 database that page prints unpaid orders as "Payment: Cash" (the normaliser turns `unpaid` into null and print-bridge prints null as Cash), and its dashboard and history lose refunds (they look for `pos_order_status = 'refunded'`). Neither can happen if no old page writes to the database between step 1 and the reload in step 3. If the window runs out after step 1 or 2, tell the staff that tonight's tickets may say Cash for unpaid orders and that the old dashboard won't show refunds.

The stage 3 gate (no JSON written to orders for 24 h) also trips on new-frontend writes to old JSON orders, such as "Reset all trips" or finishing an order an old page opened. That only delays stage 3 by a day.

Every database step needs Damian's go, in a shop-closed window. Before step 1, rehearse steps 1, 2 and 4 on a local copy of production data (`supabase db dump --linked`, restore into the local stack at production's migration, then `supabase migration up`).

## Stage 2 push

**Before:**
- Dump: `supabase db dump --linked --data-only -f exports/<date>-phase3-s2/data.sql` and `--schema public -f …/schema.sql`.
- Damian confirms the archived-items category table above.
- Stage 1 is on production.

**Order:** database first. The new tables and functions don't break the stage 1 frontend, and the sync trigger turns its JSON writes into lines (checked locally, see the compatibility check). Then the frontend (shipping order, step 3).

| # | Step | Who | Check |
|---|---|---|---|
| 1 | `supabase db push --dry-run` lists exactly `20261206110000`–`20261206110700` (9 migrations); then `supabase db push`. | Claude | The backfill notice lists exactly the 6 known orders above; no error. |
| 2 | Read-only checks. | Claude | Every order with JSON items has lines; `select count(*) from orders o where o.order_items <> '[]' and not exists (select 1 from order_lines l where l.order_id = o.id)` = 0. `sales_by_item('2026-12-05','2026-12-05')` gross total matches that day's completed orders' subtotal, apart from the 6 known orders. |
| 3 | Security advisors. | Claude | No new warnings for the stage 2 functions or the `sales_lines` view. |
| 4 | Merge `develop` into `main` (shipping order, step 3); reload every device. | Damian | The "new version" banner exists from now on. |
| 5 | Smoke test: one order with an extra; pay; complete; one refund. | Damian | The ticket prints with the extra first in its note; the dashboard counts the order; the refund leaves sales. |

**Rollback:**
- Frontend: Netlify → publish the previous deploy. The database stays compatible with the stage 1 frontend.
- Database: not needed for a frontend problem. If a migration itself fails, `db push` stops at that migration; each runs in its own transaction.

## Stage 3 push (shipping order, step 4)

**Gate:** every shop device runs the stage 2 frontend (reloaded after the develop → main deploy), and no order was written the old way in 24 h: `select count(*) from orders where order_items <> '[]' and updated_at > now() - interval '24 hours'` = 0. The lockdown migration checks this itself and refuses to run otherwise.

**Before:**
- Dump what stage 3 drops: `supabase db dump --linked --data-only -f exports/<date>-phase3-s3/data.sql` (includes `monthly_sales` and the JSON columns) and `--schema public -f …/schema.sql`.

| # | Step | Who | Check |
|---|---|---|---|
| 1 | `supabase db push --dry-run` lists exactly `20261206120000_stage3_lockdown` and `20261206120100_stage3_enums`; then `supabase db push`. | Claude | No error. The enums migration stops if any order still has `preparing`/`ready`/`refunded` or any item `Discontinued`/`Other`/`Combo` (none on 2026-12-06). |
| 2 | Security advisors. | Claude | No new warnings. |
| 3 | Smoke test: one order end to end (ticket prints), the dashboard for yesterday, History "Load more", and one trip. | Damian | All work; the Active list still updates live (it uses the `shop:orders` broadcast, not the publication). |

**No frontend step:** the frontend shipped in step 3 already works on the stage 3 schema (it no longer touches the dropped columns).

**Rollback:** the frontend needs none. The database can't be rolled back without the dump: the dropped columns' data is only in `exports/<date>-phase3-s3/`. Re-adding them is only needed if an old page must run again, which stage 3's gate rules out.
