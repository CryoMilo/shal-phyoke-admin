# Pillow after the slip: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pillow replies in Burmese only, tells every Messenger-bound delivery customer their order was delivered, survives a busy Gemini, says it is an AI before payment, keeps listening after the slip (more items, notes, delivery instructions), and admins can take a chat over from the slip message.

**Architecture:** Pure decisions stay in `flow.ts` (tested with vitest); `index.ts` wires them to the database, Messenger and Telegram; one migration adds two `bot_orders` columns and relaxes the one-open-draft index so a new draft can start while a paid one waits for Paid.

**Tech Stack:** Supabase edge function (Deno, TypeScript), Gemini REST, Telegram Bot API, Postgres + pgTAP, vitest.

**Spec:** `docs/overhaul/2026-12-21-pillow-after-slip-design.md`

## Global Constraints

- Every customer-facing line is Burmese; no ။; never address the customer (အမ/ညီမ/အကို/ကို or by name); lines end with ရှင့် (Damian's AI line is kept exactly as written).
- AI line, verbatim: `အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်\n\nPillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်\nငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်`
- Note acknowledgement, verbatim: `ဟုတ်ကဲ့ရှင့်`
- Gemini never handles amounts (unchanged).
- Thai still hands over at once (unchanged).
- Telegram taps only from the Admins group (`buttonChat`, unchanged).
- Fallback model: `gemini-3.5-flash-lite`.
- Migration on the local stack first; production only with Damian's go, after 22:00 Mon–Sat or Sunday.
- House format: `npx prettier --use-tabs --print-width 150 --bracket-same-line` on `src/**` only. Do not run prettier on `supabase/functions/messenger/*.ts` (it reflows the whole file).

## Review Focus

1. While a paid draft waits, Gemini restates the first order as "new items": the new draft must not duplicate it (Task 6 test `ignores items already in the paid order`).
2. Two drafts paid before an admin taps either Paid: the second must still be fee 0 and point at the first once it is placed (Task 6 test on `followPatch`).
3. Take over pressed, then the order is delivered: Pillow must speak again on the next order (Task 5 test `quiet ends when the order is delivered`).
4. A note typed when nothing is paid or placed ("no chilli" mid-order): stays an item note on the draft, never "ဟုတ်ကဲ့ရှင့်" (Task 4 test).
5. Gemini busy on every try: hands over once, never loops or retries more than the two extra calls (Task 2 test).

---

### Task 1: Burmese only, and "wait" said once

**Files:**
- Modify: `supabase/functions/messenger/flow.ts` (`langOf`), `index.ts` (`T`, line ~205 wait reply), `bot.ts` (system prompt: reply language), `lines.test.ts`, `decide.test.ts`, `cases.json`
- Test: `supabase/functions/messenger/decide.test.ts`, `flow.test.ts`

**Interfaces:**
- Produces: `langOf(text: string): "my"` (always). `waitOnce(lastBotText: string | null, line: string): string | null` in `flow.ts`, returns `null` when the last bot message already is `line`.

- [ ] **Step 1: Write the failing tests**

```ts
it("answers a greeting in Burmese", () => expect(langOf("Hello")).toBe("my"));
it("hands over in Burmese even to English", () => expect(decide(ctx({ text: "hello?" }), null)).toMatchObject({ do: "handover", say: SAY.my.handover }));
it("says wait once", () => {
	expect(waitOnce(null, SAY.my.waiting)).toBe(SAY.my.waiting);
	expect(waitOnce(SAY.my.waiting, SAY.my.waiting)).toBeNull();
});
```
Flip existing English-reply tests (`answers in English…`) to expect `SAY.my`; `cases.json` rows with `"lang":"en"` expect Burmese.

- [ ] **Step 2:** `npx vitest run supabase/functions/messenger` → the new tests FAIL.
- [ ] **Step 3:** `langOf` returns `"my"`; `T` returns `SAY.my`; the wait branch in `index.ts` reads the latest `role = 'bot'` message and sends `waitOnce(...)` only when non-null (else silent, log nothing). System prompt: "Always write `reply` in Burmese." Leave `SAY.en` in place (dead copy is removed in a later cleanup, not here).
- [ ] **Step 4:** tests PASS; esbuild bundle check passes.
- [ ] **Step 5:** commit `feat(pillow): Burmese only; the wait line said once`.

### Task 2: Gemini retry and fallback

**Files:** Modify `supabase/functions/messenger/services.ts` (`readMessage`); Test `services.test.ts` (create if absent; mock `fetch` with `vi.stubGlobal`).

**Interfaces:**
- Produces: `attempts(model: string): string[]` → `[model, model, "gemini-3.5-flash-lite"]` (no duplicate lite when `model` is lite: `[lite, lite]`). `retryable(status: number): boolean` → true for 429, 500, 503, 599 (timeout).

- [ ] **Step 1: Failing tests:** `attempts("gemini-3.5-flash")` equals the 3-item list; `attempts("gemini-3.5-flash-lite")` has length 2; `readMessage` with fetch returning 503, 503, then 200 returns the reading and calls fetch 3 times with the lite model last; with 503 three times returns `null` after exactly 3 calls; a 400 returns `null` after 1 call.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** loop over `attempts(model)`; per call `AbortSignal.timeout(12_000)`; 1500 ms pause before the second call only; stop on success or a non-retryable status. Log each failure line as today (`messenger gemini <status> …`). Token logging uses the model that answered.
- [ ] **Step 4:** PASS. **Step 5:** commit `fix(pillow): retry a busy Gemini, then the lite model`.

### Task 3: The AI line before paying

**Files:** Modify `lines.ts` (`my.aiNote`), `flow.ts` (`summaryPlan`), `index.ts` (step handler next to `"receipt"`); Test `flow.test.ts`, `lines.test.ts`.

**Interfaces:** Produces step name `"ai_line"`.

- [ ] **Step 1: Failing tests:** every `summaryPlan(...)` result (PromptPay QR, TrueMoney, KPay, COD nearby, COD far) has `"ai_line"` right after `"receipt"`; `SAY.my.aiNote` equals the Global Constraints text exactly.
- [ ] **Step 2:** FAIL. **Step 3:** add the line and the step; `index.ts` sends `T(d).aiNote` for `"ai_line"`. **Step 4:** PASS. **Step 5:** commit `feat(pillow): say it's an AI before payment`.

### Task 4: Notes and delivery instructions after paying

**Files:** Modify `services.ts` (`INTENTS` + prompt line), `flow.ts` (`Ctx`, `Action`, `decide`, new `adminNote`), `lines.ts` (`my.noted`), `index.ts` (`act` for `do: "note"`); Test `decide.test.ts`, `flow.test.ts`.

**Interfaces:**
- Produces: intent `"note"` (prompt: "a note for food already ordered — no chilli, no greens — or delivery instructions — call me, leave it with the guard"). `Ctx.paid: { id: string; number: string | null } | null` (filled in Task 6; `number` null while waiting for Paid). Action `{ do: "note" }`. `adminNote(name: string | null, number: string | null, text: string): string` → `📝 ${name || "A Messenger customer"} · ${number ? `order ${number}` : "waiting for Paid"}\n${text}`.
- Consumes: `ctx.lastOrder` (existing).

- [ ] **Step 1: Failing tests:**
  - `decide(ctx({ paid: { id: "d1", number: null } }), reading({ intent: "note" }))` → `{ do: "note" }`.
  - same with `lastOrder` status `"preparing"` and `paid: null` → `{ do: "note" }`.
  - `lastOrder` status `"completed"`, nothing paid, intent note → not `{ do: "note" }` (falls to the order path with the note on the items).
  - `adminNote("Oak", "ORD-12", "no chilli")` → `"📝 Oak · order ORD-12\nno chilli"`; `adminNote(null, null, "x")` → `"📝 A Messenger customer · waiting for Paid\nx"`.
- [ ] **Step 2:** FAIL. **Step 3:** implement; `act` says `SAY.my.noted` and sends `adminNote(...)` to `chatFor("handover", groups())`, logs event kind `"note"`. Active last order = `addonTarget(ctx.lastOrder) !== null` or status `"out_for_delivery"`. **Step 4:** PASS. **Step 5:** commit `feat(pillow): notes after paying go to admins`.

### Task 5: Migration and the Take over button

**Files:** Create `supabase/migrations/20261222100700_pillow_after_slip.sql`, `supabase/tests/pillow_after_slip.test.sql`; Modify `flow.ts` (`parseCallback`, `preRead`, `Ctx.takenOver`, new `quietFor`), `index.ts` (slip markup, tap handler, ctx load); Test `decide.test.ts`, `flow.test.ts`.

**Interfaces:**
- Migration: `alter table public.bot_orders add column taken_by text, add column follows uuid references public.bot_orders (id) on delete set null;`; the status check gains `'expired'` (Task 9); recreate `bot_orders_one_open` with `where status not in ('placed', 'delivered', 'handover', 'slip_wait', 'expired')`.
- Produces: `parseCallback("t:<id>")` → `{ kind: "take", draft }`. `Ctx.takenOver: boolean`. `quietFor(taken: { status: string; order_status: string | null; delivered_at: string | null }[]): boolean` → true when any taken draft is still open (status in OPEN) or its order is not delivered (`delivered_at` null and order status not `completed`/`cancelled`).
- Slip markup: `[[✅ Paid, 🙋 Take over]]` (`t:${d.id}`). On tap: `taken_by = <tapper's first name>`, edit the message to append `🙋 Taken over by <name>` and keep only the Paid button.

- [ ] **Step 1: Failing tests:**
  - pgTAP: a second `collecting` draft for a psid with a `slip_wait` draft inserts; two `collecting` drafts still fail with 23505; both columns exist.
  - `parseCallback("t:abc")` → `{ kind: "take", draft: "abc" }`.
  - `preRead(ctx({ takenOver: true }))` → `{ do: "silent", log: null }` (placed right after the `humanHere` check).
  - `quietFor([{ status: "placed", order_status: "preparing", delivered_at: null }])` → true; `quiet ends when the order is delivered`: `delivered_at` set → false; `[]` → false.
- [ ] **Step 2:** `supabase test db` and vitest → FAIL. **Step 3:** implement; `index.ts` loads `bot_orders(status, taken_by, orders(pos_order_status, delivered_at))` for the psid where `taken_by is not null` and maps into `quietFor`. **Step 4:** apply the migration to the local DB (`docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -v ON_ERROR_STOP=1 -q < file`), `supabase test db` PASS, vitest PASS. **Step 5:** commit `feat(pillow): Take over on the slip; a draft can start while one waits for Paid`.

### Task 6: More items while a paid order waits

**Files:** Modify `flow.ts` (new `followPatch`, `newItemsOnly`), `index.ts` (ctx load splits the open draft from the paid one; `order()` new-draft patch; Paid handler sets `addon_to` from `follows`), `services.ts` (prompt gets the paid order); Test `flow.test.ts`.

**Interfaces:**
- Consumes: `Ctx.paid` (Task 4), `follows` column (Task 5).
- Produces: `followPatch(paid: { id: string; fulfilment: string | null; address: string | null }) → { follows, fee: 0, fulfilment, address }`. `newItemsOnly(items: Item[], paid: Item[]): Item[]` drops lines whose `lineKey` matches a paid line. At Paid of a draft with `follows`: `addon_to = (order_id of the followed draft)` when it has one, else stays null with `fee` 0.
- Ctx load: `open` = the one draft with status in OPEN minus `slip_wait`; `paid` = latest `slip_wait` draft for the psid → `{ id, number: null }`; when none, the draft of `lastOrder` while active → `{ id, number: lastOrder.number }`.
- Gemini: the prompt shows the paid order as "Already paid (do not repeat)"; `items` lists only what they add now.
- During `slip_wait`: intents `order` → this path; `note` → Task 4; `thanks`/`smalltalk` → Gemini's reply; any other → `handover(ctx, reading.handover !== "none" ? reading.handover : "paid_change")`. After Paid (order placed) every intent other than `note` works as today (`status` still sends the tracking link).

- [ ] **Step 1: Failing tests:** `followPatch` returns fee 0 and copies place; `ignores items already in the paid order`: `newItemsOnly([fatty, samosa], [fatty])` → `[samosa]`; `decide` with `paid` set and intent `"status"` → handover `"paid_change"`; with intent `"cancel"` → handover.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** vitest PASS, esbuild bundle OK. **Step 5:** commit `feat(pillow): more items after paying ride with the paid order`.

### Task 7: Delivered message for every Messenger-bound delivery order

Damian, 2026-12-21: when an order is marked Delivered and its customer has a Messenger ID bound, send the Delivered message even when Pillow is switched off and even when Pillow did not handle the order. Delivery orders only.

**Files:** Create `supabase/migrations/20261222100800_delivered_to_messenger.sql`, `supabase/tests/delivered_to_messenger.test.sql`; Modify `index.ts` (`onEvent`), `flow.ts` (new `deliveredPlan`); Test `flow.test.ts`.

**Interfaces:**
- Migration: replace `public.orders_messenger_delivered()` so it posts the event when `delivered_at` goes from null to set and either a `bot_orders` row has `order_id = new.id` (as today) or `new.order_type = 'delivery'` and `exists (select 1 from public.customers where id = new.customer_id and messenger_psid is not null)`. Body, headers and Vault lookups unchanged.
- Produces: `deliveredPlan(o: { order_type: string; proof_path: string | null }, draft: { hands_free: boolean; feedback: string | null } | null): ("delivered" | "photo" | "thanks" | "feedback")[]`. No draft: `["delivered", ...photo, "thanks"]` for delivery, `[]` for anything else. With a draft: as today, `"feedback"` only when hands-free and not yet asked.
- `onEvent`: psid = the draft's psid, else the customer's `messenger_psid` via `orders.customer_id`. Never reads `app_settings.pillow.enabled`. A Meta refusal (outside the 24-hour window) is logged and skipped, no retry. The `bot_orders` status update runs only when a draft exists.

- [ ] **Step 1: Failing tests:**
  - pgTAP (stub `net.http_post` is not needed: assert with a counter table the trigger function writes to under test, or call the function's condition as a `select`): a delivery order of a bound customer with no `bot_orders` row → event posted; a pickup order of a bound customer → none; a delivery order of an unbound customer with no draft → none; a Pillow order (draft exists) → posted, as before.
  - `deliveredPlan({ order_type: "delivery", proof_path: "p.jpg" }, null)` → `["delivered", "photo", "thanks"]`; `deliveredPlan({ order_type: "pickup", proof_path: null }, null)` → `[]`; a hands-free draft without feedback → ends with `"feedback"`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** apply locally, `supabase test db` PASS, vitest PASS. **Step 5:** commit `feat(pillow): Delivered message to every Messenger-bound delivery order`.

### Task 8: Handover notes and "how long"

**Files:** Modify `lines.ts` (`my.eta`, notes), `flow.ts` (`decide` cases `status`, `cancel`, complaint), `index.ts` (status reply); Test `decide.test.ts`, `lines.test.ts`.

**Interfaces:**
- `SAY.my.eta = "မိနစ် 30 လောက်ကြာပါမယ်ရှင့်"`. Intent `status`: no placed order → say `eta`; placed and not delivered → `eta` then the tracking line (today's `statusText`).
- Handover notes (`handoverNote` reasons): `cancel_paid` → `<name> wants to cancel after paying (order X / waiting for Paid). Refund needed.`; `complaint` after a delivered order → `<name> complains about delivered order X: <their words>`. REASONS on the Pillow page gain `cancel_paid: "Cancel after paying"`.
- Routing: intent `cancel` with `ctx.paid` set → handover `cancel_paid`; Gemini handover `complaint` (or intent `other` within 24 h of a delivered last order and text reads as a problem, left to Gemini's `handover` field) → handover `complaint` with the last order's number.

- [ ] **Step 1: Failing tests:** status with no order → `SAY.my.eta`; status with `lastOrder.status "preparing"` → text starts with `SAY.my.eta` and contains the track link; cancel with `paid` → handover `cancel_paid` whose note contains `Refund needed`; complaint with `lastOrder` completed number `ORD-9` → note contains `ORD-9`.
- [ ] **Step 2–5:** FAIL → implement → PASS → commit `feat(pillow): 30-minute answer; notes for cancel-after-paying and complaints`.

### Task 9: A half order expires after an hour

**Files:** Modify `flow.ts` (new `isStale`), `index.ts` (ctx load); Test `flow.test.ts`; pgTAP in Task 5's test covers `'expired'`.

**Interfaces:** `isStale(d: { status: string }, lastCustomerAt: string | null, now = new Date()): boolean` → true when `status` is `collecting` or `pay_wait` and the customer's previous message (before this one) is over 60 minutes old. When true, `index.ts` sets the draft `status = 'expired'` and continues with no draft.

- [ ] **Step 1: Failing tests:** collecting, 61 min → true; collecting, 59 min → false; `slip_wait`, `stock_wait`, `fee_wait` at 5 h → false; pay_wait 2 h → true.
- [ ] **Step 2–5:** FAIL → implement → PASS → commit `feat(pillow): an unfinished order starts over after an hour`.

### Task 10: Address changed?

**Files:** Modify `shop.ts` (new `samePlace`), `flow.ts`, `lines.ts` (`my.addressChanged`, chip labels), `index.ts` (ask with `sendQuickReplies`, payloads `ad:<draft>:keep|once`, update `customers.delivery_address` on keep); Test `shop.test.ts`, `flow.test.ts`.

**Interfaces:**
- `samePlace(a: string, b: string): boolean` → true when both name the same known place (`feeFor(a)?.place === feeFor(b)?.place`, both non-null) or their normalised words (lower case, letters and digits only, spaces removed) are equal or one contains the other. Example: `"Rich Park"`, `"richpark"`, `"Rich Park condo"` all true; `"Rich Park"` vs `"Lumpini A"` false.
- Ask only when the customer is bound (`customers.messenger_psid = psid`), has a saved `delivery_address`, the draft's new address is set and `!samePlace`. Lines: `my.addressChanged = "လိပ်စာပြောင်းထားတာလားရှင့်"`, chips `"ဟုတ်ကဲ့ ပြောင်းပြီ"` (`keep`) / `"ဒီတစ်ခါပဲ"` (`once`). A typed yes/no is read by Gemini as `asked`-style answer (`address_changed: "yes" | "no" | null`, new reading field). Until answered, the draft waits at its current step (no summary).
- `keep` → `update customers set delivery_address = <new>`; both → continue to the summary with the new address on this order.

- [ ] **Step 1: Failing tests:** the three `samePlace` examples; `needsAddressAsk({ bound: true, saved: "Rich Park", given: "Lumpini A" })` → true; same place → false; unbound → false.
- [ ] **Step 2–5:** FAIL → implement → PASS → commit `feat(pillow): ask before changing a customer's address`.

### Task 11: Wrong amount, and a second slip

**Files:** Modify `flow.ts` (`parseCallback` `w:<id>`), `lines.ts` (`my.wrongAmount`), `index.ts` (slip markup, tap handler, `slip()` while `slip_wait`); Test `flow.test.ts`.

**Interfaces:**
- Slip markup row: `✅ Paid` (`p:`), `🙋 Take over` (`t:`), `❗ Wrong amount` (`w:`).
- `w:` tap: say `SAY.my.wrongAmount` = `"Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်\nဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်"` (draft copy, Damian may reword), set `taken_by`, edit the message: `❗ Wrong amount, taken over by <name>`, keep only Paid.
- A slip (image) while the draft is `slip_wait`: post it to Admins as another slip message for the same draft with the same three buttons; the customer gets `ဟုတ်ကဲ့ရှင့်`.

- [ ] **Step 1: Failing tests:** `parseCallback("w:abc")` → `{ kind: "wrong_amount", draft: "abc" }`; `SAY.my.wrongAmount` has no digits (no amount).
- [ ] **Step 2–5:** FAIL → implement → PASS → commit `feat(pillow): Wrong amount button; a second slip goes to admins`.

### Task 12: Checks, docs, ship

- [ ] Full checks: `npx vitest run`, `npm run lint`, `npx vite build --logLevel error`, `supabase test db`, esbuild bundle check.
- [ ] Replay the 2026-12-20 evening by hand on local data in `decide.test.ts` (hello → Burmese; order → summary + AI line; slip → "no chilli" → note; "ဖက်တီးကြက် 2 ပွဲ" → new following draft).
- [ ] Update `PROJECT-CONTEXT.md`, append LOG.md and CONVERSATION.md.
- [ ] PR into `develop`. Production (migration `supabase db push`, `supabase functions deploy messenger`, release PR to `main`) only on Damian's go, after 22:00 Mon–Sat or Sunday.
