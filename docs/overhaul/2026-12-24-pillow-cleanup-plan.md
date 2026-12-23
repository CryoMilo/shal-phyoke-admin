# Pillow Cleanup and Telegram Pings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Pillow a page-only automated assistant: no chat-ordering code, status messages in Messenger, and short action-only Telegram pings with Approve and ✅ Paid buttons.

**Architecture:** All bot work stays in the `messenger` edge function. The customer path becomes page-only (greeting, Thai ping, feedback). A new migration sends order status and proof-photo events to the existing `/event` route. Telegram notices are rewritten in one place, and the two buttons reuse the POS route logic through shared functions.

**Tech Stack:** Deno edge function (TypeScript), Postgres migrations + pgTAP, React 19 settings page, Vitest.

**Spec:** `docs/overhaul/2026-12-24-pillow-cleanup-design.md`

## Global Constraints
- Branch `feat/pillow-cleanup`, PR into `develop`. Production only after 22:00 Mon–Sat or Sunday (Bangkok) with Damian's go.
- Test the migration on the local stack via psql (`docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -1 -v ON_ERROR_STOP=1 < file`), never `db reset`, never production.
- Customer lines, exactly: Ready `လာယူလို့ရပါပြီ`; Out for delivery `လာပို့နေပါပြီရှင့်`; 👎 reply `ကျေးဇူးပါရှင့် 🙏🏼 အဆင်ပြေရင် အကြံပြုချက်လေး ရေးပေးသွားပါဦးရှင့်`; feedback question `ကျွန်မက Shal Phyoke ရဲ့ Automated Order Taking Assistant Pillow ပါ ဒီနေ့ order လေး အဆင်ပြေရဲ့လား` (draft).
- No "Open" buttons on any Telegram message. Only Approve (`a:<draft id>`) and ✅ Paid (`p:<draft id>`).
- `print_jobs` and `src/services/printerService.js` are not touched.
- Payment methods stay (Damian, 2026-12-24): the Order App's pay screen reads them through `order_page_state` (`state.ways`). Keep the `payment_ways` table, the Settings › Pillow › Payment methods group and its sheets; only the chat-only senders in `index.ts` (`payWays`, `sendWay`, `sendQr`) go.
- No deno locally: check edge files with `npx esbuild <file> --log-level=error >/dev/null` and run their tests with Vitest.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. A customer sends three messages within seconds: only the first greeting goes out, and the second greeting needs a message 3 minutes or more later (Task 1 test).
2. An Approve or ✅ Paid tap after the POS already acted, or after a cancel: no second order, no second customer line; the message says `Already handled` (Task 4 test).
3. A tap from the Staff group or any other chat on Approve or ✅ Paid: ignored (Task 4 test).
4. A status change on an order whose customer has no Messenger id, or a Ready on a delivery order: nothing is sent (Task 3 pgTAP and Vitest).
5. Pillow switched off: no greeting, but status, photo and delivered messages still go (Task 1 and Task 3 tests).

---

### Task 1: Page-only customer path

**Files:**
- Modify: `supabase/functions/messenger/page.ts` (`buttonPlan`)
- Modify: `supabase/functions/messenger/index.ts` (`onCustomer`, `pageMode`)
- Test: `supabase/functions/messenger/page.test.ts`

**Interfaces:**
- Produces: `buttonPlan(sent: { at: string }[], now: Date): "first" | "second" | "quiet"`, and `customerPlan(c: { enabled: boolean; open: boolean; thai: boolean }): "greet" | "thai" | "silent"` in `page.ts`.

