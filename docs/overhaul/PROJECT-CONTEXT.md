# Project context (read this, not the logs)

Compact state of the Shal Phyoke POS overhaul. Claude reads only this file at the start. `CONVERSATION.md` and `LOG.md` are write-only logs: append after every run, never read them unless Damian asks. Update this file after every run too: change the facts that changed, keep it short. Last updated 2026-12-21. **The overhaul is finished (Damian, 2026-12-19); everything is on production.**

## Product
- Shal Phyoke: a Burmese restaurant in a Bangkok market. A production POS plus admin app, built by Damian (owner, admin). Staff use their own Android phones; admins use iPhones. No dedicated till device. Shared tablets get device accounts.
- Frontend: React 19, Vite 7, TanStack Router + TanStack Query, Zustand (cart only), Tailwind 4 + daisyUI 5 (`shal` theme, bumblebee colours), vaul sheets, Vitest. Netlify (`main` deploys production).
- Backend: Supabase Pro, ref `wazdjgkqktpujssfnsht`, Postgres 17, ap-southeast-1. Edge functions: staff-login, staff-accounts, purge-proofs, telegram, messenger (local only so far).
- print-bridge (`/Users/damianaung/Code/print-bridge`): Node + pm2 on the shop's Windows laptop. Prints `print_jobs` (kitchen tickets), `cash_slips` and `cancel_tickets` over USB. Live branch: feat/cash-slips. Its tracked `.env` (service key) is still to fix.
- Customer status page `/track/<token>` (separate Vite input, `src/track/`, my/en/th).
- PRODUCT.md holds product truth for Impeccable.

