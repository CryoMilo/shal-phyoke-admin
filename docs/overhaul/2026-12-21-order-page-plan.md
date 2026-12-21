# Order Page in Messenger (Part 1 + Stock Counts) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers order, pay and upload the slip in a small order page opened from Pillow's Messenger button. Stock-check items get a remaining count with a 5-minute hold.

**Architecture:**
- The page is a second Vite entry (`order.html`, `src/order/`) built to its own Netlify site.
- Reads go through token-locked `security definer` SQL functions called with the anon key.
- Actions go to new `/messenger/page/*` routes on the live `messenger` edge function. That way they reuse Pillow's draft (`bot_orders`), Telegram questions, Paid/COD callbacks and `bot_place_order` unchanged.
- Stock left is computed rather than stored: count − what orders since the count used × uses − other drafts' live holds.

**Tech Stack:** React 19 + Vite 7, Supabase Postgres 17 (pgTAP, pg_cron, pg_net), Deno edge function (`deno test`), Vitest, Telegram Bot API, Messenger Send API.

**Spec:** `docs/overhaul/2026-12-21-order-page-design.md` (with the approved mockup `docs/overhaul/mockups/2026-12-21-order-page.html`). Read both before Task 1.

## Global Constraints

**Branch and production**
- Branch `feat/order-page` off `develop`. First cherry-pick 3dc78aa (the spec and mockup). The PR goes into `develop`.
- Production steps (migrations, the `messenger` deploy, the second Netlify site) happen only after 22:00 Mon–Sat or on Sunday, Bangkok time, and only with Damian's explicit go. Test every migration on the local stack first (`supabase db reset`).

**Code rules**
- Never trust `user_metadata`. The customer is never signed in.
- Don't touch `print_jobs` columns or the printer path. Orders go in only through `bot_place_order`, which already enqueues the ticket.
- The server is the only price authority. The page shows what the server returns, and the total comes from `quote_lines` or `write_order_lines`.
- Don't run Prettier on `supabase/functions/messenger/*.ts` or on shared files.
- Use `grep -E` for alternation.

**Bot copy**
- Never address the customer as အမ/ညီမ/အကို/ကို or by name.
- No ။. Lines end with ရှင့်.
- Every new Burmese line is marked `// draft` for Damian.

