# Telegram alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Bolt link and ride cost go to both Telegram groups; delivery, money and trouble alerts go to the Admins group, each from one of four bots (Latte, Cocoa, Mint, Wobble).

**Architecture:** Database triggers and two pg_cron jobs call one Supabase server function (`telegram`) through pg_net, as `purge_due_proofs` calls `purge-proofs`. The function loads what it needs with the service role, builds the message with pure builders (`messages.ts`, tested with vitest), and sends it with the right bot's token. A ride cost column joins the Bolt link.

**Tech Stack:** Postgres (plpgsql, pg_net, pg_cron, vault), pgTAP, Supabase Edge Functions (Deno, supabase-js), Telegram Bot API (`sendMessage`, `sendPhoto`, inline keyboard), React 19, vitest.

**Spec:** `docs/overhaul/2026-12-15-telegram-alerts-design.md` (approved 2026-12-16).

## Global Constraints

- Branch `feat/telegram-alerts` from `origin/develop`; PR into develop. Production push only in the shop-closed window with Damian's go.
- Tokens never reach the browser or the database: they live only in the function's secrets. The database holds only `project_url` and `telegram_secret` in vault.
- Bots: Latte = Bolt (any delivery with a `ride_link` at that moment), Cocoa = in-house (delivery without one), Mint = money, Wobble = trouble.
- Groups: `admin` gets everything; `staff` gets only the Bolt link messages (from Latte).
- Late alert: delivery still `pending` or `ready` 40 minutes after `created_at`, once per order. Printer: a ticket `pending` or `printing` over 2 minutes; one alert per outage, then "back". End of day: 22:15 Asia/Bangkok.
- Customer status link never shows the ride cost (`get_order_status` is not changed).
- An alert never blocks or fails the order change: missing vault secrets → skip quietly.
- Message text uses Telegram `parse_mode: "HTML"`; every value from the database is HTML-escaped.
- Grep with `grep -E`. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A customer name or address with `<`, `&` or quotes: Telegram must still accept the message (escaping). Test in Task 3.
2. The same order edited twice in one second, or the cron job overlapping itself: a late or printer alert still goes once (`telegram_sent` primary key). Test in Task 2.
3. A refund done by an admin: no alert; by staff or a POS device: alert. Test in Task 2.
4. A Bolt link saved with a cost of 0, negative, text, or no cost: refused; a link cleared: cost cleared too. Test in Task 1.
5. A delivery photo replaced: a new photo alert each time; a photo removed (path set to null): no alert. Test in Task 2.

---

### Task 1: Ride cost with the Bolt link

**Files:**
- Create: `supabase/migrations/20261216100000_ride_cost.sql`
- Modify: `supabase/tests/database/status_link.test.sql` (calls of `set_ride_link` get a cost)
- Create: `supabase/tests/database/ride_cost.test.sql`
- Modify: `src/api/orders.js`, `src/queries/orders.js`, `src/components/orders/OrderTools.jsx` (`BoltLink`), `src/utils/orderLines.js` (`ORDER_SELECT` adds `ride_cost`)

**Interfaces:**
- Produces: column `orders.ride_cost numeric(10,2) check (ride_cost > 0)`; `set_ride_link(p_order_id uuid, p_link text, p_cost numeric) returns orders` (the 2-argument version is dropped); `api.setRideLink(id, link, cost)`; `useSetRideLink()` mutation takes `{ id, link, cost }`.

- [ ] **Step 1: Write the failing pgTAP test `ride_cost.test.sql`** (plan 6), as a POS device on a delivery order:
  - `set_ride_link(o, 'https://bolt.eu/r/1', 79)` → `ride_link` and `ride_cost = 79.00`.
  - `set_ride_link(o, 'https://bolt.eu/r/1', null)` throws `%ride cost%`; with `0` and with `-5` throws `%ride cost%`.
  - `set_ride_link(o, null, null)` → `ride_link` and `ride_cost` both null.
  - `get_order_status(token)` has no `ride_cost` key: `is((public.get_order_status(t) -> 'order') ? 'ride_cost', false)` (match the key layout the status_link test uses).
