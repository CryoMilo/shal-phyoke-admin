# Order requests in the POS: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App orders become one request the shop approves in the POS (staff count stock, admins approve, then Paid), with Telegram reduced to notices.

**Architecture:** Page drafts in `bot_orders` stay the only record (approach A). `stock_wait`/`fee_wait` become one status, `approval_wait`. The POS reads drafts through two role-checked RPCs and a private realtime topic, and acts through new `messenger/pos/<route>` routes that reuse Pillow's existing actions (`countAnswer`, `bot_place_order`, `say`, `release_holds`). A once-a-minute job drives every clock through one pure function, `clockActions`.

**Tech Stack:** React 19 + Vite (POS and order page), Supabase Postgres (pgTAP), Deno edge function `messenger` (tests in Vitest), pg_cron + pg_net, realtime broadcast, print-bridge (Node).

**Spec:** `docs/overhaul/2026-12-22-order-requests-design.md`

## Global Constraints

- Branch `feat/order-requests` from develop; PR into develop; develop → main only with Damian's go.
- Production (migrations, `messenger` deploy, Netlify deploy of this code, print-bridge on the shop laptop) only after 22:00 Mon–Sat or on Sunday, Asia/Bangkok, with Damian's explicit go. Local first: `supabase db reset` (wait for it to finish), sleep 8, `supabase test db`.
- Never the live `PILLOW_TOKEN` locally: serve with `/private/tmp/claude-501/s/731091471615/scratchpad/fn.env`.
- Roles only from the JWT's app role: admin is `public.jwt_role() = 'admin'`; "staff" is `public.jwt_role() = 'staff'` (`is_staff()` is also true for admins). Never `user_metadata`.
- Staff reads never include customer name, phone, address, prices or slip.
- No change to `print_jobs`, `printerService.js`, or how `bot_place_order` makes the order.
- The chat path (`source = 'chat'`) keeps its behaviour and Telegram buttons. Old Telegram callbacks keep working; new page messages carry no buttons and no `force_reply`.
- New Burmese customer lines are marked `// draft`, never use ရှင့် (Damian, 2026-12-22), never use ။, never address the customer (အမ/ညီမ/အကို/ကို or name).
- Clocks (spec values): stock hand-over at 2 min (setting `stock_handover`, default on); speaker at 0, 1, 2 min while with staff (every minute when hand-over is off); admin Telegram reminder every 2 min in `approval_wait` and `slip_wait`; customer asked to cancel at 10 min; automatic cancel at 15 min from entering the stage, reason "Sorry we are not able to serve now"; `pay_wait` expires 30 min after approval (the 10-min clock is the shop's slip check). No COD from app orders; PromptPay QR or TrueMoney QR (Damian, 2026-12-22).
- Held stock: from the count (and from approval for stock already counted) until Paid; released on every cancel, withdraw, timeout and expiry.
- POS screens follow the approved mockups exactly (Task 1). Every POS screen goes through the impeccable skill.
- Do not run prettier. `grep -E` for alternation. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Two devices act at once (a staff count lands as the 2-min hand-over fires; Approve and Cancel tapped together; Paid tapped as the 15-min cancel fires): exactly one wins, the customer gets one message, nothing is placed after a cancel.
2. A request whose dishes all have known counts (no check) or pickup (no fee): Approve is enabled at once; no stock-check section appears for staff.
3. The customer taps Change order while an admin has the sheet open: the admin's Approve is refused ("no longer waiting") and the tile leaves.
4. A shared item used by two dishes in one request: the count bar shows the shared item once with both dishes; the saved count is the shared item's.
5. A staff account calling `order_requests()` or an admin-only `pos` route, or an anon caller: refused, and the staff RPC never returns customer fields.

Each line has a test in the task named after it.

---

### Task 1: Mockups (stop for Damian's approval)

**Files:**
- Create: `docs/overhaul/mockups/2026-12-22-order-requests.html`

- [ ] **Step 1:** Run the impeccable skill (`shape`) for: the admin Order requests page (tile grid in the delivery-tile shape, colour per stage: orange = shop must act, blue = waiting on customer, grey = cancelled/expired; time in stage; Reminded mark), the request sheet in its three stages (To approve with Stock/Fee/Approve/Cancel…, Waiting for payment, Slip to check), the Cancel reason box, the staff Stock Check Request section with the count bar (shared item + its dishes, ✅ Enough per row, Send), the Settings › Pillow toggle, and the customer's approval wait (Change order, the 10-min "cancel or wait 5 more minutes" prompt) and the expired screen. Use the POS's existing components and theme; the customer screens use the order page's look.
- [ ] **Step 2:** Create the artifact from the mockup file and send it to Damian. Stop. Build Tasks 6–9 only after his approval; record his changes in the ledger.

### Task 2: Database

**Files:**
- Create: `supabase/migrations/20261224100000_order_requests.sql`
- Test: `supabase/tests/database/order_requests.test.sql`

**Interfaces:**
- Produces:
  - `bot_orders.status` also `'approval_wait'`; columns `stage_at timestamptz`, `count_with text check (count_with in ('staff','admin'))`, `count_at timestamptz`, `sounded int not null default 0`, `nudged_at timestamptz`, `extended boolean not null default false`, `ask_cancel boolean not null default false`, `approved_by text`.
  - `bot_orders_one_open` unchanged in meaning (`approval_wait` is open).
  - `bot_events.kind` also `'request', 'approved', 'withdrawn', 'expired', 'timed_out'`.
  - `public.draft_quote(p_draft uuid) returns jsonb`: the quote `order_page_state` builds today (lines minus sold_out, fee, coupon), service role only.
  - `public.order_requests() returns jsonb` (security definer; raises `42501` unless `jwt_role() = 'admin'`): array, newest first, of page drafts in `approval_wait`, `pay_wait`, `slip_wait`, plus `cancelled`/`expired` updated in the last 2 minutes. Each: `id, status, messenger_name, items, sold_out, fulfilment, address, phone, fee, fee_done, fee_needed (fulfilment = 'delivery' and fee_done is not true), asks, count_with, count_at, stage_at, reminded_at, ask_cancel, extended, pay, slip_url, cancel_reason, quote (draft_quote), updated_at`.
  - `public.stock_checks() returns jsonb` (raises `42501` unless `jwt_role() = 'staff'`): array of `{ id, count_at, asks: [{ index, kind, source_id, name, need, answered, dishes: [{ name, uses }] }] }` for `approval_wait` page drafts with `count_with = 'staff'` and an unanswered ask. `dishes` lists this draft's dishes drawing on a shared source with their `menu_item_shared_items.uses` (empty for a dish source). No other fields.
  - `public.keep_holds(p_draft uuid, p_needs jsonb, p_minutes int) returns void` (service role): for each `{kind, source_id, qty}` whose source has a count (`stock_count is not null`), upsert one hold for the draft with `until = now() + make_interval(mins => p_minutes)`. Callers: count 20, approve 35 (30 to pay + slack), slip 20.
  - `public.shop_sound(p_sound text, p_title text) returns void` (service role): `realtime.send(jsonb_build_object('sound', p_sound, 'title', p_title), 'play_sound', 'shop-sound-alerts', false)`.
  - Trigger on `bot_orders` (insert/update, `source = 'page'`): `realtime.send(jsonb_build_object('id', new.id, 'status', new.status, 'op', tg_op), tg_op, 'shop:requests', true)`; policy `"shop requests: pos receive"` on `realtime.messages` for `realtime.topic() = 'shop:requests' and (select public.can_use('pos'))`.
  - `order_page_timeouts()` rewritten: when any page draft is in `approval_wait`, `pay_wait` or `slip_wait`, one `net.http_post` to `/functions/v1/messenger/event` with body `{"kind":"request_clock"}`; `order_page_late()` dropped.

- [ ] **Step 1: Write the failing pgTAP test** `order_requests.test.sql`, `plan(10)`:
  - `approval_wait` is a valid status and blocks a second open draft for the same psid;
  - the new columns exist (`has_column` for `stage_at`, `count_with`, `sounded`);
  - as an admin JWT (`set local request.jwt.claims = '{"role":"authenticated","app_metadata":{"role":"admin"}}'`), `order_requests()` returns the seeded `approval_wait` draft with `fee_needed = true` for a delivery draft with `fee_done` null;
  - as staff, `order_requests()` throws `42501` (Review Focus 5);
  - as staff, `stock_checks()` returns the draft with one ask and its text contains neither the seeded customer name nor the address (Review Focus 5);
  - a shared source used by two dishes in the draft returns both in `dishes` with their `uses` (Review Focus 4);
  - as admin, `stock_checks()` throws `42501`;
  - `keep_holds(…, 20)` with one counted and one uncounted source creates exactly one hold, `until` between 19 and 21 minutes ahead;
  - a `request` event can be logged.
- [ ] **Step 2:** `supabase db reset` (wait for it), sleep 8, `supabase test db`. Expected: `order_requests.test.sql` fails (status check / missing functions).
- [ ] **Step 3:** Write the migration per Interfaces. Grants: `order_requests()` and `stock_checks()` to `authenticated` only; the rest to `service_role` only; revoke from `public, anon`.
- [ ] **Step 4:** Reset, sleep 8, `supabase test db`. Expected: all files PASS.
- [ ] **Step 5:** Commit `feat(order-requests): database for requests, POS reads, holds, clock`.

### Task 3: Pure rules (page.ts)

**Files:**
- Modify: `supabase/functions/messenger/page.ts`
- Test: `supabase/functions/messenger/page.test.ts`

**Interfaces:**
- Consumes: Task 2 columns.
- Produces:
  - `type ClockAction = "sound" | "handover" | "nudge" | "ask_cancel" | "timeout" | "expire"`.
  - `clockActions(d: ClockDraft, now: Date, handover: boolean): ClockAction[]` with `ClockDraft = { status: string; stage_at: string | null; count_with: "staff" | "admin" | null; count_at: string | null; counting: boolean; sounded: number; nudged_at: string | null; ask_cancel: boolean }` (`counting` = an ask is unanswered).
  - `approvable(d: { asks: StoredAsk[]; fulfilment: string | null; fee_done: boolean | null; stock_done: boolean | null }): boolean`: no unanswered ask, stock not short, and fee done unless pickup.
  - `editingOrder` now true only for a page draft in `collecting`.
  - `cartBlock`: `first_waiting` when any row is `approval_wait`, `pay_wait` or `slip_wait`; `unfinished` adds `approval_wait`, drops `stock_wait`/`fee_wait`.
  - `remindDue(stageAt, remindedAt, now)` keeps its 3-minute rule, now fed `stage_at`.
  - `sourceNeeds(items: PageItem[], sources: Record<string, Source[]>): { kind: string; source_id: string; qty: number }[]`: quantity × uses summed per source (the sum `asks` already does, without the `left` filter).

- [ ] **Step 1: Write failing tests** (`describe("clockActions")`, with `t0 = 2026-12-22T03:00:00Z`):
  - staff count, hand-over on: at 0:30 with `sounded 0` → `["sound"]`; at 1:05 with `sounded 1` → `["sound"]`; at 2:05 with `sounded 2` → `["sound","handover"]`; at 3:05 with `count_with "admin"`, `sounded 3` → no `sound`.
  - hand-over off: at 4:05, `sounded 4` → `["sound"]`, never `handover`.
  - `approval_wait`, `stage_at` t0: at 2:00 with `nudged_at` null → includes `nudge`; at 3:00 with `nudged_at` 2:00 → no `nudge`; at 4:00 → `nudge`; at 10:00 with `ask_cancel false` → includes `ask_cancel`; at 15:00 → `["timeout"]` only.
  - `slip_wait` behaves the same for nudge/ask_cancel/timeout and never `sound`/`handover`.
  - `pay_wait`: at 29:59 → `[]`; at 30:00 → `["expire"]`; never `nudge` or `ask_cancel`.
  - `approvable`: pickup with all asks answered → true; delivery with `fee_done null` → false; an ask with `answer null` → false; `stock_done false` → false; no asks, nearby place (`fee_done true`) → true (Review Focus 2).
  - `cartBlock([{status:"approval_wait",…}])` → `first_waiting`; `editingOrder({source:"page",status:"approval_wait"})` → false; `editingOrder({source:"page",status:"collecting"})` → true.
  - `sourceNeeds`: two lines (qty 2 and 1) on one shared source with uses 2 and 1 → `[{kind:"shared", source_id, qty:5}]`.
- [ ] **Step 2:** `npx vitest run supabase/functions/messenger/page.test.ts`. Expected: FAIL (functions missing, old cap assertions).
- [ ] **Step 3:** Implement in `page.ts`. Update the existing `editingOrder`/`cartBlock` tests to the new statuses (rulings in the ledger).
- [ ] **Step 4:** Same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(pillow): request clock and approval rules`.

### Task 4: Pillow server (customer routes, POS routes, clock, notices)

**Files:**
- Modify: `supabase/functions/messenger/index.ts`, `supabase/functions/messenger/lines.ts`, `supabase/functions/messenger/flow.ts` (notice texts only)
- Test: `supabase/functions/messenger/lines.test.ts`; rehearsal script `/private/tmp/claude-501/s/996847428827/scratchpad/requests.sh`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces (customer routes, `messenger/page/<route>`, all answer with fresh state):
  - `cart`: saves lines as today, caps by known counts (`over` 422 as today), status `collecting`, sends **no** asks.
  - `place` (the Request order): from `collecting` only; saves place as today, works out `asks` (dishes marked `requires_stock_check` with no count) and the fee need; sets `status 'approval_wait'`, `stage_at now`, and when asks exist `count_with 'staff'`, `count_at now`, `sounded 1`; calls `shop_sound('stock_check','Stock check')` when asks exist; Telegram notices "New order request" (+ "Stock check: …" to `chatFor("stock")`); logs `request`.
  - `withdraw` (Change order): from `approval_wait`; status `collecting`, clears `asks`/`count_with`/`count_at`/`stage_at`, `release_holds`, notice "Withdrawn by the customer", logs `withdrawn`.
  - `cancel` (customer Cancel order): from `approval_wait`, `pay_wait`, `slip_wait`; status `cancelled`, `cancel_reason null`, `release_holds`, notice; logs `cancelled`.
  - `extend` (Wait 5 more minutes): from `approval_wait`/`slip_wait` with `ask_cancel`; sets `extended true`; notice "Customer chose to wait 5 more minutes".
  - `remind`: allowed in `approval_wait` and `slip_wait` when `remindDue(stage_at, reminded_at)`; notice "Customer is waiting · <stage>", no buttons.
  - `slip`: from `pay_wait`; status `slip_wait`, `stage_at now`, `nudged_at null`, `ask_cancel false`, `keep_holds`; notice photo "Slip to check · ฿total" with **no** buttons.
  - `cod`: removed; `pageCod` and the page's COD option go (no COD from app orders).
  - `kpay`: unchanged (handover).
  - `coupon`, `notes`: allowed statuses become `collecting` (coupon) and unchanged for notes.
- Produces (POS routes, `messenger/pos/<route>`, body JSON with `draft`; header `Authorization: Bearer <user JWT>`):
  - `posUser(req): Promise<{ role: "admin" | "staff"; by: string } | null>`: `serviceClient().auth.getUser(jwt)`, role from `app_metadata.role`, `by = app_metadata.username ?? email`. No user or other role → 401.
  - `count {draft, index, n: number | "yes"}`: staff only while `count_with = 'staff'`, admin only while `count_with = 'admin'`, else 409 `{code:"not_yours"}`; calls `countAnswer`; then `keep_holds(sourceNeeds(...))`. Stock short → status back to `collecting` with `sold_out`, as `countAnswer` does today, and the customer page shows the gone lines.
  - `fee {draft, fee}` (admin): `approval_wait` only; `fee 0–999`; sets `fee`, `fee_done true`.
  - `approve {draft}` (admin): `approval_wait` and `approvable` else 409 `{code:"not_ready"}` / `{code:"no_longer"}`; status `pay_wait`, `stage_at now`, `approved_by`, `keep_holds`; `say(SAY.my.approved)`; notice; logs `approved`.
  - `paid {draft}` (admin): the existing Paid branch of `onTelegram` moved into `placeDraft(db, d, by)` and called from both; 409 unless `slip_wait`. The Telegram `cod` branch stays only for page drafts already waiting at release.
  - `cancel {draft, reason?}` (admin): any of `approval_wait`, `pay_wait`, `slip_wait`; same effect as today's confirmed cancel (`cancelled`, reason or null, `release_holds`, `say` reason or `cancelNoReason`), via a shared `cancelDraft(db, d, by, reason)` that the Telegram `xr:` branch also calls; it sends the notice "Cancelled (by): reason".
  - Every state change uses `saveIfUnchanged` (or `save`'s status guard) so the loser of a race gets 409 `{code:"no_longer"}` and sends nothing (Review Focus 1, 3).
- Produces (clock): `onEvent` kind `request_clock` → `requestClock(db)`: reads page drafts in `approval_wait`, `pay_wait`, `slip_wait` and `app_settings.pillow.stock_handover` (default true); per draft runs `clockActions` and applies, each write guarded by `saveIfUnchanged`:
  - `sound`: `shop_sound('stock_check','Stock check')`, `sounded + 1`;
  - `handover`: `count_with 'admin'`, notice "Stock check passed to admins";
  - `nudge`: notice "Order request waiting to approve · N min" / "Payment waiting to check · N min", `nudged_at now`;
  - `ask_cancel`: `ask_cancel true`, notice;
  - `timeout`: `cancelDraft(..., by "Pillow", reason SAY.my.notServing)`, logs `timed_out`;
  - `expire`: status `expired`, `release_holds`, `say(SAY.my.payExpired)`, notice "Expired: no payment in 30 minutes", logs `expired`.
  - `keep_holds` at **approve** covers stock counted earlier (no new check), per the spec's "held from approval".
- New lines in `lines.ts` (my `// draft`, en): `approved` ("Your order is approved, please pay on the page"), `notServing` (en exactly "Sorry we are not able to serve now"), `payExpired` ("The order expired because payment didn't arrive in 30 minutes"). Notice texts in English.
- Removed for page drafts: `sendAsks`' Telegram buttons and the fee question (`pagePlace`), `pageTimeout` and its handover. Old callbacks remain for messages already sent.

- [ ] **Step 1: Write failing tests** in `lines.test.ts`: `SAY.en.notServing === "Sorry we are not able to serve now"`; every new `SAY.my` line contains neither `ရှင့်` nor `။`.
- [ ] **Step 2:** `npx vitest run supabase/functions/messenger`. Expected: FAIL.
- [ ] **Step 3:** Implement the routes, `posUser`, `placeDraft`, `cancelDraft`, `requestClock`. Route `/pos/` in the main handler beside `/page/`. CORS for the POS origin as the page routes do.
- [ ] **Step 4:** Vitest PASS; then the rehearsal: reset the local stack, serve `messenger` with the safe env, and run `requests.sh`, which with curl and `psql` checks:
  - cart → place: status `approval_wait`, asks saved, `sounded 1`;
  - a staff JWT `count` → asks answered, a hold `until` ≈ +20 min; an admin `count` while `count_with 'staff'` → 409 `not_yours`;
  - `order_page_timeouts()` after setting `count_at` to −2:05 → `count_with 'admin'` (hand-over);
  - `approve` before the fee on a delivery → 409 `not_ready`; `fee 20` then `approve` → `pay_wait`;
  - `withdraw` racing `approve` (two curls in parallel) → exactly one succeeds (Review Focus 3);
  - slip → `slip_wait`; `paid` and admin `cancel` in parallel → one wins; if `paid` won, an order exists and the draft is `placed` (Review Focus 1);
  - `stage_at` set to −15:00 in `approval_wait` then the clock → `cancelled` with reason `notServing`;
  - `pay_wait` with `stage_at` −30:00 → `expired`, holds 0;
  - a staff JWT on `approve` → 401/403.
  Expected: every line prints `ok`.
- [ ] **Step 5:** Commit `feat(pillow): order requests: one approval, POS routes, notices only, request clock`.

### Task 5: Customer order page

**Files:**
- Modify: `src/order/logic.js`, `src/order/App.jsx`, `src/order/screens/Flow.jsx`, `src/order/i18n.js`, `src/api/orderPage.js`
- Test: `src/order/__tests__/logic.test.js`

**Interfaces:**
- Consumes: Task 4 routes (`withdraw`, `cancel`, `extend`) via `act(token, route, body)`.
- Produces: `screenFor` stages: `approval_wait` → `"waiting"` (browse to home/category/coupons/cart allowed, as `slip_wait`); `pay_wait` → `"pay"` (no edit path: `local.edit` removed); own `expired` draft → `"lapsed"`; `watches` true in `approval_wait` and `pay_wait`.

- [ ] **Step 1: Write failing tests:** `screenFor` with `approval_wait` → `waiting`; with `approval_wait` and `local.browse` on `cart` → `cart`; `pay_wait` with `local.edit` on `cart` → `pay`; the visit's own `expired` draft → `lapsed`; `watches("pay", {draft:{status:"pay_wait"}})` → true.
- [ ] **Step 2:** `npx vitest run src/order`. Expected: FAIL.
- [ ] **Step 3:** Implement: Place screen's button says **Request order**; `Waiting` shows "Waiting for the shop to approve", **Change order** (→ `withdraw`, back to cart) and, when `draft.ask_cancel && !draft.extended`, the prompt **Cancel** / **Wait 5 more minutes**; `Pay` keeps today's layout (QR choice PromptPay/TrueMoney from `state.ways`, amount, upload, warning, `Ticket`); its hold line becomes `pay_left` "Order cancels in {time}" (`stage_at` + 30); adds **Cancel**; no COD button; `Confirming` shows the same prompt when `ask_cancel`; new `Lapsed` screen; remove the stock/fee wait copy. Every cancel button is soft red; the customer's says "Cancel" in both languages (Damian, 2026-12-22). New i18n keys marked `// draft`: `wait_approve`, `change_order`, `cancel_order`, `ask_cancel`, `wait_more`, `lapsed`, `pay_left`. Exact layout from the approved mockup.
- [ ] **Step 4:** Same command PASS; `npm run build` succeeds.
- [ ] **Step 5:** Commit `feat(order-page): one request, one wait, change or cancel`.

### Task 6: POS data and the count bar

**Files:**
- Create: `src/api/requests.js`, `src/components/requests/countLogic.js`, `src/components/requests/CountBar.jsx`
- Test: `src/components/requests/__tests__/countLogic.test.js`

**Interfaces:**
- Produces:
  - `listRequests(): Promise<Request[]>` (rpc `order_requests`), `listStockChecks(): Promise<Check[]>` (rpc `stock_checks`), `posAct(route: string, body: object): Promise<void>` (fetch `${VITE_SUPABASE_URL}/functions/v1/messenger/pos/${route}` with the session's access token; non-2xx throws `ApiError` with the server `code`).
  - `subscribeRequests(onChange)`: `subscribeShop("shop:requests", onChange)`.
  - `countRows(check): Row[]` with `Row = { index, name, need, shared: boolean, dishes: { name, uses }[] }`; `dishFigure(shared: number, dishes): number` = min over dishes of `Math.floor(shared / uses)`; `sharedFigure(dish: number, uses: number): number` = `dish * uses`.
  - `<CountBar check onSend({index, n}[]) busy />`: one row per ask; a shared ask shows its dishes beneath with live figures; each row has a number box and **✅ Enough**; **Send** posts one `count` per row in order.

- [ ] **Step 1: Failing tests:** `dishFigure(6, [{uses:2}]) === 3`; `dishFigure(7, [{uses:2},{uses:3}]) === 2`; `sharedFigure(3, 2) === 6`; `countRows` keeps ask order and marks `shared` from `kind`.
- [ ] **Step 2:** `npx vitest run src/components/requests`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command PASS.
- [ ] **Step 5:** Commit `feat(pos): order request data and the count bar`.

### Task 7: Admin Order requests page

**Files:**
- Create: `src/pages/OrderRequests.jsx`, `src/components/requests/RequestTile.jsx`, `src/components/requests/RequestSheet.jsx`, `src/components/requests/requestLogic.js`
- Modify: `src/router.jsx`, `src/components/shell/nav.js`, `src/api/settings.js` (`/order-requests` always for admin, in `ADMIN_ONLY`), `src/utils/roles.js` (none expected; confirm)
- Test: `src/components/requests/__tests__/requestLogic.test.js`

**Interfaces:**
- Consumes: Task 6.
- Produces: `tileOf(r, now): { tone: "act" | "wait" | "done"; badge: string; minutes: number; reminded: boolean }` (`act` for `approval_wait`/`slip_wait`, `wait` for `pay_wait`, `done` for cancelled/expired; minutes from `stage_at`; reminded when `reminded_at > stage_at`); `needsAdmin(list): number` (count of `act` tiles, for the nav badge).

- [ ] **Step 1: Failing tests** for `tileOf` (each status, minutes, reminded) and `needsAdmin`.
- [ ] **Step 2:** `npx vitest run src/components/requests`. Expected: FAIL.
- [ ] **Step 3:** Implement the page per the mockup: grid of `RequestTile`, live via `subscribeRequests` (refetch on any message and on `RESYNC`), a 30-s tick for minutes; `RequestSheet` per stage: To approve (Stock: "Waiting for staff to count · m:ss" until `count_with = 'admin'`, then `CountBar`; Fee: quick buttons from `app_settings.order_page.places` fees, distinct, plus a number box, shown only when `fee_needed`; **Approve** disabled until `approvable`), Waiting for payment, Slip to check (slip image full width and large, line list with total, **Confirm payment**; violet stage colour); **Cancel…** with a reason box and **No reason**; a 409 shows "Already handled" and closes. Nav item "Order requests" under Orders with the `needsAdmin` badge.
- [ ] **Step 4:** Tests PASS, `npm run lint`, `npm run build`.
- [ ] **Step 5:** Commit `feat(pos): Order requests page`.

### Task 8: Staff Stock Check Request

**Files:**
- Create: `src/components/requests/StockCheckSection.jsx`
- Modify: `src/components/orders/ActiveOrdersTab.jsx` (render it first, above "Takeaway & Delivery", only when `roleOf(user).role === 'staff'`)
- Test: `src/components/requests/__tests__/StockCheckSection.test.jsx`

- [ ] **Step 1: Failing test** (Testing Library, as other component tests in the repo): with `listStockChecks` mocked to one check, the section shows the dish names and no customer text; with `[]` it renders nothing; a `posAct` 409 `not_yours` removes the check and shows "Answered on another device".
- [ ] **Step 2:** `npx vitest run src/components/requests`. Expected: FAIL.
- [ ] **Step 3:** Implement: `listStockChecks` on mount, refetch on `shop:requests` messages; one `CountBar` per check; time waiting.
- [ ] **Step 4:** PASS; lint; build.
- [ ] **Step 5:** Commit `feat(pos): staff stock check section`.

### Task 9: Settings toggle

**Files:**
- Modify: `src/pages/settings/PillowPage.jsx`
- Test: `src/pages/settings/__tests__/PillowPage.test.jsx`

- [ ] **Step 1: Failing test:** the page shows "Hand stock checks to admins after 2 min", on when `stock_handover` is missing, and toggling saves `{ ...pillow, stock_handover: false }` through the page's existing save call.
- [ ] **Step 2:** `npx vitest run src/pages/settings`. Expected: FAIL.
- [ ] **Step 3:** Implement with the page's existing switch row.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(settings): stock check hand-over switch`.

### Task 10: Speaker placeholder (print-bridge repo)

**Files (in `/Users/damianaung/Code/print-bridge`, its own branch `feat/stock-check-sound`):**
- Create: `sounds/stock_check.mp3` (copy of `sounds/phone.mp3`), `sounds/stock_check_voiceline.mp3` (copy of `sounds/phone_voiceline.mp3`)
- Modify: `delivery-pager-bridge.js` (`SOUND_MAP.stock_check`)

- [ ] **Step 1:** Copy the two files, add `stock_check: [resolve(__dirname,"sounds","stock_check.mp3"), resolve(__dirname,"sounds","stock_check_voiceline.mp3")]`, comment `// placeholder until Damian's clip`.
- [ ] **Step 2:** `node --check delivery-pager-bridge.js`. Expected: no output.
- [ ] **Step 3:** Commit in print-bridge; Damian deploys it to the shop laptop with the release.

### Task 11: Runbook, logs, final checks

**Files:**
- Modify: `docs/overhaul/release-runbook.md` (new "Order requests" section), `docs/overhaul/PROJECT-CONTEXT.md`, append `LOG.md` and `CONVERSATION.md`

- [ ] **Step 1:** Runbook: push `20261224100000_order_requests.sql`; deploy `messenger`; merge to main (both Netlify sites); print-bridge pull + restart on the shop laptop; tell staff and admins (Order requests page, Stock Check section, no more Telegram buttons for app orders); rollback = flip Pillow's mode to chat/gemini or switch Pillow off.
- [ ] **Step 2:** Before the production push, check no page draft is in `stock_wait` or `fee_wait` (`select count(*) from bot_orders where source='page' and status in ('stock_wait','fee_wait')` = 0); if any, cancel them by hand with Damian's OK. The migration's status check still allows the old values so the push can't fail on them.
- [ ] **Step 3:** Full checks: `npm test`, `npm run lint`, `npm run build`, reset + `supabase test db`, `requests.sh`. Expected: all pass.
- [ ] **Step 4:** Commit `docs: order requests runbook and logs`; final whole-branch review (fresh reviewer, Review Focus above) after Damian's hand check.