**Look**
- The page matches the mockup exactly: day palette (ground #ece4d6, card #fffaf0, ink #1c1a17, yellow #ffc21a, orange #f39c12, muted #6d6252), Montserrat + Noto Sans Myanmar, and no dish images.
- Propose any visual change; never slip one in.

**Fixed values from the spec**
- Link token: 32 characters, lasts 12 hours.
- Hold: 5 minutes.
- Check timeout: 2 minutes from when the waiting screen first shows.
- Number buttons go up to 6. Above that, staff reply with a number.
- Night menu from 18:00. Day items already in a cart still go through.
- Counts clear with the 07:00 Bangkok daily job.
- Page-mode Pillow: the button on the first message, one more button with the second wording, then no button for 12 hours and a handover.
- Pillow mode setting: `app_settings.pillow.mode` is `'gemini'` (the default) or `'page'`.

**No browser checks.** Damian checks by hand. Tests are pgTAP, `deno test` and Vitest.

## Review Focus

1. **Slip uploaded, Send never tapped.** The slip must reach Telegram at upload (draft → `slip_wait`), not at Send. Special request notes that arrive after Paid go to Admins as 📝, like the after-slip flow. Test: Task 5 `slip posts before notes`.
2. **A hold that has lapsed when the customer pays,** with someone else having taken the stock. Paid still places the order (money is in). The count may go negative and is shown as 0. Admins see a "⚠️ over stock" line on the slip message. Test: Task 1 `left never below zero`, Task 5 `paid after lapsed hold`.
3. **The same link opened on two phones, or tapped twice.** Every page action is idempotent per draft status. A second `cart` save while `stock_wait` replaces the items and re-asks only new counted sources. Test: Task 5 `double continue asks once`.
4. **A stock answer for a draft the customer already left** (expired, handover, placed). The callback is answered "no longer waiting" and changes nothing, and no hold is created. Test: Task 4 `answer after handover`.
5. **A combo or extra that draws on a shared item.** It counts toward the same source as the dish: child quantity × parent quantity × uses. Test: Task 1 `topping counts on shared item`.

---

## File Structure

**Database**
- `supabase/migrations/20261223100000_stock_counts.sql` — count columns, `uses`, `stock_holds`, `stock_left()`, `set_stock()`, cron clear.
- `supabase/migrations/20261223100100_order_page.sql` — `order_page_links`, `bot_orders` page columns, `quote_lines()`, anon reads `order_page_menu()` / `order_page_state()`, `bot_place_order` notes, the `order-slips` bucket, the timeout cron, the pillow mode default.
- `supabase/tests/database/stock_counts.test.sql`, `supabase/tests/database/order_page.test.sql`.

**Shared JS**
- `src/utils/nearbyFees.js` — the `FEES` list moved out of `shop.ts`, shared by Pillow and the page.

**Edge function**
- `supabase/functions/messenger/page.ts` (+ `page.test.ts`) — pure page logic: items from the page cart, asks grouped by source, next status, button plan, copy.
- `supabase/functions/messenger/index.ts` — the `/page/*` routes, the `/stock` command, number-button callbacks, page-mode greeting, the `page_timeout` event.
- `supabase/functions/messenger/flow.ts` — the `parseCallback` additions.
- `supabase/functions/messenger/services.ts` — `sendButton`.
- `supabase/functions/messenger/lines.ts` — new copy.

**The order page**
- `order.html`, `src/order/main.jsx`, `src/order/App.jsx` (screen by state).
- `src/order/api.js` — anon reads + action fetches.
- `src/order/i18n.js`, `src/order/order.css`.
- Screens: `src/order/screens/{Home,Category,Cart,Place,Waiting,Pay,Request,Placed,Closed}.jsx`.
- Components: `src/order/components/{DishSheet,Ticket,CartBar}.jsx`.
- Logic: `src/order/logic.js` (+ `__tests__`).
- Site: `order-site/netlify.toml`; edits to `vite.config.js`.

**POS**
- `src/api/menu.js`, `src/components/orders/new/MenuCard.jsx`, `newOrderLogic.js` — the count on the POS menu.
- The shared item editor (Settings) — `uses` per dish and the count.
- `src/api/storage.js` — resize on upload.

---

### Task 0: Branch

- [ ] **Step 1:** Run `git switch develop && git pull && git switch -c feat/order-page && git cherry-pick 3dc78aa`.
  Expected: the branch has the spec and the mockup.

### Task 1: Stock counts in the database

**Files:**
- Create: `supabase/migrations/20261223100000_stock_counts.sql`
- Test: `supabase/tests/database/stock_counts.test.sql`

**Interfaces:**
- Produces:
  - Columns `menu_items.stock_count int null`, `menu_items.stock_set_at timestamptz null`, and the same pair on `shared_items`.
  - `menu_item_shared_items.uses int not null default 1 check (uses > 0)`.
  - Table `stock_holds(id uuid pk, kind text check in ('dish','shared'), source_id uuid, draft_id uuid references bot_orders on delete cascade, qty int > 0, until timestamptz)`.
  - `stock_sources(p_menu_item uuid) returns table(kind text, source_id uuid, uses int)`:
    - the dish's shared items (kind `shared`), or
    - when it has none and `requires_stock_check`, the dish itself (kind `dish`, uses 1).
  - `stock_left(p_draft uuid default null) returns table(kind text, source_id uuid, name text, count int, left int, held_until timestamptz)`. One row per source with a non-null count. `left = greatest(0, count − used − held by drafts other than p_draft)`, where:
    - `used` = Σ over `order_lines` of non-cancelled orders created at or after `stock_set_at` of (line qty × parent qty when it is a child line) × uses;
    - `held_until` is the latest live hold.
  - `set_stock(p_kind text, p_id uuid, p_count int, p_draft uuid default null, p_need int default null) returns void`:
    - sets count and `stock_set_at = now()`;
    - `p_count null` clears the count;
    - with `p_draft`, inserts a hold of `least(p_count, p_need)` until now()+5 min.
    - Security definer. Executable by `service_role` and by admins (`is_admin()` checked inside).
  - `release_holds(p_draft uuid) returns void`.

- [ ] **Step 1: Write the failing pgTAP tests** in `stock_counts.test.sql` (use `pg_temp.as_app('{"role":"admin"}')` and test rows inside the transaction):
  - `count on shared item when dish has one`: a dish linked to shared S with uses 2. `set_stock('shared', S, 5)`, then one order of qty 2 → `left = 1`.
  - `count on dish without shared item`: a stock-check dish, `set_stock('dish', D, 3)`, an order qty 1 → `left = 2`.
  - `topping counts on shared item`: an extra line (topping menu item linked to S, uses 1) qty 1 under a parent qty 2 → `used` grows by 2.
  - `cancelled orders give it back`: cancel the order → `left` returns to the count.
  - `orders before the count do not count`: an order created before `stock_set_at` is ignored.
  - `hold blocks others, not the holder`: `set_stock('shared', S, 3, draftA, 3)`. `stock_left(null)` shows left 0 with `held_until` ≈ now()+5 min. `stock_left(draftA)` shows left 3.
  - `lapsed hold frees it`: a hold with `until` in the past → left 3 for everyone.
  - `left never below zero`: count 1, orders using 2 → left 0.
  - `null count clears`: `set_stock(..., null)` → no row in `stock_left`.
  - `staff cannot set stock`: as a non-admin app user, `set_stock` raises.
  - `daily job clears counts`: running the `activate-menu-items-daily` command sets every `stock_count` to null and deletes holds.

- [ ] **Step 2:** Run `supabase db reset && supabase test db`.
  Expected: the new file FAILs (no columns or functions); the others pass.

- [ ] **Step 3: Write the migration.**
  - Columns, `uses`, `stock_holds` (RLS on, no policies, revoke from anon/authenticated).
  - The four functions, with `set search_path = ''`. `stock_left` is security definer and granted to authenticated; the POS reads it.
  - Re-schedule `activate-menu-items-daily` with the same name, adding:
    - `update public.menu_items set stock_count = null, stock_set_at = null where stock_count is not null;`
    - the same update for `shared_items`;
    - `delete from public.stock_holds;`

- [ ] **Step 4:** Run `supabase db reset && supabase test db`.
  Expected: all pass.

- [ ] **Step 5:** Commit `feat(stock): remaining counts on shared items and dishes, 5-minute holds`.

### Task 2: Order page database (links, reads, quote, notes, timeout)

**Files:**
- Create: `supabase/migrations/20261223100100_order_page.sql`
- Test: `supabase/tests/database/order_page.test.sql`

**Interfaces:**
- Consumes: `stock_left(p_draft)` (Task 1).
- Produces:
  - Table `order_page_links(token text pk check (length(token)=32), psid text not null, created_at, expires_at timestamptz not null)`. Service role only.
  - New `bot_orders` columns:
    - `source text not null default 'chat' check in ('chat','page')`
    - `stock_done boolean`
    - `fee_done boolean`
    - `wait_started_at timestamptz`
    - `notes text`
    - `sold_out jsonb not null default '[]'`: the cart indexes marked sold out, kept for the greyed line.
  - `quote_lines(p jsonb) returns jsonb`:
    - Input is the same shape as `write_order_lines` (`{lines, delivery_fee}`).
    - Returns `{lines:[{index, name_burmese, name_english, quantity, unit_total, line_total, extras:[{name_burmese, quantity, price}], choices:[name_burmese], note}], subtotal, delivery_fee, total}`.
    - Uses exactly `write_order_lines`' price rules. It raises the same errors for unavailable items or extras.
  - `order_page_menu(p_token text) returns jsonb` (anon). Null for a bad or expired token. Otherwise `{hours, now_bkk, categories:[{key, name_burmese, name_english}], items:[{id, category, name_burmese, name_english, price, tags, is_active, is_combo, requires_addon, extras:[{id,name_burmese,name_english,price}], steps:[{position, label, required, options:[{id,name_burmese,name_english}]}], left, held}], popular:[menu_item_id], nearby:[{place, fee}]}`.
    - `left` and `held` come from `stock_left(null)` through `stock_sources`: the tightest source, divided by uses.
    - `popular` = the top 8 menu items by quantity over the last 30 days.
    - `nearby` comes from the `order_page` key of `app_settings` (seeded from `src/utils/nearbyFees.js`'s list in this migration).
  - `order_page_state(p_token text) returns jsonb` (anon). Null when the token is bad. Otherwise `{status, source, items, sold_out, fulfilment, address, fee, pay, stock_done, fee_done, wait_started_at, hold_until, quote, notes, order_number, track_token, saved_place:{address, fee}, usual_notes:[text], dish_notes:{menu_item_id:[text]}, ticks:[{key, my, en}], pay_ways:[{method, qr_path}]}` for the newest draft of the token's PSID created after the token.
    - `quote` = `quote_lines` of the draft.
    - `hold_until` = the latest live hold of this draft.
    - The notes come from the same 90-day rules as `note_suggestions` for the PSID's customer.
    - `ticks` come from `app_settings.order_page.ticks`, seeded `[{key:'cutlery', my:'ဇွန်း ခက်ရင်း ထည့်ပေးပါ', en:'Add cutlery'}, {key:'no_soup', my:'ဟင်းရည် မထည့်ပါနဲ့', en:'No soup'}]`.
  - `bot_place_order(p_draft)` is replaced: `v_note := concat_ws(' · ', COD, Add to #…, nullif(trim(d.notes),''))`. Everything else stays verbatim.
  - The `pillow` key of `app_settings` gets `mode` `'gemini'` if missing.
  - A private storage bucket `order-slips`.
  - Cron `order-page-timeouts` every minute. For page drafts in `stock_wait`/`fee_wait` with `wait_started_at < now() - interval '2 minutes'`, it calls `/messenger/event` with `{kind:'page_timeout', draft_id}`, using the same `net.http_post` + vault secrets pattern as `orders_messenger_delivered` in `20261222100800_delivered_to_messenger.sql`.

- [ ] **Step 1: Write the failing tests**:
  - `quote matches write_order_lines`: for a plain dish, a dish with 2 extras qty 2, and a combo with choices plus fee 20, `quote_lines(p)->>'total'` equals the order's total after `write_order_lines` on a scratch order.
  - `quote refuses an inactive extra`: raises with `P0001`.
  - `bad token reads nothing`: `order_page_menu('x')` and `order_page_state` with an expired token are null.
  - `anon can read menu, not tables`: as anon, `select order_page_menu(t)` works; `select * from order_page_links` and `bot_orders` fail.
  - `menu shows left and held`: with Task 1's setup, an item's `left` and `held` match `stock_left(null)`, divided by uses.
  - `night items hidden is not done here`: tags are returned (filtering is the page's job, see Task 6).
  - `state finds newest page draft`: two drafts for the PSID → the newest.
  - `notes reach the order`: a draft with `notes 'cutlery · အစပ်လျှော့'` and `pay 'cod'` → after `bot_place_order`, `orders.notes = 'COD · cutlery · အစပ်လျှော့'`.
  - `timeout job picks only late page drafts`: with a stubbed `net.http_post` count, a chat draft and a fresh page draft are not picked; a page draft waiting 3 minutes is.

- [ ] **Step 2:** Run `supabase db reset && supabase test db`.
  Expected: FAIL for the new file.

- [ ] **Step 3: Write the migration** with grants: the reads go to `anon, authenticated`; `quote_lines` to `service_role`; the rest is revoked from public.

- [ ] **Step 4:** Run the same command.
  Expected: all pass, including the existing `pillow*.test.sql` and `messenger_flow.test.sql`.

- [ ] **Step 5:** Commit `feat(order-page): links, menu and draft reads, quote, notes, timeouts`.

### Task 3: Shared nearby list and pure page logic

**Files:**
- Create: `src/utils/nearbyFees.js`
- Create: `supabase/functions/messenger/page.ts`, `supabase/functions/messenger/page.test.ts`
- Modify: `supabase/functions/messenger/shop.ts` (import `FEES` from `../../../src/utils/nearbyFees.js` and re-export; `feeFor` unchanged)

**Interfaces:**
- Produces:
  - `FEES: {place: string; fee: number}[]` in `nearbyFees.js`, the same 10 entries as today.
  - In `page.ts`:
    - `type PageLine = { menu_item_id: string; quantity: number; note?: string; extras?: {menu_item_id: string; quantity: number}[]; choices?: {step: number; menu_item_id: string}[] }`
    - `toItems(lines: PageLine[], menu: Dish[]): Item[]`. Throws `PageError('bad_line', index)` for an unknown id, quantity < 1 or > 20, or a missing required combo step. Fills `name`, `price` (display only) and `stock_check`.
    - `asks(items: Item[], left: StockRow[], sources: Record<string, Source[]>): Ask[]` where `Ask = { kind: 'dish'|'shared'; source_id: string; name: string; need: number; parts: string; numbers: number[] }`. Only sources with an unknown count (no `left` row) are asked. `need` = Σ quantity × uses. `parts` reads like `"2 Pal Ei Kyar, 1 topping ×2"`. `numbers` = 1..min(need−1, 6).
    - `overCount(items: Item[], left: StockRow[], sources): {index: number; max: number}[]`: lines that ask for more than is left.
    - `pageStatus(d: {fulfilment, stock_done, fee_done}): 'stock_wait'|'fee_wait'|'pay_wait'`:
      - `pay_wait` when stock_done is not false and (fee_done is not false or pickup);
      - `stock_wait` when stock is pending;
      - otherwise `fee_wait`.
    - `buttonPlan(sent: {at: string}[], now: Date): 'first'|'second'|'quiet'` (button sends in the last 12 hours: 0 → first, 1 → second, ≥2 → quiet).
    - `class PageError extends Error { code: string; index?: number }`.

- [ ] **Step 1: Write the failing tests** in `page.test.ts`:
  - `toItems keeps POS line shape`: a line with extras and a note → `Item` with the same `menu_item_id`, `quantity`, `extras` and `note`.
  - `toItems rejects missing combo step`: throws `PageError` with code `bad_line` and index 0.
  - `asks groups dishes by shared item`: Pal Ei Kyar ×2 (uses 2) + topping ×2 (uses 1) on S → one ask `{need: 6, numbers: [1,2,3,4,5]}`.
  - `asks skips known counts`: S has a `left` row → `[]`.
  - `numbers stop at 6`: need 10 → `[1..6]`.
  - `overCount caps`: left 3, line qty 4 → `[{index:0, max:3}]`.
  - `pageStatus` cases: pickup with stock done → `pay_wait`; delivery with fee not done → `fee_wait`; stock false → `stock_wait`.
  - `buttonPlan`: [] → first; one 3 h ago → second; two → quiet; two 13 h ago → first.

- [ ] **Step 2:** Run `cd supabase/functions/messenger && deno test page.test.ts`.
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement `page.ts`** and move `FEES`. Then run `deno test shop.test.ts` to confirm `feeFor` is unchanged.

- [ ] **Step 4:** Run `deno test`.
  Expected: all pass.

- [ ] **Step 5:** Commit `feat(order-page): page logic and shared nearby list`.

### Task 4: Telegram, stock counts, number buttons, `/stock`

**Files:**
- Modify: `supabase/functions/messenger/flow.ts`, `flow.test.ts`, `index.ts`, `lines.ts`

**Interfaces:**
- Consumes: `asks()` and `Ask` (Task 3); `set_stock`, `stock_left`, `release_holds` (Task 1).
- Produces:
  - `parseCallback` new kinds:
    - `q:<draft>:<k>:<source>:<n>` → `{kind:'count', draft, sourceKind:'dish'|'shared', source, n}`, where `k` is `d` or `s` and n is 0–6. 0 means ❌ No; `y` in place of n means ✅ Yes.
    - `k:<k>:<source>` → `{kind:'stock_pick', sourceKind, source}` (from `/stock`).
  - `countQuestion(a: Ask, customer: string|null): string`, e.g. `"Stock check\nEi Kyar Kway: 6 needed (2 Pal Ei Kyar, 1 topping ×2)\nFor …. How many are left?"`.
  - `countApplies(d: {status: string; source: string}): boolean` in `flow.ts`: true only for `source 'page'` in `stock_wait`/`fee_wait`.
  - The Telegram reply handler: a reply with a whole number (or `-`) to a count question or a `/stock` prompt calls `set_stock`.
- Behaviour:
  - Page drafts send one count question per `Ask` with buttons `✅ Yes`, `❌ No` and the number buttons.
  - Chat drafts keep today's per-dish ✅/❌ question exactly.
  - Answers:
    - **Yes:** marks that source fine for this draft. The count stays unknown.
    - **No:** `set_stock(..., 0)` and the lines on that source go into `sold_out`.
    - **A number:** `set_stock(kind, id, n, draft, need)` (creates the hold); lines over the new count are capped by the page.
  - When every ask of the draft is answered, it sets `stock_done = true` (false if any line is sold out or over count) and moves the status with `pageStatus`.
  - An answer to a draft not in `stock_wait`/`fee_wait`, or whose `source` is not `page`, edits the Telegram message to "No longer waiting" and changes nothing.
  - `/stock` in the Admins chat lists every stock-check source as buttons `"<name> · <left|?>"`. A tap sends a force-reply prompt "How many <name> left? (0 = sold out, - = unknown)".

- [ ] **Step 1: Write the failing tests** in `flow.test.ts`:
  - `parses count button`: `q:abc:s:uuid:3` → `{kind:'count', sourceKind:'shared', n:3}`.
  - `parses yes and no`: `q:abc:d:uuid:y` → `n: 'yes'`; `…:0` → `n: 0`.
  - `parses stock pick`: `k:s:uuid` → `stock_pick`.
  - `countQuestion text`: exact string for the example above.
  - `old stock callback unchanged`: `s:abc:1:y` still parses as `stock`.
  - `answer after handover`: a pure helper `countApplies(d)` returns false for status `handover`, `placed`, `pay_wait` and for `source 'chat'`.

- [ ] **Step 2:** Run `deno test flow.test.ts`.
  Expected: FAIL.

- [ ] **Step 3: Implement.** Use exact copy for the button labels: `✅ Yes`, `❌ No`, `1`…`6`.

- [ ] **Step 4:** Run `deno test`.
  Expected: all pass.

- [ ] **Step 5:** Commit `feat(pillow): stock counts from Telegram, number buttons and /stock`.

### Task 5: The `/messenger/page/*` routes

**Files:**
- Modify: `supabase/functions/messenger/index.ts`, `lines.ts`
- Test: `supabase/functions/messenger/page.test.ts` (pure parts), `supabase/tests/database/order_page.test.sql` (DB effects through the functions the routes call)

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: HTTP routes. All are `POST` with JSON `{token, …}`, CORS for the order site's origin (env `ORDER_PAGE_ORIGIN`), and `401` for a bad or expired token. Each returns the fresh `order_page_state` JSON.

  | Route | Body | Effect |
  |---|---|---|
  | `/page/cart` | `{lines: PageLine[]}` | Takes over an open `collecting` chat draft for the PSID, or makes a page draft (`source 'page'`); a chat draft past `collecting` → `409 {code:'in_chat'}`. Saves `toItems`, clears `sold_out`, sends asks for new unknown sources only, `stock_done = asks.length ? null : true`, status `stock_wait` or `collecting`. Lines over a known count → `422 {code:'over', over}`. |
  | `/page/place` | `{fulfilment, address?, nearby?}` | Pickup → fee 0, `fee_done true`. A nearby place → its fee, `fee_done true`. Otherwise sends today's fee question (`feeQuestion`), `fee_done null`. Sets `wait_started_at = now()` if a check is pending (only the first time), and the status from `pageStatus`. |
  | `/page/slip` | multipart: `token`, `file` (image ≤ 8 MB) | Stores in `order-slips/<draft>/<time>.<ext>`, status `slip_wait`, calls `postSlip` with a 24 h signed URL; `pay` from the body (`promptpay`/`truemoney`). Adds `⚠️ over stock` to the caption when a counted source's `left` is below the draft's need. |
  | `/page/notes` | `{ticks: string[], usual: string[], text: string}` | `notes = join(' · ')` of the tick `my` texts + usual + trimmed text (≤ 300 chars). If already `placed`, sends the 📝 note to Admins (the existing after-slip note path) instead. |
  | `/page/cod` | `{}` | Pickup only: `pay 'cod'`, sends today's `✅ Place (COD)` message. |
  | `/page/kpay` | `{}` | Handover with `kpayNote`; Pillow says in chat that an admin will help (`SAY.my.kpayPage`, draft). |
  | `/page/remove` | `{index}` | Removes a sold-out or over line; `release_holds` if no line still uses a held source. |

  - The existing `p:` Paid and `c:` COD callbacks need no change.
  - `onEvent` gets `kind 'page_timeout'`: if the draft is still `stock_wait`/`fee_wait`, it calls `handover` (reason `"Order page: no answer in 2 minutes"`) and says `SAY.my.pageTimeout` (draft).
  - Cancel and handover call `release_holds`.

- [ ] **Step 1: Write the failing tests:**
  - In `page.test.ts`, pure: `slipCaption over stock` (the caption gets the ⚠️ line given left < need); `notesText joins` (ticks + usual + text → `'ဇွန်း ခက်ရင်း ထည့်ပေးပါ · အစပ်လျှော့ · call me'`, cut to 300).
  - In `order_page.test.sql`:
    - `slip posts before notes`: a page draft reaching `slip_wait` with null notes, then notes set, then `bot_place_order` → the notes are on the order;
    - `paid after lapsed hold`: a hold expired, another order used the stock → `bot_place_order` still succeeds and `left` is 0.
  - `double continue asks once`: extract `newAsks(prev: Ask[], next: Ask[])` into `page.ts` and test that the same sources give `[]`.

- [ ] **Step 2:** Run `deno test && supabase test db`.
  Expected: the new tests FAIL.

- [ ] **Step 3: Implement the routes.** Add `ORDER_PAGE_ORIGIN` and `ORDER_PAGE_URL` to `supabase/functions/.env.example` (names only).

- [ ] **Step 4:** Run `deno test && supabase test db`.
  Expected: all pass.

- [ ] **Step 5: Hand check on the local stack** with curl against `supabase functions serve messenger`. Run the cart → place → slip sequence with a token inserted by SQL, and check the draft statuses.
  Expected: `stock_wait` → `pay_wait` → `slip_wait`.

- [ ] **Step 6:** Commit `feat(pillow): order page routes`.

### Task 6: Pillow page mode (the button)

**Files:**
- Modify: `supabase/functions/messenger/services.ts`, `index.ts`, `lines.ts`
- Modify: the Settings › Pillow page component and its test (find it with `grep -rlE "getPillow|savePillow" src/`): a "Orders by" choice, "Gemini reads orders" / "Order page button".

**Interfaces:**
- Consumes: `buttonPlan` (Task 3), `order_page_links`.
- Produces:
  - `sendButton(psid: string, text: string, title: string, url: string): Promise<string|null>`: a Messenger `button` template with one `web_url` button, `webview_height_ratio: 'full'`. Returns the mid.
  - In `onCustomer`, when `pillow.mode === 'page'` and Pillow is answering (hours):
    - no Gemini call;
    - `first` → mint a token (32 chars from `crypto.getRandomValues`, expires +12 h), send `SAY.my.pageFirst` with button title `SAY.my.pageButton`;
    - `second` → `SAY.my.pageSecond` + the button;
    - `quiet` → `handover` (reason `"Typed instead of using the order page"`).
    - Button sends are logged as `bot_events` kind `page_button`, which `buttonPlan` reads.
  - An open page draft past `collecting` keeps Pillow silent (as for chat drafts in progress).
- Copy (all `// draft`):
  - `pageFirst: "မင်္ဂလာပါရှင့် ဒီမှာ မီနူးကြည့်ပြီး မှာလို့ရပါတယ်ရှင့်"`
  - `pageSecond: "မီနူးကနေ မှာရင် ပိုမြန်ပါတယ်ရှင့် နှိပ်ပြီး မှာပေးပါရှင့်"`
  - `pageButton: "Order · မှာမယ်"`
  - `kpayPage: "KPay နဲ့ ဆက်လုပ်ပေးပါမယ်ရှင့် admin က ဒီမှာ ပြန်ဖြေပေးပါမယ်ရှင့်"`
  - `pageTimeout: "ခဏစောင့်ပေးပါရှင့် admin က ဒီမှာ ဆက်ကူညီပေးပါမယ်ရှင့်"`

  The stamp wording for the second message waits for part 3 (no stamps yet).

- [ ] **Step 1: Write the failing tests:**
  - `services.test.ts` `sendButton body`: with fetch stubbed, the JSON has `attachment.payload.template_type 'button'` and `buttons[0].url` equal to the url.
  - `lines.test.ts`: the new lines end with `ရှင့်` and contain no `။` (the existing rule test covers them once added to `SAY.my`).
  - The Settings test: the mode choice saves `mode`.

- [ ] **Step 2:** Run `deno test && npx vitest run <settings test>`.
  Expected: FAIL.

- [ ] **Step 3:** Implement.

- [ ] **Step 4:** Run the same command.
  Expected: PASS.

- [ ] **Step 5:** Commit `feat(pillow): order page button mode`.

### Task 7: The order site scaffold and screen routing

**Files:**
- Create: `order.html`, `src/order/main.jsx`, `src/order/App.jsx`, `src/order/api.js`, `src/order/i18n.js`, `src/order/order.css`, `src/order/logic.js`, `src/order/__tests__/logic.test.js`, `order-site/netlify.toml`
- Modify: `vite.config.js` (input `order: "order.html"`; dev middleware rewriting `/o/` to `/order.html`, like `trackPage`)

**Interfaces:**
- Consumes: `order_page_menu`, `order_page_state` and the routes (Tasks 2, 5).
- Produces:
  - In `api.js`: `readMenu(token)`, `readState(token)`, `act(path, token, body)` (JSON) and `uploadSlip(token, file, pay)` (multipart). There is one anon client like `src/api/track.js`. Actions go to `${VITE_SUPABASE_URL}/functions/v1/messenger/page/<path>`.
  - In `logic.js`:
    - `screenFor(state, menu, local): 'closed'|'home'|'category'|'cart'|'place'|'waiting'|'pay'|'request'|'placed'|'in_chat'|'expired'`;
    - `isOpen(menu, now)`, using `hoursOf` / `isAnswering` from `src/utils/pillowHours.js`;
    - `partOf(now_bkk): 'day'|'night'` (night from 18:00);
    - `visibleItems(menu, part)` (a dish tagged only for the other part is hidden; same rule as `menuPart` in `shop.ts`).
  - The URL is `/o/<token>`.
  - `order-site/netlify.toml`: `[build] command = "npm run build"`, `publish = "dist"`, redirects `/o/*` → `/order.html` 200, and every other path → `/order.html` 200. Damian creates the second Netlify site from this repo with Package directory `order-site` and its own domain.
- `screenFor` rules (in order):
  - `menu == null` → `expired`;
  - not open and no draft past `collecting` → `closed`;
  - 409 `in_chat` → `in_chat`;
  - status `placed` → `placed`;
  - `slip_wait` → `request`;
  - `pay_wait` → `pay`;
  - `stock_wait`/`fee_wait` → `waiting` (only once a place is chosen; before that `place`);
  - `handover` → `in_chat`;
  - otherwise `local.screen` (home, category, cart or place).

- [ ] **Step 1: Write the failing Vitest** `logic.test.js`. One test per `screenFor` rule above, plus `partOf('17:59') === 'day'`, `partOf('18:00') === 'night'`, and `visibleItems` hiding a `['night']` dish by day.

- [ ] **Step 2:** Run `npx vitest run src/order`.
  Expected: FAIL.

- [ ] **Step 3: Implement the scaffold** (App switches screens by `screenFor`; screens are stubs for now). `npm run build` must emit `dist/order.html`.

- [ ] **Step 4:** Run `npx vitest run src/order && npm run build`.
  Expected: PASS, with `dist/order.html` present.

- [ ] **Step 5:** Commit `feat(order-page): site scaffold and screen routing`.

### Task 8: Menu screens and the dish pop-up (mockup 1, 2, 3, 3b)

**Files:**
- Create: `src/order/screens/Home.jsx`, `src/order/screens/Category.jsx`, `src/order/components/DishSheet.jsx`, `src/order/components/CartBar.jsx`
- Modify: `src/order/logic.js`, `src/order/__tests__/logic.test.js`, `src/order/order.css`, `src/order/i18n.js`

**Interfaces:**
- Produces:
  - `cart` state in `App` (`PageLine[]` plus display names), kept in `sessionStorage` under `order:<token>` so a reload keeps it.
  - In `logic.js`:
    - `sheetState(item, picks) → {missing: string|null, price: number}`. `missing` is the first required step's label (e.g. `"Pick a curry"`). `price` is (base + Σ picked extras) × qty, for display only.
    - `addCap(item, cart) → number`: how many more can be added (`left` minus what's in the cart; Infinity when uncounted).
    - `categoryColour(key)` returns `#ffc21a`, `#f39c12`, `#9cc46b`, `#e8a77a` in that order for the categories as listed; others cycle.
- Build exactly the mockup:
  - **Home:** navbar with the logo on the line, open status, Popular (image `order-page/popular.webp` from public storage, placeholder colour if missing, `loading="lazy"`), then category cards (image `order-page/cat-<key>.webp`, a gradient of `--c` from the right). The stamp strip is not rendered (part 3).
  - **Category:** list rows, `Add-ons ›` for `requires_addon`/extras/combo, `"N left"` tag when `left` ≤ 5, `Sold out today` when `left` = 0 or inactive, and `On hold` (greyed) when `held`.
  - **DishSheet:** groups with status chips, free sides pre-ticked, the disabled CTA naming what's missing, a note with `dish_notes` chips, the stepper capped by `addCap`.

- [ ] **Step 1: Write the failing tests:**
  - `sheetState missing curry`: a combo with an unpicked step 1 → `{missing: 'Pick a curry'}`.
  - `sheetState price`: base 99 + egg 10, qty 2 → 218.
  - `addCap`: left 3 with 1 in the cart → 2; uncounted → Infinity; held → 0.

- [ ] **Step 2:** Run `npx vitest run src/order`.
  Expected: FAIL.

- [ ] **Step 3:** Implement the screens.

- [ ] **Step 4:** Run `npx vitest run src/order && npm run lint`.
  Expected: PASS.

- [ ] **Step 5:** Commit `feat(order-page): home, category list and dish pop-up`.

### Task 9: Flow screens (mockup 4–10) with the ticket

**Files:**
- Create: `src/order/screens/{Cart,Place,Waiting,Pay,Request,Placed,Closed}.jsx`, `src/order/components/Ticket.jsx`
- Modify: `src/order/logic.js`, tests, css, i18n

**Interfaces:**
- Consumes: `act`, `uploadSlip`, `readState` (Task 7), `quote` from the state (Task 2).
- Produces:
  - `ticketRows(state) → {head:[[l,r]], items:[{qty, name, total, extras?: string, note?: string}], totals:[[l,r]], footer: string}`. Values:
    - head: `Order No: after payment`, `Table: Delivery|Takeaway`, `Phone`, `Address`;
    - totals: `Subtotal`, `Delivery fee +N` (only when > 0), `TOTAL`, `Payment` = `PromptPay`/`TrueMoney`/`At the shop`;
    - footer: `Delivery` or `Takeaway`.
    - These match `printKitchenTicket` in `/Users/damianaung/Code/print-bridge/index.js` (read only).
  - `holdLine(state, now) → string|null`, e.g. `"ဖက်တီးထမင်း ၃ ပွဲ ကို 14:35 အထိ ချန်ထားပေးပါတယ်ရှင့် · Kept for you until 14:35"` (the time in Bangkok, HH:mm; Burmese digits for the count). Null with no live hold.
  - `usePoll(token, active)`: re-reads the state every 3 s while the screen is waiting, request or placed-pending, and on `visibilitychange`.
- Screens as in the mockup:
  - **Cart:** the greyed `sold_out` lines with remove; over-count lines capped with a note; Continue → `/page/cart`.
  - **Place:** Deliver/Pick up, the saved place, Nearby buttons from `menu.nearby`, New place (text field, part 1); Continue → `/page/place`.
  - **Waiting:** the ripple, one line per pending check, no countdown.
  - **Pay:** tabs from `pay_ways`, the QR image from the `pillow` bucket, the amount, `holdLine`, upload, KPay, "Pay at the shop" for pickup (→ `/page/cod`), and the Ticket.
  - **Request:** ticks, usual chips, text; Send → `/page/notes`.
  - **Placed:** seal, number, Track → `/track/<track_token>` on the admin site. No stamp card (part 3).
  - **Closed** and **in_chat** ("an admin will continue in Messenger").

- [ ] **Step 1: Write the failing tests:**
  - `ticketRows delivery`: the mockup's example (2 lines, fee 20, PromptPay) gives exactly the mockup's rows, including `+20` and the TOTAL 258.
  - `ticketRows pickup cod`: no fee row; Payment `At the shop`; footer `Takeaway`.
  - `holdLine`: a hold until 07:35Z → `"… 14:35 …"`; none → null.

- [ ] **Step 2:** Run `npx vitest run src/order`.
  Expected: FAIL.

- [ ] **Step 3:** Implement.

- [ ] **Step 4:** Run `npx vitest run src/order && npm run lint && npm run build`.
  Expected: PASS.

- [ ] **Step 5:** Commit `feat(order-page): cart, place, waiting, pay with ticket, request, placed`.

### Task 10: Counts on the POS and in Settings

**Files:**
- Modify: `src/api/menu.js` (`listMenuItems` adds `left` and `held` per item from `stock_left()`, divided by uses through the dish's sources)
- Modify: `src/components/orders/new/MenuCard.jsx`, `src/components/orders/new/newOrderLogic.js` (+ tests)
- Modify: the shared item editor and the dish editor in `src/components/menu/` and `src/components/settings/` (find with `grep -rlE "saveSharedItem|requires_stock_check" src/components`)
- Modify: `src/api/sharedItems.js` (`uses` per linked dish; `setStock(kind, id, count)` → rpc `set_stock`)

**Interfaces:**
- Consumes: `stock_left`, `set_stock` (Task 1).
- Produces:
  - `canAdd(item, cartQty) → boolean` in `newOrderLogic.js`: false when `held` or `cartQty >= left`.
  - The POS MenuCard shows `N left` (≤ 5), `On hold`, or sold out (0), and its + is disabled when `!canAdd`.
  - The shared item editor gets a "Uses" number per linked dish (1–9) and a "Left today" field (blank = unknown).
  - The dish editor gets "Left today" when it is stock-check and has no shared item.

- [ ] **Step 1: Write the failing tests:** `canAdd` cases (left 3 with 3 in the cart → false; held → false; uncounted → true); a MenuCard render test showing `2 left` and a disabled +; a shared item editor test saving `uses: 2`.

- [ ] **Step 2:** Run `npx vitest run src/components`.
  Expected: FAIL.

- [ ] **Step 3:** Implement.

- [ ] **Step 4:** Run `npm test`.
  Expected: the whole suite passes.

- [ ] **Step 5:** Commit `feat(pos): stock counts on the menu, uses and counts in Settings`.

### Task 11: Smaller photos

**Files:**
- Modify: `src/api/storage.js` (+ `src/api/__tests__/storage.test.js`)

**Interfaces:**
- Produces:
  - `fitSize(w, h, max = 600) → {w, h}`: keeps the aspect ratio and never upscales.
  - `uploadImage` converts to WebP at quality 0.82 through a canvas (`createImageBitmap`) when the file is an image, and uploads with `cacheControl: '31536000'`. A non-image file, or a browser without canvas WebP support, uploads as before.

- [ ] **Step 1: Write the failing tests:** `fitSize(1200, 900)` → `{w:600, h:450}`; `fitSize(400, 300)` → unchanged; `uploadImage` passes `cacheControl '31536000'` (Supabase client stubbed).

- [ ] **Step 2:** Run `npx vitest run src/api`.
  Expected: FAIL.

- [ ] **Step 3:** Implement.

- [ ] **Step 4:** Run `npm test`.
  Expected: PASS.

- [ ] **Step 5:** Commit `feat(photos): resize uploads to 600px WebP with a one-year cache`.

### Task 12: Whole-flow rehearsal and docs

- [ ] **Step 1:** Run `supabase db reset && supabase test db && (cd supabase/functions/messenger && deno test) && npm test && npm run build`.
  Expected: all green; `dist/order.html` built.

- [ ] **Step 2: Local end to end** (no browser: curl against `supabase functions serve messenger`, with the Telegram calls pointed at the ngrok test webhook only if Damian runs it). Cover:
  - a page draft with a shared-item dish at unknown count → a count question;
  - answer 3 → hold;
  - place nearby → `pay_wait`;
  - slip → `slip_wait`;
  - notes;
  - Paid → order with notes, `left` updated.

  Write down each status seen.

- [ ] **Step 3: Release notes** in `docs/overhaul/release-runbook.md`, a section "Order page":
  - push the 2 migrations;
  - deploy `messenger` with `ORDER_PAGE_ORIGIN` / `ORDER_PAGE_URL`;
  - create the second Netlify site (Package directory `order-site`, env `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`);
  - Damian uploads `popular.webp` and `cat-<key>.webp` to a public `order-page` bucket;
  - Pillow mode stays `gemini` until Damian flips it.

  Update PROJECT-CONTEXT.md, LOG.md and CONVERSATION.md.

- [ ] **Step 4:** Commit `docs: order page release steps`. Open the PR into `develop` once Damian approves the final review.

## Rulings to carry (decided in this plan)

- **The page's actions live on the `messenger` function** (`/messenger/page/*`), not a new function. They need `index.ts`'s draft, Telegram and say helpers, which aren't exported. A new function would mean refactoring live code.
- **Stock left is computed** (count − orders since the count − holds), not decremented. Edits, cancels and order line rewrites stay right without triggers.
- **The POS server path does not block over-count orders.** Only the POS UI disables +. The counter can still sell in a pinch, and the page's Paid path never fails on stock (money is in).
- **The slip goes to Telegram when it is uploaded,** before the special request, so a customer who never taps Send is still checked.
- **Collection images** live in a public `order-page` bucket that Damian fills by hand. There's no admin upload screen in part 1.
- **No stamp strip, stamp card or stamp wording in part 1** (part 3).

## Changes from Damian before the build (2026-12-21) — these override the tasks above

1. **Navbar:** elevated, envelope-lid style: the bar's lower edge dips to a point under the centred logo, which sits on it like a wax seal. A soft shadow. The stamp strip reads `3 / 10 stamps`.
2. **Stamps and coupons are in this build (part 3 pulled in).**
   - 1 stamp per ฿100 of food, on page orders, counted when the order is placed (not cancelled).
   - 10 stamps make 1 coupon (฿69 off; value and stamps-per-coupon in `app_settings.order_page`).
   - A Coupons page opens from the navbar.
   - In the cart the customer can apply one coupon (not stackable). It becomes the POS order's discount.
   - The Placed screen shows the stamp card with this order's stamps pressing in.
   - Stamps and coupons are computed from orders, not stored as balances.
3. **Category names are translated in the app.** Production categories are Salad, Rice, Noodles, Drink, Extra, Snack; there is no "Comfort", so the ruling is Comfort = Rice → ထမင်း. Home cards add " Menu များ" (e.g. `ထမင်း Menu များ`); the category screen never does.
4. **Dish pop-up:** group titles in the chosen language (Burmese by default). The disabled button just says `ဆက်သွားမယ်` / `Continue`.
5. **No POS quick notes in the page.** Customers type notes. The suggestions come only from this customer's own past orders.
6. **Phone number is required** unless the place is an in-house preset. In-house presets are edited in the admin app (Settings › Pillow › Delivery places), stored in `app_settings.order_page.places`, seeded from `FEES`. Pillow's typed mode keeps its `FEES` constant until it is retired.
7. **Copy:**
   - Waiting title: `Order လေးအတည်ပြုပေးနေပါတယ်`.
   - Stock line: `မှာထားတဲ့ menu တချို့ ကုန်နေလား စစ်ပေးနေပါတယ်`.
8. **Pay:** a distinct warning between the payment block and the ticket: double-check the order below before transferring.
9. **Special request:** the "No soup" tick is removed; cutlery stays.
10. **Language switch:** Burmese (default) / English, from a globe icon with a dropdown in the navbar. No bilingual text anywhere: each string, dish name and category in the chosen language (English falls back to Burmese when a dish has no English name). The choice is remembered in localStorage.