- [ ] **Step 2: Run** `supabase test db supabase/tests/database/ride_cost.test.sql`. Expected: FAIL (function signature does not exist).
- [ ] **Step 3: Write the migration.** Add the column; `drop function public.set_ride_link(uuid, text)`; recreate with `p_cost`, same body plus: link not null → cost required, `> 0`, `< 100000`, message `'ride cost must be more than 0'`; link null → cost set null. Same grants as the old function (`revoke … from public, anon; grant … to authenticated`). Update `status_link.test.sql` calls to pass a cost.
- [ ] **Step 4: Run** `supabase db reset && supabase test db`. Expected: all files PASS.
- [ ] **Step 5: App.** `BoltLink` gets a second input below the link: label `Ride cost`, `inputMode="decimal"`, prefix `฿`, starts at `order.ride_cost ?? ""`; `dirty` compares both; Save sends `{ id, link: link.trim(), cost: link.trim() ? Number(cost) : null }`. Keep the paste handling as it is. Add `ride_cost` to `ORDER_SELECT`.
- [ ] **Step 6: Run** `npx vitest run && npm run lint`. Expected: all pass, no errors.
- [ ] **Step 7: Commit** `feat(orders): ride cost with the Bolt link`.

### Task 2: The database sends the events

**Files:**
- Create: `supabase/migrations/20261216100100_telegram_alerts.sql`
- Create: `supabase/tests/database/telegram_alerts.test.sql`

**Interfaces:**
- Consumes: `orders.ride_cost` (Task 1).
- Produces: `telegram_post(p_kind text, p_order uuid, p_extra jsonb default '{}') returns void` posting JSON `{ "kind", "order_id", "extra" }` to `<project_url>/functions/v1/telegram` with header `x-telegram-secret`; table `telegram_sent (kind text, ref text, sent_at timestamptz default now(), primary key (kind, ref))`, RLS on, no grants; `telegram_watch() returns void`; `telegram_day_report(p_day date) returns jsonb` with keys `day, sales, cash, qr, refunds, refund_count, deliveries, expenses`; `telegram_day_end() returns void`. Kinds: `ride_link` (extra `change`: `added|updated|removed`), `ready`, `out`, `proof`, `refund`, `payment` (extra `from`, `to`, `by`), `late`, `printer_down` (extra `waiting`), `printer_back`, `day_report` (extra = the report).

- [ ] **Step 1: Write the failing pgTAP test `telegram_alerts.test.sql`.** Setup: replace vault secrets `project_url`, `telegram_secret` inside the test transaction (delete by name, then `vault.create_secret`). Helper `pg_temp.sent(kind)` = count of `net.http_request_queue` rows whose body's `kind` equals it. Assertions:
  - Adding a Bolt link queues one `ride_link` with `change = 'added'`; changing the cost queues `updated`; clearing queues `removed`.
  - `pos_order_status` → `ready` queues `ready`; → `out_for_delivery` queues `out`; a dine-in order queues nothing.
  - `set_order_proof` with a path queues `proof`; replacing it queues another; setting null queues none.
  - A refund (`cancel_order` on a paid order, as a POS device) queues `refund`; the same as admin queues none.
  - `change_payment_method` queues `payment` with extra `from = 'cash'`, `to = 'qr'`.
  - `telegram_watch()` with a delivery 41 minutes old queues `late` once, and a second call queues nothing more; at 39 minutes nothing.
  - A `print_jobs` row `pending` 3 minutes old: `telegram_watch()` queues `printer_down` with `waiting = 1`; a second call nothing; after it is `done`, the next call queues `printer_back`.
  - `telegram_day_report(<day>)` on seeded orders (one cash paid 100, one QR paid 200, one refunded 50, one completed delivery, one expense 30) returns `sales 300, cash 100, qr 200, refunds 50, refund_count 1, deliveries 1, expenses 30`.
  - With the vault secrets deleted, an order change still succeeds and queues nothing.
  - `anon` and `authenticated` cannot execute `telegram_post`, `telegram_watch`, `telegram_day_report`.