- [ ] **Step 1: Write the failing tests** in `page.test.ts`:
```ts
describe("buttonPlan waits before the second greeting", () => {
  const at = (min: number) => new Date(Date.UTC(2026, 11, 24, 5, min)).toISOString();
  const now = (min: number) => new Date(Date.UTC(2026, 11, 24, 5, min));
  it("first with none in 12 h", () => expect(buttonPlan([], now(0))).toBe("first"));
  it("quiet under 3 minutes after the first", () => expect(buttonPlan([{ at: at(0) }], now(2))).toBe("quiet"));
  it("second at 3 minutes or more", () => expect(buttonPlan([{ at: at(0) }], now(3))).toBe("second"));
  it("quiet after two", () => expect(buttonPlan([{ at: at(0) }, { at: at(5) }], now(30))).toBe("quiet"));
});
describe("customerPlan", () => {
  it("Thai pings admins even outside hours", () => expect(customerPlan({ enabled: true, open: false, thai: true })).toBe("thai"));
  it("greets when on and open", () => expect(customerPlan({ enabled: true, open: true, thai: false })).toBe("greet"));
  it("silent when off", () => expect(customerPlan({ enabled: false, open: true, thai: true })).toBe("silent"));
  it("silent outside hours", () => expect(customerPlan({ enabled: true, open: false, thai: false })).toBe("silent"));
});
```
- [ ] **Step 2: Run** `npx vitest run supabase/functions/messenger/page.test.ts`. Expected: FAIL (`customerPlan` missing; the "quiet under 3 minutes" case returns "second").
- [ ] **Step 3: Implement** both in `page.ts`. `buttonPlan` keeps the 12 h window: second only when exactly one greeting was sent in 12 h and it is ≥ 3 × 60 000 ms old.
- [ ] **Step 4: Rewrite `onCustomer`** in `index.ts` to: store the message (unchanged upsert and dedupe), return for `human`, handle `parseFeedback` first (unchanged), then load `app_settings.pillow` and run `customerPlan({ enabled: pillow.enabled !== false, open: isAnswering(now, hoursOf(pillow)), thai: language(ev.text) === "th" })`. `"thai"` → Telegram Admins `💬 Wrote in Thai · <name>` (name from the latest `bot_orders.messenger_name` for the psid, else "A Messenger customer"), log `handover` with reason `thai`, send nothing to the customer. `"greet"` → `pageMode` unless a page draft for the psid is mid-order (keep today's check). Remove the WAIT_MS pause, the human/taken-over silences, the paid-chat branch, `preRead`, `act` and every Gemini call from this path.
- [ ] **Step 5: Run** `npx vitest run supabase/functions/messenger` and `npx esbuild supabase/functions/messenger/index.ts --log-level=error >/dev/null`. Expected: page tests PASS; chat tests that no longer compile are deleted in Task 2 (if any fail only because of removed imports, leave them for Task 2 and note it).
- [ ] **Step 6: Commit** `feat: Pillow's customer path is page-only`.

### Task 2: Delete chat ordering

**Files:**
- Delete: `supabase/functions/messenger/decide.test.ts`, `cases.json`, chat-only tests in `bot.test.ts`, `flow.test.ts`, `lines.test.ts`, `services.test.ts`, `shop.test.ts`
- Modify: `index.ts`, `flow.ts`, `lines.ts`, `bot.ts`, `services.ts`, `shop.ts`

**Interfaces:**
- Consumes: Task 1's `onCustomer`.
- Produces: `lines.ts` exports only `SAY` (keys: `pageFirst`, `pageSecond`, `pageButton`, `kpayPage`, `approved`, `payRemind`, `notServing`, `payExpired`, `cancelledByShop`, `cancelNoReason`, `delivered`, `thanks`, `feedbackAsk`, `feedbackUp`, `feedbackDown`, `feedbackThanks`, `feedbackDownReply`, `ready`, `outForDelivery`), `placed`, `kpayNote`. `flow.ts` keeps only what the page path, events and Telegram use (at least `chatFor`, `parseCallback`, `parseFeedback`, `isHandsFree`, `deliveredPlan`, `greetingPicture`, `summaryText`, `total` and the types they need).

- [ ] **Step 1: Delete** in `index.ts` the chat functions: `sendQr`, `payWays`, `geminiKey`, `sendWay`, `dishes`, `latestOrder`, `act`, `addon`, `order`, `advance`, `summary`, `slip`, `postSlip`, `addressAnswer`, `stockList`, the `/stock` handling, and in `onTelegram` every callback and reply except `a:` and `p:` (Task 4 rebuilds those two). Remove `bot.ts`'s Gemini prompt and `services.ts`'s Gemini call, keeping signature checks, webhook parsing, `say`/`send*`, `tg` and `pageAuth`.
- [ ] **Step 2: Trim `lines.ts`** to the keys in Interfaces. New values: `feedbackAsk` and `feedbackDownReply`, `ready`, `outForDelivery` exactly as in Global Constraints. Drop the `en` table (Burmese only; `T` already returns `SAY.my`) and every chat helper (`priceText`, `feeText`, `menuLinkText`, `notNowText`, `statusText`, `wayText`, `addonText`, `exchangeNote`, `handoverNote`, `addonNote`, `feedbackDownNote`).
- [ ] **Step 3: Remove dead exports** from `flow.ts`, `shop.ts`, `page.ts`: `grep -rhoE "\b<name>\b"` each export across the function folder; delete what nothing imports. Delete their tests.
- [ ] **Step 4: Run** `npx esbuild` on `index.ts` and `npx vitest run supabase/functions/messenger`. Expected: compiles; all remaining tests PASS.
- [ ] **Step 5: Commit** `refactor: remove Pillow's chat ordering`.

### Task 3: Status, photo and delivered messages

**Files:**
- Create: `supabase/migrations/20261225101600_messenger_status.sql`
- Create: `supabase/tests/database/messenger_status.test.sql`
- Modify: `supabase/functions/messenger/flow.ts` (`deliveredPlan`, new `statusPlan`), `index.ts` (`onEvent`, `onFeedback`)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Produces: event bodies `{ kind: "status", order_id, status: "ready" | "out_for_delivery" }` and `{ kind: "proof", order_id }` posted to `/functions/v1/messenger/event`; `statusPlan(o: { order_type: string; status: string; ride_link: string | null }): string[]` (the messages to send, in order).

- [ ] **Step 1: Write failing pgTAP** `messenger_status.test.sql` (plan 4): `messenger_should_notify` is true for a takeaway order whose customer has `messenger_psid`; false for one without; a trigger named `orders_messenger_status` exists on `public.orders`; `pg_get_functiondef` of `orders_messenger_status` posts `'status'` and `'proof'`.
- [ ] **Step 2: Run** `supabase test db supabase/tests/database/messenger_status.test.sql`. Expected: FAIL.
- [ ] **Step 3: Write the migration:** `create or replace function public.messenger_should_notify` (drop the `order_type = 'delivery'` condition); new `orders_messenger_status()` trigger function, `after update of pos_order_status, proof_path on public.orders`. It posts `status` when `pos_order_status` changed to `ready` or `out_for_delivery`, and `proof` when `proof_path` went from null to a value. Same vault secrets, headers and `net.http_post` as `orders_messenger_delivered`; skip when `messenger_should_notify` is false. Load it locally with psql; rerun Step 2, expect PASS.
- [ ] **Step 4: Write failing Vitest** in `flow.test.ts`:
```ts
expect(statusPlan({ order_type: "pickup", status: "ready", ride_link: null })).toEqual(["လာယူလို့ရပါပြီ"]);
expect(statusPlan({ order_type: "takeaway", status: "ready", ride_link: null })).toEqual(["လာယူလို့ရပါပြီ"]);
expect(statusPlan({ order_type: "delivery", status: "ready", ride_link: null })).toEqual([]);
expect(statusPlan({ order_type: "delivery", status: "out_for_delivery", ride_link: "https://bolt.eu/r/x" })).toEqual(["လာပို့နေပါပြီရှင့်\nhttps://bolt.eu/r/x"]);
expect(statusPlan({ order_type: "delivery", status: "out_for_delivery", ride_link: null })).toEqual(["လာပို့နေပါပြီရှင့်"]);
expect(deliveredPlan({ order_type: "delivery", proof_path: "x.jpg" }, { hands_free: true, feedback: null })).toEqual(["delivered", "thanks", "feedback"]);
```
- [ ] **Step 5: Run** `npx vitest run supabase/functions/messenger/flow.test.ts`. Expected: FAIL.
- [ ] **Step 6: Implement** `statusPlan` (dine-in → `[]`), drop `"photo"` from `deliveredPlan`. In `onEvent`, find the psid as today (bot order, else the customer's `messenger_psid`). `status` → read `order_type, pos_order_status, ride_link` and `say` each line of `statusPlan`. `proof` → download `proof_path` from `order-proofs` and `sendImage`. Both send even when Pillow is off. In `onFeedback`, 👎 → `say(SAY.my.feedbackDownReply)` and no Telegram.
- [ ] **Step 7: Run** Vitest and esbuild for the folder. Expected: PASS, compiles.
- [ ] **Step 8: Commit** `feat: Pillow sends Ready, Out for delivery and the proof photo`.

### Task 4: Telegram pings and buttons

**Files:**
- Modify: `supabase/functions/messenger/index.ts` (`pagePlace`, `pageSlip`, `pageKpay`, `pageRemind`, `pageExtend`, `cancelDraft`, `placeDraft`, `clockStep`, `onPos`, `onTelegram`)
- Modify: `supabase/functions/messenger/page.ts` (new `pingText`, `requestPing`)
- Test: `supabase/functions/messenger/page.test.ts`

**Interfaces:**
- Consumes: `approvable(d)` (page.ts), `placeDraft(db, d, by)`, `chatFor(kind, groups())`, `parseCallback(data)`.
- Produces: `requestPing(d: { id: string; name: string; items: { name: string; quantity: number }[]; fulfilment: "delivery" | "pickup"; address: string | null; fee: number | null; total: number }, ready: boolean): { text: string; buttons: { text: string; callback_data: string }[][] | null }`; `approveDraft(db: Db, d: PageRow, by: string): Promise<boolean>` in `index.ts` (false = no longer approvable), used by `onPos` `approve` and the `a:` tap.

- [ ] **Step 1: Write failing tests** in `page.test.ts`:
```ts
const d = { id: "abc", name: "Ma Hnin", items: [{ name: "Giant ကြက်ပေါင်", quantity: 2 }], fulfilment: "delivery" as const, address: "Rich Park", fee: 20, total: 248 };
expect(requestPing(d, false)).toEqual({ text: "🆕 New request · Ma Hnin", buttons: null });
expect(requestPing(d, true).buttons).toEqual([[{ text: "Approve", callback_data: "a:abc" }]]);
expect(requestPing(d, true).text).toBe("🆕 New request · Ma Hnin\nGiant ကြက်ပေါင် ×2\nDelivery · Rich Park · ฿20\nTotal ฿248");
expect(requestPing({ ...d, fulfilment: "pickup", address: null, fee: 0 }, true).text).toBe("🆕 New request · Ma Hnin\nGiant ကြက်ပေါင် ×2\nPickup\nTotal ฿248");
expect(parseCallback("a:abc")).toEqual({ kind: "approve", draft: "abc" });
expect(parseCallback("p:abc")).toEqual({ kind: "paid", draft: "abc" });
expect(parseCallback("x:abc")).toBeNull();
```
- [ ] **Step 2: Run** `npx vitest run supabase/functions/messenger/page.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `requestPing` and limit `parseCallback` to `a:` and `p:`.
- [ ] **Step 4: Replace every Telegram send** with the spec's table, word for word:
  - `pagePlace`: `requestPing(..., ready)` to Admins with `ready = !counting && fee_done`, plus `🔢 Stock count needed · <dish> (<n>), … · <name>` to **Staff** when counting.
  - `clockStep`: count passed to admins → `🔢 Stock count not done · <name>`; long waits → `⏰ Waiting <n> min to approve · <name>` / `⏰ Waiting <n> min to check the slip · <name>`; expiry → no Telegram.
  - `pageRemind` → `⏰ Customer is waiting · <name>`. `pageKpay` → `💬 KPay: send the kyat amount in Messenger · <name>`. `placeDraft` errors → `⚠️ Could not create order: <error>`.
  - `pageSlip`: `sendPhoto` to Admins, caption `🧾 Slip to check · <name> · ฿<total>`, `reply_markup: { inline_keyboard: [[{ text: "✅ Paid", callback_data: "p:<id>" }]] }`; if the photo fails, the same as text with the button.
  - Remove: approved, paid, cancelled, expired, waiting-5-more, add-on and over-stock notices.
- [ ] **Step 5: Extract `approveDraft`** from `onPos` `approve` (status `approval_wait` and `approvable(d)`, else return false) and call it from both places.
- [ ] **Step 6: Rebuild `onTelegram`** for callbacks only: answer the callback; ignore unless `String(cq.message.chat.id) === adminChat()`; load the page draft; `approve` → `approveDraft(db, d, first_name)`; `paid` → status must be `slip_wait`, then `placeDraft(db, d, first_name)`. Edit the message (caption for photos, text otherwise), remove the keyboard, add `👍 Approved by <name>` / `✅ Paid by <name>`, or `Already handled` when the call returned false or the status didn't match.
- [ ] **Step 7: Run** Vitest and esbuild for the folder. Expected: PASS, compiles.
- [ ] **Step 8: Commit** `feat: short Telegram pings with Approve and Paid`.

### Task 5: Settings page

**Files:**
- Modify: `src/pages/settings/PillowPage.jsx`, `src/components/settings/PillowSheets.jsx`
- Test: `src/pages/settings/__tests__/PillowPage.test.jsx`

- [ ] **Step 1: Update tests:** delete the Gemini key, personality, shop-notes, "Gemini rows are gone", handover-reasons and "switching orders to the page" tests; change "shows the day's numbers" to expect only Orders placed, Hands-free and Feedback; add `it("has no AI-era settings")` asserting `queryByText` is null for `Gemini key`, `Personality`, `Shop notes`, `Menu links`, `Gemini use`, `Chats answered`, `Replies sent`, `Handed to you`, `Orders by`.
- [ ] **Step 2: Run** `npx vitest run src/pages/settings`. Expected: the new test FAILS.
- [ ] **Step 3: Remove** from `PillowPage.jsx`: the Orders by group, Gemini key / Personality / Shop notes rows, Menu links group, Gemini use group, Chats answered, Replies sent, Handed to you and the by-reason group, `PRICE_IN`/`PRICE_OUT`, and the `KeySheet`/`TextSettingSheet` uses; remove those two sheets from `PillowSheets.jsx` if nothing else imports them. Feedback help text becomes `Asked after each hands-free order is delivered.`
- [ ] **Step 4: Run** `npx vitest run src/pages/settings` and `npx eslint src --quiet`. Expected: PASS, clean.
- [ ] **Step 5: Commit** `feat: drop Pillow's AI-era settings`.

### Task 6: Check, docs, merge

- [ ] **Step 1:** `npx vitest run` (all), `npx eslint src --quiet`, `npx vite build`, esbuild on `index.ts`, pgTAP: `messenger_status`, `order_requests`, `messenger_flow`, `pillow`, `greeting_picture`. Expected: all PASS (note any failing test that predates this branch).
- [ ] **Step 2:** Rewrite `docs/overhaul/pillow-messages.md` to the new state (no dormant sections). Append CONVERSATION.md and LOG.md; update PROJECT-CONTEXT.md (production queue: migration 20261225101600, deploy `messenger`, POS deploy).
- [ ] **Step 3:** Push, open the PR into `develop`, merge, `git switch develop && git pull`.
