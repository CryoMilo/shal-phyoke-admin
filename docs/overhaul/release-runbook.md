# Release runbook: the overhaul goes live

Rehearsed on 2026-12-14 on a fresh copy of production (schema and data dumped read-only, restored locally at production's version, then all 30 pending migrations), once as on a closed day and once as on a weekday night with orders written an hour before the push. The print-bridge was run against the local stack with its fake printer: the kitchen ticket, the ORDER CANCEL ticket and the cash slip each printed once. Older notes: `phase3-runbook.md` (stages 1–3), LOG.md.

## When

**Tuesday 15 Dec 2026, after 22:00 Asia/Bangkok (shop closed), one window, only on Damian's go.**

Production is at `20261206075558`, so 30 migrations go out together (`20261206104739` … `20261213250000`). Stage 3's lockdown refuses to run if the old app wrote an order in the **last 15 minutes** (it was 24 hours, which only a Sunday could pass). So: close the app on every shop device first, then wait 15 minutes after the last order before the push.

Gate checks (read-only), right before the push. Each must return 0:

```sql
-- stage 3's own gate: no order written by the old app in 15 minutes
select count(*) from orders where order_items <> '[]' and updated_at > now() - interval '15 minutes';
-- orders the push would trip on (money rules), apart from the two patterns stage 3 fixes itself
select count(*) from orders
where not (discount_amount < 0 or (total_amount = 0 and discount_amount > subtotal))
  and (not (discount_amount between 0 and subtotal) or total_amount <> subtotal - discount_amount + coalesce(delivery_fee, 0));
-- stage 1's payment rule (unpaid ⇔ no method), after its own clean-up
select count(*) from orders
where ((case when pos_order_status::text = 'refunded' then 'refunded' else payment_status::text end) = 'unpaid')
   <> (nullif(payment_method::text, 'unpaid') is null);
```

A non-zero count means a new kind of old order: stop and fix it in a migration first. Tuesday's orders aren't in the 14 Dec copy, so the rehearsal on the night's dump (Before, step 4) is what covers them.

## During the day (Damian)

- Merge PR #35 (`fix/release-review`) and then the `feat/cash-count` PR into `develop`. Don't merge into `main` yet: that deploys.
- Show the staff on the local app (`supabase db reset` loads two real days of orders with made-up staff, customers, counts and expenses; see LOG.md).

## Before (Claude, read-only, from 22:00)

1. Dump production: `D=exports/2026-12-15-release; mkdir -p $D && supabase db dump --linked -f $D/schema.sql && supabase db dump --linked --role-only -f $D/roles.sql && supabase db dump --linked --data-only --use-copy -f $D/data.sql`. This is the only copy of what stage 3 drops (`monthly_sales`, the JSON columns).
2. Monthly sales hard copy: `scripts/release/export-monthly-sales.sh $D` writes `$D/monthly_sales_to_2026-11-30.csv` (rehearsal: 26,983 rows, ฿1,814,101). Damian keeps it outside the repo (it holds sales data).
3. Realtime settings in the dashboard allow public channels (the customer status page needs them).
4. Rehearse on tonight's dump (about 10 minutes): restore it locally at production's version, `supabase migration up --local` (twice if it stops at the employees migration), then step 2's checks. Afterwards `supabase db reset` puts the demo data back.

## Steps

| # | Step | Who | Check |
|---|---|---|---|
| 1 | `supabase db push --dry-run` lists the 31 migrations `20261206104739` … `20261214100000`; then `supabase db push`. | Claude | No error. **If it stops at `20261212130000_employees` with "cache lookup failed for type"**, run `supabase db push` again: each migration is its own transaction, and a new session finishes (seen in the rehearsal: a cached plan from earlier migrations in the same session). |
| 2 | Read-only checks. | Claude | Orders without lines = 0. Orders breaking the money rules = 0. Orders whose lines don't add up to the subtotal = 6 (the 6 known from phase 3). Trips before 1 Dec = 0. Paid orders without `paid_at` = 0. Bucket `refund-photos` exists and is private; `cash_settings` = bag ฿2,200, coin margin ฿100, small notes ฿1,000. |
| 3 | Vault and secrets for the photo purge: `select vault.create_secret('https://<ref>.supabase.co','project_url'); select vault.create_secret('<random>','purge_proofs_secret');` then `supabase secrets set PURGE_PROOFS_SECRET=<same random>`. | Claude, Damian's OK | Both secrets listed. |
| 4 | `supabase functions deploy purge-proofs staff-accounts staff-login` (purge-proofs now also removes refund photos after 60 days) | Claude | All three deployed. |
| 5 | Security advisors. | Claude | Nothing new above the known list. |
| 5b | If the app's first calls fail with "cache lookup failed" (stale plans in API connections opened before the push), restart the API: Dashboard → Project Settings → Restart project. | Claude | Calls work. |
| 6 | Merge `develop` into `main` (after #35 and the cash-count PR are in `develop`): Netlify deploys. | Damian | The deploy is green; `version.json` is served. |
| 7 | Reload every shop device. | Damian | Each shows the new login. |
| 7b | Sign-ins (production has none today, only the 2 admin logins): on Employees, "Create PIN account" for each of the 7 active employees (the starting PIN is their birthday DDMMYY, or a PIN you set; they change it on first sign-in), and on Settings a device account for each shared tablet (POS, plus Menu if it edits the menu). Sign each device in. | Damian | Each device and each staff member can sign in; a staff account opens POS and Count cash. |
| 8 | Shop laptop (print-bridge): merge `feat/cash-slips` into `main` on GitHub, then on the laptop `git pull` and `pm2 restart all`. No `npm install`: its packages didn't change. If this was done on Monday night, still run `pm2 restart all` after the push. | Damian | `pm2 logs` shows "Bridge connected — waiting for" each of `print_jobs`, `cash_slips` and `cancel_tickets`, and no "Drain error". |
| 9 | Smoke test: one order with an extra and a combo (ticket prints the dishes), pay, complete; a staff refund with a reason and a photo (one ORDER CANCEL ticket prints); on Count cash, an opening count and a close by note (one cash slip prints), then Undo it and count again (the undone count shows in the Cash page's activity); as admin, Fix count on that close (a new slip prints); on Cash, the session shows the drawer and bag, then Count the bag; a Coins expense shows as "Coins bought"; open Overheads; copy a status link and open it on a phone. | Damian | All work. |

The bridge can be updated before the push: kitchen tickets print while `cash_slips` and `cancel_tickets` don't exist yet (tested locally on 14 Dec with the tables hidden). It doesn't notice those tables appearing, so it needs `pm2 restart all` after the push; the restart prints any slip or cancel ticket that was waiting. If the laptop isn't updated at all, kitchen tickets still print; only the cash slips and cancel tickets wait (cancel tickets older than 20 minutes are skipped).

## Data changed by the push (rehearsal results)

- 9 old orders get their discount brought into range so the new money rules hold, with totals unchanged. 8 are free orders (total ฿0) whose discount was above the subtotal. ORD-20260731-010 had a −฿19 discount used as an extra delivery charge; it becomes a ฿39 delivery fee and no discount.
- Trips before 1 Dec 2026 are deleted (rehearsal: 155; 59 remain).
- `monthly_sales` and the JSON order columns are dropped (kept in the step "Before" dump and the CSV).

## Rollback

- Frontend: Netlify → publish the previous deploy. Only safe before step 1's push; after it, the old page doesn't match the database, so roll forward instead.
- Database: no rollback; each migration is its own transaction, so a failed one leaves the earlier ones in place and nothing half-done. The step "Before" dump is the restore point.
- Print-bridge: on the laptop `git checkout <previous commit>` and `pm2 restart all`.

## Order page (feat/order-page)

Shop closed (after 22:00 Mon–Sat or Sunday) and with Damian's go only.

1. Push the three migrations: `20261223100000_stock_counts.sql`, `20261223100100_order_page.sql`, `20261223100200_order_cancel.sql` (rehearsed on the local stack: 674 database tests pass; whole flow by curl, cart → count → hold → place → slip → notes → Paid).
2. Check the `menu_items` bucket accepts `image/webp` (menu photos now upload as WebP).
3. Deploy `messenger` with secret `ORDER_PAGE_URL` = the order site's address (no trailing slash).
4. New Netlify site from this repo: no Base or Package directory (scripts/order-site.mjs writes its redirects by SITE_NAME); env `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ADMIN_URL` (the admin site, for Track). Then redeploy the admin site (POS counts, Settings).
5. Damian uploads `popular.webp` and `cat-<category>.webp` (rice, noodles, salad, snack, extra, drink) to the public `order-page` bucket; until then the cards show a warm placeholder.
6. Pillow's mode stays `gemini` until Damian flips Settings › Pillow › Orders by to "Order page button".
7. Rollback: flip the mode back to `gemini`; the page and its tables can stay.
8. Tell the admins: two customers can both pay for the last of a counted item (only unknown counts get a hold). The second slip in Telegram then carries an "Over stock" line: read it before tapping Paid.
9. Tell the admins: slips now have only ✅ Paid and ❌ Cancel. Cancel asks "Why is this order cancelled?": reply to that message (only the admin who tapped Cancel), then Yes / No / No Reason. The customer gets the reason. A customer can have 2 unfinished page orders; a second waits until the first is Paid or cancelled.

## Order requests (feat/order-requests)

Shop closed (after 22:00 Mon–Sat or Sunday) and with Damian's go only. Needs PR #73 (sold-out cart) merged first; this branch already contains it.

1. Before the push (read-only): `select count(*) from bot_orders where source = 'page' and status in ('stock_wait', 'fee_wait');` must be 0. If not, cancel those drafts by hand with Damian's OK (the status check still allows the old values, so the push itself can't fail on them).
2. Push `20261224100000_order_requests.sql` (it also starts the clock for page orders already in pay_wait / slip_wait; rehearsed locally: 695 database tests pass; `requests.sh` covers place → count → hand-over → fee → approve → slip → Confirm payment / cancel / 10-min ask / 15-min auto-cancel / 30-min expiry).
3. Deploy `messenger` (POS routes `/pos/*`, request clock, Telegram notices only).
4. Merge to main: both Netlify sites rebuild (admin: Order requests page, Stock Check section, Pillow switch; order site: one wait, the order locked once sent with one special request, Cancel, no COD).
5. print-bridge: merge `feat/stock-check-sound` (placeholder sound = the phone clip), then on the shop laptop `git pull` and `pm2 restart all`.
6. Tell staff: a black "Stock Check Request" box at the top of Active orders means count the listed dishes and Send; the first phone wins. Tell admins: app orders now live in Order requests (orange = approve, violet = slip to check, blue = waiting for the customer); Telegram only sends notices, with no buttons.
7. Rollback: Settings › Pillow › Orders by back to "Gemini reads orders", or switch Pillow off. The tables and page can stay.

## Stock check rebuild (feat/stock-check)

**Steps 1–3 and Help check-in step 1 were done 2026-12-25 21:46. The rest is for Damian.**

Shop closed (after 22:00 Mon–Sat or Sunday) and with Damian's go only.

1. `supabase db push --linked`: `20261226100000_stock_moves`, `101000_stock_states`, `102000_stock_reads`, `103000_stock_cleanup`, `104000_merge_customers`, `105000_help_check_in`.
2. Deploy `messenger` right after: the old function and the new database don't fit together.
3. Merge `develop` to `main`; both Netlify sites rebuild.
4. Menu › Shared items: drumsticks "Count this item" and "Cooked again when it runs out"; Giant chicken and dough sticks "Count this item" only. Until then no shared item is counted.
5. Reload the POS on every shop phone and tablet: an old page can't answer stock checks any more.
6. Tell staff: a number replaces Enough / Fewer / None. "Ran out" asks for a cooking time or No more today. "Ready" means count the whole batch, also what is already ordered.
7. Customers: go through "may be the same person" (7 pairs on 2026-12-25). Merging can't be undone.

### Help check-in (same release)

1. After the push, deploy `telegram` and `purge-proofs` (both `--use-api --no-verify-jwt`).
2. Wobble's Approve button. Damian first makes a new token in BotFather (`/revoke`, the old one was printed in a chat), then in his own terminal (nothing is shown or saved):

   ```bash
   read -s "T?New Wobble token: "; W=$(openssl rand -hex 32); supabase secrets set --project-ref wazdjgkqktpujssfnsht WOBBLE_TOKEN="$T" WOBBLE_WEBHOOK_SECRET="$W" && curl -s "https://api.telegram.org/bot$T/setWebhook" -d url=https://wazdjgkqktpujssfnsht.supabase.co/functions/v1/telegram/wobble -d secret_token="$W" -d 'allowed_updates=["callback_query"]'; unset T W
   ```

   It must answer `"ok":true`. Until then the messages arrive without an Approve button; approve in the app.
3. Settings › Staff check-in: stand in the middle of the shop and tap Set here (the circle is now 50 m).
4. Try one Help check-in on a phone: photo, Telegram message, Approve, the photo in Employees › Check-ins.
5. print-bridge `feat/shop-ping` is not needed any more; leave it unmerged.