- [ ] **Step 2: Run** `supabase test db supabase/tests/database/telegram_alerts.test.sql`. Expected: FAIL (functions missing).
- [ ] **Step 3: Write the migration.**
  - `telegram_post` like `purge_due_proofs`: read both vault secrets, `raise warning` and return when missing, else `net.http_post`.
  - Trigger `orders_telegram` AFTER UPDATE on `orders`, one function, `security definer`:
    - delivery orders: ride link or cost changed → `ride_link` (`added` when old link null, `removed` when new null, else `updated`); status changed to `ready` → `ready`, to `out_for_delivery` → `out`; `proof_path` changed and new not null → `proof`.
    - any order: `payment_status` changed to `refunded` and `not public.is_admin()` → `refund`.
  - Trigger AFTER INSERT on `order_payment_changes` → `payment`.
  - `telegram_watch()`: late orders via `insert into telegram_sent ('late', id) on conflict do nothing returning`; printer via `insert ('printer','down')` when jobs wait over 2 minutes, `delete … returning` when none wait.
  - `telegram_day_report(p_day)`: Bangkok day `[p_day, p_day + 1)` at `Asia/Bangkok`. `sales`, `cash`, `qr` from `payment_status = 'paid'` by `paid_at`; `refunds`, `refund_count` from `payment_status = 'refunded'` by `closed_at`; `deliveries` = completed delivery orders by `closed_at`; `expenses` = sum of `daily_expenses.amount` where `date = p_day`. Numbers as JSON numbers.
  - `telegram_day_end()` posts `day_report` for today in Bangkok.
  - `cron.schedule('telegram-watch', '* * * * *', …)`, `cron.schedule('telegram-day-end', '15 15 * * *', …)` (15:15 UTC = 22:15 Bangkok).
  - Revoke every new function from `public, anon, authenticated`.
- [ ] **Step 4: Run** `supabase db reset && supabase test db`. Expected: all files PASS.
- [ ] **Step 5: Commit** `feat(telegram): the database queues delivery, money and trouble alerts`.

### Task 3: The messages

**Files:**
- Create: `supabase/functions/telegram/messages.ts` (no Deno or network imports, so vitest can load it)
- Create: `supabase/functions/telegram/messages.test.ts`

**Interfaces:**
- Produces: `buildMessages(event: { kind: string; extra: Record<string, unknown> }, order: Order | null, photoUrl?: string | null): Outgoing[]` where `Outgoing = { bot: "latte" | "cocoa" | "mint" | "wobble"; chat: "admin" | "staff"; text: string; photo?: string; button?: { text: string; url: string } }`. `Order` = the `orders` row fields used below. Unknown kind → `[]`.

