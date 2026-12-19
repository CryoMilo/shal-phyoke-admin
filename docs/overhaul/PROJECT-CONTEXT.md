# Project context (read this, not the logs)

Compact state of the Shal Phyoke POS overhaul. Claude reads only this file at the start. `CONVERSATION.md` and `LOG.md` are write-only logs: append after every run, never read them unless Damian asks. Update this file after every run too: change the facts that changed, keep it short. Last updated 2026-12-19.

## Product
- Shal Phyoke: a Burmese restaurant in a Bangkok market. A production POS plus admin app, built by Damian (owner, admin). Staff use their own Android phones; admins use iPhones. No dedicated till device. Shared tablets get device accounts.
- Frontend: React 19, Vite 7, TanStack Router + TanStack Query, Zustand (cart only), Tailwind 4 + daisyUI 5 (`shal` theme, bumblebee colours), vaul sheets, Vitest. Netlify (`main` deploys production).
- Backend: Supabase Pro, ref `wazdjgkqktpujssfnsht`, Postgres 17, ap-southeast-1. Edge functions: staff-login, staff-accounts, purge-proofs, telegram.
- print-bridge (`/Users/damianaung/Code/print-bridge`): Node + pm2 on the shop's Windows laptop. Prints `print_jobs` (kitchen tickets), `cash_slips` and `cancel_tickets` over USB. Live branch: feat/cash-slips. Its tracked `.env` (service key) is still to fix.
- Customer status page `/track/<token>` (separate Vite input, `src/track/`, my/en/th).
- PRODUCT.md holds product truth for Impeccable.