## Standing rules (Damian)
- Production changes (migrations, Auth, function deploys, DB-dependent Netlify deploys): only after 22:00 Mon–Sat or any time Sunday (Bangkok), and only with his explicit go. No production DB change without his OK.
- No paid Supabase branches. Test on the local stack (`supabase start`, `supabase db reset`). Rehearse risky pushes on a read-only production dump restored locally.
- PRs go into `develop`; develop → main (Netlify production) only with his go, after any migrations are on production.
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
- Everything is live: develop merged into main (PR #50, 816ae0b) on 2026-12-19 23:40 Bangkok, after migrations `20261219100000_settings_telegram` and `20261220100000_dashboard` and the redeployed telegram function. Backup taken before: `exports/2026-12-19-release/`.
- To check: realtime.messages has "anyone can receive/send" policies (not from our migrations, probably the dashboard's public-channels switch for the status page).
- Known: the 44 menu photos are broken in production (files gone); they need re-uploading.

## Page status
- Every page is redesigned and live.

## Dropped (Damian, 2026-12-19)
- Ticket logo and three-language tickets, the old table-bill and payment pop-ups, the Dashboard minors, print-bridge `.env` untracking, and all parked ideas (more Telegram, staff language switch, receipt photos). Bring back only if he asks.

## Messenger bot (new project, started 2026-12-21)
- Goal: a Gemini bot on the Shal Phyoke Page takes delivery/pickup orders into the POS. Flow and cost on the whiteboard https://claude.ai/artifact/K23yFJ3f4fq6ZsAJrH2e29 (the brainstorm before 21 Dec was deliberately not logged).
- Agreed flow: bot reads order vs menu + aliases → sold-out swap → "check stock first" dishes: Cocoa asks the Staff group Yes/No (+ print-bridge speaker, repeat at 3 min) → pickup / nearby regular (confirm address, usual fee or Bolt-day fee from Settings) / new or far (Admins group gives the Bolt/Grab price) → summary + QR → slip → admin taps Paid → order created via the POS path (prints) + status link → bot silent until Delivered (+ photo). Always hand over to Admins when unsure, for changes after paying, discounts. Quiet when a person types. Learning loop: suggest aliases, admins approve in Settings. Messenger ID + name on the customer.
- Cost (557 delivery orders/30 days): mix Flash reads / Flash-Lite chats / Pro learns ≈ $12.40/month; Google AI Pro gives $10/month API credit (not subscribed yet). Testing on a free-tier key: only Damian's own messages; real customer chats need a paid key.
- Meta app "ShalPhyoke Reply Buddy" (id 1913077090077677), unpublished, Messenger use case set; missing icon, privacy URL, category, data-deletion URL; 4 permissions need a test call; whether going live needs App Review / Tech Provider is unchecked. Old prototype `CryoMilo/shalphyoke-ai-bot` (localhost, ditched): only its tone rules kept.
- Built (branch `feat/messenger-bot`, stacked on PR #51, local only): `messenger` function + flow test (design/plan `docs/overhaul/2026-12-21-messenger-flow-test-*.md`). Code drives the steps (`flow.ts`), Gemini reads JSON (`services.ts`); drafts in `bot_orders`, chat in `bot_messages`, `bot_place_order` (service role) creates the POS order on Paid, `orders_messenger_delivered` trigger calls `/messenger/event`. Cocoa posts `[TEST]` to the Admins group (stock ✅/❌, fee ฿20/฿29 or reply, slip + Paid); Cocoa's webhook points at the ngrok tunnel only during tests (deleted after each session; none now). QR placeholder = Mint's profile photo.
- Secrets in `supabase/functions/.env`: META_VERIFY_TOKEN, META_APP_SECRET, META_PAGE_TOKEN (must be the Page token), GEMINI_API_KEY, GEMINI_MODEL (`gemini-3.5-flash`), GEMINI_THINKING (`minimal`; default thinking took 30 s+), TELEGRAM_WEBHOOK_SECRET.
- Flow test passed end to end (Damian, 2026-12-21): 2 Gemini calls per order, ~5.1k tokens in / 350 out ≈ $0.01 per order at paid Flash prices (≈ $6/month at 557 orders). Free key hits its gemini-3.5-flash quota quickly (429).
- Decided: a dish not on the menu → "not available" + offer a swap or the rest (no handover); handover only for genuinely unclear messages. Quiet-when-a-person-types parked (echoes never arrived).
- Real chats: `node scripts/messenger-export.mjs [days]` (read-only, Page token) saves to gitignored `exports/`. 2026-12-21 pull: 21 days, 331 chats, 10,782 messages (full history, no 20-message cap). Real chats go to Gemini only on a paid key; prompt examples get names/phones/addresses replaced.
- Test set: `scripts/messenger-pick-orders.py` splits chats into orders (each closes with the shop's "📦 ORDER DETAILS" receipt = the right answer) and picks 100 varied ones (one per customer, a basket at most twice, ≤15 at ฿20) → `exports/messenger-100-orders.json`; all 100 receipts add up (items + fee − discount).
- Search words: only 40% of ordered dishes typed the menu way; 71/72 dishes have no aliases. Proposal (needs Damian's OK) in `docs/overhaul/2026-12-21-messenger-search-words.md`, with open points: bare ဖက်တီးထမင်း, photo pointing (13/100), mohinga add-ons, menu typos. Split: 13 examples (`exports/messenger-examples.json`) / 87 hold-out (`exports/messenger-test-set.json`).
- Bot wording = the admins' style (2026-12-21 study of 3,543 replies): one short line, ဟုတ် / ဟုတ်ကဲ့ ရပါတယ်ရှင့်, ending ရှင့်, လေး, no ။, never အမ/ညီမ (Damian: the bot can't know who the customer is). Fixed lines in `SAY` (index.ts) reuse the admins' exact payment / order-placed / thanks texts; Gemini's TONE rules in bot.ts. The order summary is the POS's own Copy-order text (`generateOrderDetailsText` from `src/utils/orderUtils.js`, imported by `flow.ts`), not AI-written (Damian). Check on first deploy that the bundle includes that file.
- Going Live: PROVEN 2026-12-21: with the app Live (no icon, no App Review, Standard Access, app and Page in the same portfolio) a person with no role on the app messaged the Page and the bot replied. No business documents needed for this single-shop setup. Turn off Meta's own AI agent on the Page. While Live, every real customer reaches the bot: switch the app off (or stop the bot) when not testing. Privacy page live at https://shal-phyoke-admin.netlify.app/privacy (deletion: `/privacy#delete`), shipped 2026-12-21 via PR #52 + release PR #53.
- Rule (Damian): the AI never works with amounts. Gemini gets no prices; the code computes and writes every price, fee and total.
- Next: real-chat accuracy test (paid key), ask which variant for dishes like ဖက်တီး, tokens stored per message, Staff group, Meta publishing checklist.

- Pillow build (2026-12-22, Native, branch `feat/messenger-bot`, local only): Tasks 0–9 and 12 done; Gemini gets no prices and returns intent only, `decide()` (flow.ts) routes every case-book row, code writes every amount; events in `bot_events`; off switch in `app_settings.pillow`; PromptPay/TrueMoney QR from storage bucket `pillow`; COD Place button; add-ons fee 0 + "[add-on] combine"; feedback 👍/👎 after hands-free deliveries. Admin page Settings › Pillow (`/settings/pillow`: switch, menu links, day numbers from `pillow_day()`). Setup built (2026-12-20): Gemini key in Vault, editable personality + shop notes (no amounts), payment_ways (PromptPay QR to everyone, other ways on request; KPay sends the account, admin sends the kyat amount). 767 vitest pass; new migration 20261222100200_pillow_payments (local only). Ledger + rulings: `.superpowers/sdd/2026-12-21-messenger-pillow-plan/progress.md`.
- **Pillow is LIVE in production (2026-12-20, Sunday, Damian's go).** 8 migrations pushed (`--include-all`, 20261221100000…20261222100500, incl. shared items, search words, suggest_id, link_messenger); `messenger` function deployed with its own secrets (PILLOW_TOKEN, META_*, GEMINI_*, TELEGRAM_WEBHOOK_SECRET, APP_URL); shared ADMIN_CHAT_ID / TELEGRAM_SECRET / MINT_TOKEN reused as-is; Pillow Telegram webhook set to `/functions/v1/messenger/telegram`. PRs #55 (→ develop) and #56 (release → main, live a35a803). Final whole-branch review done; its Critical/Important findings fixed before deploy.
- Pillow switched OFF in app_settings until Damian adds payment methods (none yet). His steps: Meta webhook (callback `https://wazdjgkqktpujssfnsht.supabase.co/functions/v1/messenger`, verify token from `.env`, fields messages + message_echoes + messaging_postbacks; turn off Meta's own AI agent), Settings › Pillow: payment ways + Canva links, then switch on.
- Pillow runs on a FREE Gemini key by Damian's choice (warned: Google may train on customer chats; rate limits hand chats over). Stock checks go to Admins until `PILLOW_STAFF_CHAT_ID` is set (never STAFF_CHAT_ID: that is the shop's Staff group, used by the telegram function). Meta App Review not needed (confirmed with a no-role account).
- Pillow's own weekly hours (2026-12-20): Settings › Pillow › Hours, a row per day with on/off and from–until (Bangkok time; until = last orders). Stored as `hours` in `app_settings.pillow` (keys 0–6, getDay numbers); unsaved days fall back to Mon–Sat 09:30–21:30, Sunday off (`src/utils/pillowHours.js`, shared by the page and the messenger function). Outside them Pillow is silent (no closed/hours line); an order already started is finished. The shop's openingDays is no longer read by Pillow (payslips still use it). No special dates: Damian switches Pillow off for those.
- Pillow known gaps (deferred minors): overlapping runs can double a reply; drafts keep prices from when dishes were matched; TrueMoney/KPay orders recorded as payment_method `qr`; index.ts has no tests.