Exact copy (HTML; `{no}` = `#` + the order number's last part, as `shortNo`; `{t}` = HH:mm Bangkok; money `฿` + whole number with thousands commas, decimals only when not whole; every inserted value escaped). Customer lines, where shown: `Customer - {customer_name}` and `လိပ်စာ - {delivery_address}`, each skipped when empty.
- `ride_link added` (Latte, admin + staff, button `Bolt link` → `ride_link`):
  `Rider ခေါ်ပြီးပြီ! {no} အတွက် ကားလာနေပြီနော်` / customer lines / `fee - ฿{ride_cost}`
- `ride_link updated`: first line `Rider ပြောင်းထားပါတယ်! {no} အတွက် link အသစ်ပါ`, rest as added.
- `ride_link removed` (no button): `{no} Rider ခေါ်ထားတာ ဖျက်လိုက်ပါပြီ`
- All three `ride_link` messages go to admin and staff; every other kind goes to admin only.
- `ready`: Latte `{no} အသင့်ဖြစ်ပြီ! Rider လာရင် ပေးလိုက်ရုံပဲ`; Cocoa `{no} ပို့ဖို့ အသင့်ဖြစ်ပါပြီ` / customer lines.
- `out`: Latte `{no} Rider နဲ့ ထွက်သွားပြီ!` (button); Cocoa `{delivered_by_name} က {no} ကို ယူသွားပါပြီ။ ဂရုစိုက်ပြီး သွားနော်` / customer lines.
- `proof` (photo): Latte `{no} Rider ဆီ အပ်ပြီးပြီ! · {t}`; Cocoa `{no} ဝယ်သူဆီ ရောက်ပါပြီ · {delivered_by_name} · {t}`.
- `refund` (Mint, photo when there is one): `{no} ငွေပြန်အမ်းထားပါတယ်` / `฿{total_amount} · {ငွေသား|QR}` / `အကြောင်းပြချက် - {cancel_reason}` / `{cancelled_by_name}`
- `payment` (Mint): `{no} ငွေချေပုံ ပြောင်းထားပါတယ်` / `{from} → {to} · ฿{total_amount} · {by}` with cash = `ငွေသား`, qr = `QR`.
- `late` (Wobble): `အို... {no} မှာထားတာ မိနစ် 40 ကျော်ပြီ၊ မထွက်ရသေးဘူး။ တစ်ယောက်ယောက် ကြည့်ပေးပါနော်`
- `printer_down` (Wobble): `Printer က အသံမကြားရတော့ဘူး... လက်မှတ် {waiting} စောင် 2 မိနစ်ကျော် စောင့်နေတယ်`
- `printer_back` (Wobble): `Printer ပြန်ရပြီ။ စိတ်အေးသွားပြီ`
- `day_report` (Mint): `{d MMM} ဒီနေ့စာရင်းပါ` / `ရောင်းရငွေ ฿{sales}` / `ငွေသား ฿{cash} · QR ฿{qr}` / `ပြန်အမ်း ฿{refunds} ({refund_count}) · ပို့ဆောင် {deliveries}` / `အသုံးစရိတ် ฿{expenses}` / `ဒီနေ့လည်း အေးအေးဆေးဆေး ပြီးပါပြီ`

- [ ] **Step 1: Write failing tests** in `messages.test.ts`: `ride_link added` gives two messages (admin and staff), bot `latte`, the button url, text containing `fee - ฿79` and `#013`; `ready` with no `ride_link` → bot `cocoa`, with one → `latte`; a name `A<b>&"c` appears as `A&lt;b&gt;&amp;&quot;c`; `proof` carries `photo`; `payment` text contains `ငွေသား → QR`; `day_report` contains `ရောင်းရငွေ ฿18,420`; unknown kind → `[]`; `ride_cost` `79.5` shows `฿79.50`.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/telegram`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `buildMessages`** with the copy above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(telegram): the four bots' messages`.

### Task 4: The `telegram` server function

**Files:**
- Create: `supabase/functions/telegram/index.ts`
- Modify: `supabase/config.toml` (`[functions.telegram]` `verify_jwt = false`, as purge-proofs)

**Interfaces:**
- Consumes: the POST body from `telegram_post` (Task 2); `buildMessages` (Task 3); `json`, `serviceClient` from `../_shared/pin.ts`.
- Secrets read: `TELEGRAM_SECRET`, `LATTE_TOKEN`, `COCOA_TOKEN`, `MINT_TOKEN`, `WOBBLE_TOKEN`, `ADMIN_CHAT_ID`, `STAFF_CHAT_ID`.

- [ ] **Step 1: Implement.** POST only; 401 unless `x-telegram-secret` matches. Load the order by `order_id` when given. Photo URL: `proof` → public URL of `order-proofs/<proof_path>`; `refund` with `refund_photo_path` → 10-minute signed URL from `refund-photos`. For each outgoing message: `sendPhoto` (caption) when `photo`, else `sendMessage` with `disable_web_page_preview: true`; `parse_mode: "HTML"`; `reply_markup: { inline_keyboard: [[{ text, url }]] }` when `button`. A bot or chat whose secret is missing is skipped with a `console.warn`; a Telegram error is logged (`console.error` with the kind and Telegram's `description`) and the function still answers `200 { sent }` so pg_net doesn't retry into duplicates.
- [ ] **Step 2: Check it serves locally.** `supabase functions serve telegram --no-verify-jwt` with a `.env` holding only `TELEGRAM_SECRET=test`, then `curl -s -X POST localhost:54321/functions/v1/telegram -H 'x-telegram-secret: test' -d '{"kind":"printer_back","extra":{}}'`. Expected: `{"sent":0}` and a warning that the token is missing. A wrong secret → 401.
- [ ] **Step 3: Commit** `feat(telegram): server function sends as the right bot`.

### Task 5: Setup notes, log, PR

**Files:**
- Modify: `docs/overhaul/2026-12-15-telegram-alerts-design.md` (Production section: exact setup steps)
- Modify: `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`

- [ ] **Step 1: Write the setup steps** in the design doc's Production section: BotFather `/revoke` on the old token and four bots with their pictures; add all four to Shal Phyoke Admins and Latte to Shal Phyoke; read the chat IDs with `getUpdates` after a message in each group; `supabase secrets set` for the seven secrets (Damian runs it; the tokens never go in chat or git); vault `telegram_secret` (same value as `TELEGRAM_SECRET`); deploy the function; push the two migrations in the window.
- [ ] **Step 2: Run** `supabase db reset && supabase test db && npx vitest run && npm run lint`. Expected: all pass.
- [ ] **Step 3: Log** in LOG.md and CONVERSATION.md, commit `docs: Telegram alerts plan, setup and log`, push, open the PR into develop.