## Standing rules (Damian)
- Production changes (migrations, Auth, function deploys, DB-dependent Netlify deploys): only after 22:00 Mon–Sat or any time Sunday (Bangkok), and only with his explicit go. No production DB change without his OK.
- No paid Supabase branches. Test on the local stack (`supabase start`, `supabase db reset`). Rehearse risky pushes on a read-only production dump restored locally.
- PRs go into `develop` only. develop → main only when he says so (the exception was hotfixes he asked for).
- Roles come from JWT `app_metadata` (`jwt_role()`, `is_admin()`), never `user_metadata`.
- Anything touching `print_jobs` columns or `src/services/printerService.js`: check the bridge first.
- Every page redesign: its own brainstorm → Impeccable mockup (editable, phone + desktop) → his approval → build exactly the mockup. Propose changes, never slip them in.
- After several pages are locked, build them all on his go without questions; list my calls at the end.
- No browser/Playwright checks; he checks by hand. Never use Fable. Final whole-branch review (Opus) only after he approves.
- Never say "rider": any employee can deliver. Soft red text (theme error) is OK; harsh reds aren't. Desktop pages are full width. No nested dialogs.
- Keep turns lean (he's short on tokens). Use `grep -E` for alternation (macOS BSD grep). Never print secrets; bot tokens live in gitignored `supabase/functions/.env` and production function secrets.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## How work runs
- superpowers: brainstorming → design doc `docs/overhaul/<date>-<topic>-design.md` → plan `<date>-<topic>-plan.md` → he picks Native (I build inline, ledger in gitignored `.superpowers/sdd/<plan>/progress.md`, deleted when done) → final review → PR into develop.
- Mockups: `docs/overhaul/assets/*.html`. The saved Overheads pace + Coming up cards: `assets/dashboard-pace-and-coming-up.png`.
- Other reference docs (read only when relevant): `2026-12-05-codebase-map.md`, `2026-12-06-database-review.md`, `release-runbook.md`, `print-bridge-combo-notes.md`, `removed-features/`, `legacy-ui.md` (tags `legacy-ui-2026-12-08`, `legacy-shell-2026-12-08`).
- All Supabase access is in `src/api/` (enforced by ESLint). Queries in `src/queries/`. UI kit in `src/components/ui/` (Sheet, PickerSheet, DateField, TimeField, Segmented, FilterGroups, SearchFilterBar, Field size sm). `TopBarAction` portals into the top bar. `useMediaQuery(WIDE)` = 768px. `formatBaht` in `src/utils/money.js`.
- Tests: pgTAP in `supabase/tests/database/` (use `pg_temp.as_app('{"role":"admin"}')`, test rows clear themselves inside the transaction), e2e `*.e2e.mjs` via `npm run test:db`, vitest (component tests need `// @vitest-environment jsdom` + `cleanup`). Pre-commit hook runs lint + tests. Last counts: vitest 648, pgTAP ~549 (all pass).
- Local stack: `seed.sql` (2 test logins, real menu) + `seed_demo.sql` (orders of 11–12 Dec shifted to the 2 days before each reset). After `db reset`, recreate vault secrets `project_url` and `telegram_secret` from the local .env.
- Global `h1 { 3.2em }` in index.css: new code avoids bare h1.

## Data model (key facts)
- Orders: `orders` + `order_lines` (items, extras, combo members as lines), `create_order` / `update_order_lines` / `pay_order` / `complete_order` / `cancel_order` RPCs. `order_counters` for numbers `ORD-YYYYMMDD-NNN`. `created_by` set from `auth.uid()` by trigger. `paid_at`, `ready_at`, `out_for_delivery_at`, `delivered_at`, `closed_at`. `sales_lines` view and `sales_by_item` RPC replaced `monthly_sales` (dropped; CSV to 30 Nov kept).
- Statuses include ready and out for delivery; `mark_delivered`; undo via `undo_order_status`. Only admins complete deliveries. Combine orders (admins only, takeaway/delivery): `combine_orders` / `uncombine_order`.
- Combos: steps with options (`combo_steps`). Menu items are archived (`archived_at`), never deleted.
- Cash: `cash_records` (counts by note, blind for staff), a fixed change bag checked separately, drawer = cash sales − refunds − drawer expenses, coin margin, `cash_undos`, admin fix. Staff refunds need a reason + photo (refund-photos bucket, 60 days).
- Overheads: `overhead_lines` / `overhead_records` (sectors Groceries, Salaries, Bills; estimates carry forward; "on pace" = paid only). Employees: admin + own row, `staff_directory()` for POS, payslips (`mark_payslip_paid` deletes that month's trips up to the last save), time off, documents, advances.
- Settings in `app_settings`: `sidebar_permissions` (incl. `openingDays`), `telegram` (admin only), `dispatch_message`.
- Telegram: four bots (Latte Bolt, Cocoa in-house, Mint money, Wobble printer/late), groups "Shal Phyoke Admins" and "Shal Phyoke". DB triggers + cron call the `telegram` function via pg_net. Templates in `supabase/functions/telegram/templates.ts`. `telegram_scheduled` for scheduled messages.
- `dashboard_day(p_day, p_now)`: admin-only JSON read for the Dashboard.

## Production state
- Live: everything through PR #44 (released 14–16 Dec) plus `20261217100000_telegram_scheduled`. Telegram alerts live.
- Merged into develop, NOT on production yet:
  - Settings/Telegram batch (PR #47): migration `20261219100000_settings_telegram`, redeploy the telegram function, then the app.
  - Dashboard (PR #48): migration `20261220100000_dashboard`, then the app.
  - Both need develop → main plus migrations first, in the window, with his go.
- Known: the 44 menu photos are broken in production (files gone); they need re-uploading.

## Page status
- Done in develop: app shell, login (card), POS New Order, Active orders, History, Quick notes, Menu (dishes + combos), Customers, Daily expenses, Employees, Cash + Count cash, Overheads, Settings, Dashboard.
- Not yet redesigned: anything still in `legacy-ui.md` that isn't listed above. Deferred print items: logo on tickets, Thai/Myanmar/English on tickets.

## Deferred / backlog
- Dashboard minors: "rough" can show on day 8; hour chart has no empty state; 0% shows as up; late rows open the Orders list; sales before 9:00 hide "No sales yet"; Coming up keys can repeat; no index on `orders.closed_at`; "usual" counts closed days as ฿0. Past-day spend still counts payslips paid later (no paid date).
- Telegram later: ride-cost-over-fee warning (Wobble), Mint expense bot via webhook, `/today` and `/cash`, out-of-stock alerts.
- Messenger later: Delivered message with photo; a Gemini order chatbot with Cocoa as order manager.
- Other: staff language switch (English/Burmese), receipt photos for drawer expenses, print-bridge `.env` untracking.
