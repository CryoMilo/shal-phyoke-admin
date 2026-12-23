# Customers as the Single Source of Truth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Messenger chat lands on one customer (an admin settles possible matches before Approve), stamps and coupon use follow the customer, admins can give app-only coupons, and the Order App keeps the latest address with Damian's note.

**Architecture:** Two migrations carry the data rules (matching, `#2` names, per-customer stamps, given coupons, the Order App's reads). Pillow (`supabase/functions/messenger`) finds matches when a request is sent, gates Approve and the Telegram ping on them, and adds a POS route `match`. The POS request sheet, the Customers sheet and the Order App get the approved mockup's screens.

**Tech Stack:** Postgres/pgTAP (local docker stack), Deno edge function tested with vitest, React 19 + Tailwind/daisyUI (POS), the Order App's own CSS (`src/order/order.css`).

**Spec:** `docs/overhaul/2026-12-24-customer-single-source-design.md`. Approved mockup: `docs/overhaul/mockups/2026-12-24-customer-single-source.html` (artifact "Customer matching and coupons").

## Global Constraints

- Local stack only: load migrations with `docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -1 -v ON_ERROR_STOP=1 < file`; never `supabase db reset`. Run pgTAP with `supabase test db supabase/tests/database/<file>`.
- No production change (migration, function deploy, Netlify) without Damian's go, after 22:00 Mon–Sat or Sunday.
- Only app orders earn stamps (`bot_orders.source = 'page'`), now counted per customer.
- Coupons (stamp or given) are used only in the Order App; nothing coupon-related in the POS new-order screen.
- One coupon per order: a stamp coupon or one given coupon, never both.
- A chat is never moved off a customer who already has a Messenger id from the match flow.
- Approve is never blocked for a request with no possible match.
- Order App copy (en): note "You won't need to fill these fields next time as long as the address doesn't change."; heading "Latest Address". Burmese drafts, marked `// draft`: note `လိပ်စာ မပြောင်းသရွေ့ နောက်တစ်ခါ ဒီအကွက်တွေ ထပ်ဖြည့်စရာ မလိုတော့ပါဘူး`, heading `နောက်ဆုံးသုံးခဲ့တဲ့ လိပ်စာ`, given coupon title `Shal Phyoke က ပေးတဲ့ coupon`. No ရှင့်, no ။.
- POS copy from the mockup: "Possible match", "Is this an old customer? Their Messenger goes on the one you link.", "Link", "New customer", "None of these. A new one is made at payment.", "Waiting for the customer match", "Coupons", "Give coupon", "Amount off", "Note (optional, the customer sees it)", "Ends (optional)", "Give ฿{n} coupon", "Cancel" (soft red).
- Telegram copy: `🔗 Possible match · <name> (<address>)` under `🆕 New request · <name>`; a tap on an open match answers `Decide the match in the POS`.
- Never trust `user_metadata` for roles; admin checks use `public.jwt_role()` in SQL and `posUser` in Pillow.
- Checks before each commit: `npx vitest run`, `npx eslint src --quiet`; Pillow tasks also run `/private/tmp/claude-501/s/109642057916/scratchpad/undef/check.sh` (bundled no-undef check) and the UI tasks `npx vite build`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `.claude/launch.json`, `.claude/vite.proxy.config.mjs`, `.claude/slip-logo-mock.png`.

## Review Focus

1. A request from a chat already on a customer must not look for matches (its customer is known); `customer_matches` also never returns a customer that already has a Messenger id. Test: Task 1 `customer_matches` skips linked customers; `pagePlace`'s guard (no lookup when `customers.messenger_psid = psid` exists) has no unit test, so the final review checks it by hand.
2. A candidate is linked to another chat between the request and the admin's Link: `match_decide` refuses with `taken`, the sheet shows a toast, nothing moves. Test: Task 1 pgTAP.
3. A given coupon expires, is used on another order, or belongs to someone else by the time of Paid: `bot_place_order` drops it and charges full price; a coupon on a cancelled order is free again. Test: Task 2 pgTAP.
4. A third "Aye Aye" at Rich Park is made as a new customer: names go `Aye Aye`, `Aye Aye #2`, `Aye Aye #3`, never the psid's last 4. Test: Task 1 pgTAP.
5. A customer whose orders came from two chats (old one unlinked, new one linked) sees stamps from both; a chat with no customer sees 0. Test: Task 2 pgTAP.

---

### Task 1: Matching, `#2` names, and the match decision (database)

**Files:**
- Create: `supabase/migrations/20261225101700_customer_match.sql`
- Create: `supabase/tests/database/customer_match.test.sql`

**Interfaces:**
- Produces:
  - `bot_orders.matches uuid[] not null default '{}'`, `bot_orders.match_done boolean not null default true` (existing rows stay decided).
  - `public.customer_matches(p_name text, p_address text, p_phone text) returns uuid[]`: customers with `messenger_psid is null` whose name equals `p_name` after the same normalising as `idx_customers_unique_normalized_identity` (`lower(regexp_replace(name, '[^a-zA-Z0-9\u1000-\u109F]', '', 'g'))`) **and** either the place part matches (`lower(trim(split_part(delivery_address, ',', 1))) = lower(trim(split_part(p_address, ',', 1)))`, both non-empty) or the phone digits match (`regexp_replace(phone, '\D', '', 'g')`, at least 8 digits). Ordered by `last_order_at desc nulls last`, at most 3. Service role only.
  - `public.match_decide(p_draft uuid, p_customer uuid) returns void`: `p_customer` null = New customer (sets `match_done = true`). Otherwise `p_customer` must be in the draft's `matches` (else `raise ... errcode '22023'`, message `not_a_match`); sets `customers.messenger_psid = d.psid` and `messenger_name = coalesce(messenger_name, d.messenger_name)` only `where messenger_psid is null` (0 rows → `raise ... 'taken'`, errcode `P0001`), then `match_done = true`, `updated_at = now()`. Service role only.
  - `bot_place_order(p_draft uuid)`: same as `20261225101400_pickup.sql` except the unique-violation branch tries `<name> #2` … `<name> #9` in turn (my call from the design; `#10+` falls back to the psid's last 4 as today, with a `shortcut:` comment).
  - `order_requests()`: same as `20261225100500_request_cards.sql` plus `'match_open', d.match_done = false` and `'matches'`: `jsonb_agg` of `{id, name, address: delivery_address, phone, orders: total_orders, last_order_at}` for `d.matches` in order, `'[]'` when empty.

- [ ] **Step 1: Write the failing pgTAP test `customer_match.test.sql`** (inside `begin; … rollback;`, `select plan(9)`), with fixtures: customers `Aye Aye` / `Rich Park` / `081 234 5678` (no psid), `Aye Aye` / `Lumpini A` / `089 555 0101` (no psid), `Aye  aye.` / `Rich Park` with psid `p-old`, `Ko Ko` / `Rich Park`; a page draft for psid `p-new`.
  - `customer_matches('aye aye', 'Rich Park, Building B', null)` returns exactly the Rich Park Aye Aye (linked one skipped, Ko Ko skipped).
  - `customer_matches('Aye Aye', 'Somewhere', '0895550101')` returns the Lumpini A one.
  - `customer_matches('Aye Aye', 'Somewhere', '123')` returns `'{}'` (short phone never matches).
  - `match_decide(draft, <Ko Ko id>)` throws `not_a_match`.
  - With `matches = {RichPark, Lumpini}`, `match_done = false`: `match_decide(draft, RichPark)` sets that customer's `messenger_psid = 'p-new'` and the draft's `match_done = true`.
  - `match_decide` on a candidate that got a psid meanwhile throws `taken` and leaves `match_done = false`.
  - `match_decide(draft, null)` sets `match_done = true` and links nobody.
  - Placing two drafts named `Aye Aye` at `Rich Park` from two new chats (both unlinked) makes customers named `Aye Aye #2` and `Aye Aye #3` (the plain name already exists).
  - `order_requests()` as an admin returns `match_open = true` and two `matches` with `name`, `address`, `orders` for a draft with open matches.

- [ ] **Step 2: Run it to see it fail**
  Run: `supabase test db supabase/tests/database/customer_match.test.sql`
  Expected: FAIL (`function public.customer_matches does not exist`).

- [ ] **Step 3: Write the migration** with the Produces items above. `revoke execute ... from public, anon, authenticated; grant execute ... to service_role` for `customer_matches` and `match_decide`. Copy the latest bodies of `bot_place_order` (`20261225101400_pickup.sql`) and `order_requests` (`20261225100500_request_cards.sql`) and change only what is listed. Load it on the local stack.

- [ ] **Step 4: Run the test and the neighbours**
  Run: `supabase test db supabase/tests/database/customer_match.test.sql supabase/tests/database/order_requests.test.sql supabase/tests/database/pickup.test.sql supabase/tests/database/known_name.test.sql supabase/tests/database/link_messenger.test.sql`
  Expected: all pass. If an old test expects the `<name> <last 4>` name, change it to `#2` and say so in the commit.

- [ ] **Step 5: Commit** `feat: customer matches, #2 names and the match decision`.

### Task 2: Stamps per customer and given coupons (database)

**Files:**
- Create: `supabase/migrations/20261225101800_given_coupons.sql`
- Create: `supabase/tests/database/given_coupons.test.sql`

**Interfaces:**
- Consumes: Task 1's `bot_place_order` (copy it from `20261225101700_customer_match.sql`).
- Produces:
  - Table `public.customer_coupons (id uuid pk default gen_random_uuid(), customer_id uuid not null references customers on delete cascade, amount numeric not null check (amount > 0 and amount <= 9999), note text check (char_length(note) <= 80), expires_on date, given_by text not null, used_order uuid references orders on delete set null, created_at timestamptz not null default now())`. RLS on, no policies; `revoke all` from anon and authenticated (reads go through the functions below).
  - "Available" means: `used_order is null` or that order is cancelled, and `expires_on is null or expires_on >= (now() at time zone 'Asia/Bangkok')::date`.
  - `bot_orders.given_coupon uuid references customer_coupons on delete set null`.
  - `public.give_coupon(p_customer uuid, p_amount numeric, p_note text, p_expires date) returns uuid`: admins only (`jwt_role() = 'admin'`, else errcode `42501`); `given_by` from the caller's `app_metadata.username` via `auth.jwt()`; note trimmed, empty → null; `p_amount` must be a whole number 1–9999 (else `22023`).
  - `public.customer_coupons_of(p_customer uuid) returns jsonb`: admins only; available coupons `[{id, amount, note, expires_on, given_by}]` newest first, plus `'stamp', stamp_status` for that customer (the sheet shows waiting stamp coupons too).
  - `public.stamp_status_of(p_customer uuid) returns jsonb`: today's `stamp_status` body counting `bot_orders d join orders o` where `o.customer_id = p_customer and d.source = 'page' and o.pos_order_status <> 'cancelled'`. Same keys (`stamps, card, coupons, used, per, value`).
  - `public.stamp_status(p_psid text)`: unchanged signature and grants; returns `stamp_status_of(<customer with this psid>)`, or the zero result (`stamps 0, card 0, coupons 0, used 0`, `per`/`value` from settings) when the chat has no customer.
  - `bot_place_order`: the customer is resolved **before** the coupon checks; the advisory lock key becomes `'coupon:' || v_customer`; a stamp coupon is dropped when `stamp_status_of(v_customer).coupons < 1`; a `given_coupon` is dropped (column set null) unless it belongs to `v_customer` and is available; one kept given coupon adds its `amount` to the discount like the stamp value does, sets `used_order = v_order.id`, and the order note says `Coupon ฿<amount>`. If both `coupon` and `given_coupon` are set, the given one wins and `coupon` is cleared.
  - `draft_quote(p_draft)`: the discount adds the given coupon's amount when `given_coupon` is set (instead of the stamp value).
  - `order_page_state(p_token)`: the body from `20261225101200_known_name.sql` plus `'given'`: the linked customer's available coupons `[{id, amount, note, expires_on}]` (`'[]'` with no customer); the draft object also carries `'given_coupon', d.given_coupon`.
  - `order_page_history(p_token)`: rows are `d.source = 'page'` and (`d.psid = v_psid` or `o.customer_id` = the chat's customer), the rest as in `20261225101000_order_history.sql`.

- [ ] **Step 1: Write the failing pgTAP test `given_coupons.test.sql`** (`select plan(10)`), setting `request.jwt.claims` to an admin for the admin calls:
  - A customer with 10 stamps' worth of page orders from chat `p-a` (now unlinked) and chat `p-b` (linked): `stamp_status('p-b') ->> 'stamps'` equals the total of both.
  - A walk-in (non-bot) order on that customer adds no stamps.
  - `stamp_status('p-none')` (no customer) returns `stamps 0` and `coupons 0`.
  - `give_coupon` as staff throws `42501`; as admin returns an id with `given_by` set.
  - `give_coupon(c, 12.5, …)` throws `22023`.
  - `order_page_state(<token for p-b>) -> 'given'` lists the coupon with `amount 100` and the note.
  - Placing a draft with `given_coupon` set: the order's `discount_amount = 100`, the coupon's `used_order` is that order, notes contain `Coupon ฿100`.
  - Placing with an expired given coupon: discount 0 and the draft's `given_coupon` is null afterwards.
  - Placing with a coupon belonging to another customer: discount 0.
  - After cancelling the order that used a coupon, it is in `customer_coupons_of(c)` again.

- [ ] **Step 2: Run it to see it fail**
  Run: `supabase test db supabase/tests/database/given_coupons.test.sql`
  Expected: FAIL (`relation public.customer_coupons does not exist`).

- [ ] **Step 3: Write the migration** with the Produces items; `give_coupon` and `customer_coupons_of` granted to `authenticated` (they check the role); `stamp_status_of` service role only. Load it locally.

- [ ] **Step 4: Run the test and the neighbours**
  Run: `supabase test db supabase/tests/database/given_coupons.test.sql supabase/tests/database/customer_match.test.sql supabase/tests/database/order_page.test.sql supabase/tests/database/order_history.test.sql supabase/tests/database/known_name.test.sql supabase/tests/database/order_requests.test.sql`
  Expected: all pass.

- [ ] **Step 5: Commit** `feat: stamps per customer and given coupons`.

### Task 3: Pillow: matches on request, the match route, given coupons

**Files:**
- Modify: `supabase/functions/messenger/page.ts`, `supabase/functions/messenger/index.ts`
- Test: `supabase/functions/messenger/page.test.ts`

**Interfaces:**
- Consumes: `customer_matches`, `match_decide` (Task 1), `bot_orders.given_coupon`, `customer_coupons` (Task 2).
- Produces:
  - `approvable(d)` also takes `matches?: string[]` and `match_done?: boolean`; false while `(d.matches ?? []).length > 0 && d.match_done === false`.
  - `matchOpen(d: { matches?: string[]; match_done?: boolean }): boolean`, exported from `page.ts`.
  - `requestPing(d, ready, match: string | null = null)`: with `match`, returns `{ text: "🆕 New request · <name>\n🔗 Possible match · <match>", buttons: null }` whatever `ready` says.
  - POS route `"match"` (add to `POS_ROUTES`, admin only like the others): body `{ draft, customer: string | null }`; needs `approval_wait` and `matchOpen(d)` (else 409 `no_longer`); `customer` must be null or in `d.matches` (else 422 `match`); calls `match_decide`; an error message `taken` → 409 `taken`. Afterwards re-reads the draft and, if `approvable`, sends the ready `requestPing` to `adminChat()`.
  - POS `approve`: before `approvable`, an open match → 409 `match_open`.
  - Telegram tap on an open match: the message gets `Decide the match in the POS` instead of `Already handled`.
  - `pagePlace`: when no customer has `psid` (`customers.messenger_psid`), calls `customer_matches(name, address ?? '', phone ?? '')` (`address` is `near?.place ?? address`; pickup passes `''`), saves `matches` and `match_done: matches.length === 0` in the same `guarded` patch; the ping is `requestPing(…, !counting && !!fee_done && matches.length === 0, firstMatchLabel)` where `firstMatchLabel` is `"<name> (<address>)"` of the first match, or null.
  - `pageCoupon(db, psid, on: boolean, given: string | null)`: `given` set → it must be an available coupon (Task 2's rule) of the customer with this psid, else 422 `no_coupon`; saves `{ coupon: false, given_coupon: given }`. `on` → `{ coupon: true, given_coupon: null }` with today's stamp check. Neither → both cleared. The `"coupon"` route passes `typeof body.given === "string" ? body.given : null`.
  - `PageRow` gains `matches: string[]`, `match_done: boolean`, `given_coupon: string | null`.

- [ ] **Step 1: Write the failing tests in `page.test.ts`:**
  - `approvable({ ...readyDraft, matches: ["c1"], match_done: false })` is `false`; with `match_done: true` it is `true`; with `matches: []` and `match_done: false` it is `true`.
  - `matchOpen({ matches: ["c1"], match_done: false })` is `true`; `matchOpen({})` is `false`.
  - `requestPing({ id: "d1", name: "Aye Aye", items: [], fulfilment: "delivery", address: "Rich Park", fee: 20, total: 280 }, true, "Aye Aye (Rich Park)")` equals `{ text: "🆕 New request · Aye Aye\n🔗 Possible match · Aye Aye (Rich Park)", buttons: null }`.
  - `requestPing(…, true)` with no third argument still returns the Approve button (unchanged).

- [ ] **Step 2: Run them to see them fail**
  Run: `npx vitest run supabase/functions/messenger/page.test.ts`
  Expected: FAIL (`matchOpen is not a function` / ping text without the match line).

- [ ] **Step 3: Implement** the Produces items in `page.ts` and `index.ts`.

- [ ] **Step 4: Run the tests and the no-undef check**
  Run: `npx vitest run supabase/functions/messenger && /private/tmp/claude-501/s/109642057916/scratchpad/undef/check.sh`
  Expected: all pass; the check prints nothing.

- [ ] **Step 5: Commit** `feat: Pillow finds customer matches and takes given coupons`.

### Task 4: POS request sheet: the match row

**Files:**
- Modify: `src/components/requests/LinkCustomer.jsx`, `src/components/requests/RequestSheet.jsx`
- Test: `src/components/requests/__tests__/RequestSheet.test.jsx`

**Interfaces:**
- Consumes: `order_requests()` fields `match_open`, `matches` (Task 1); POS route `match` (Task 3), called through the sheet's existing `act(route, body)`.
- Produces: `MatchRow({ r, busy, onLink, onNew })` in `LinkCustomer.jsx`, mockup M1: the soft-yellow box (`bg-primary/15`), heading "Possible match" with the help line, one row per match (initials avatar, name, `address · phone` with the matching part in `<mark>`: the address when its part before the first comma equals the request's, the phone when its digits equal the request's), a dark **Link** button per row, and the **New customer** row.

- [ ] **Step 1: Write the failing tests in `RequestSheet.test.jsx`:**
  - With `match_open: true` and two matches, the sheet shows "Possible match", two "Link" buttons, "New customer", the text "Waiting for the customer match", and Approve is disabled.
  - Clicking the first Link calls the edge route `match` with `{ draft: r.id, customer: <first id> }`.
  - Clicking New customer calls `match` with `customer: null`.
  - With `match_open: false` the old `LinkRow` shows ("New customer" / "Link to existing" or the linked row).
  - "Link to existing" on a request whose chat is already on a customer calls `linkMessenger(c.id, r.psid)` once and never `linkMessenger(<old id>, null)` (merge, not unlink).

- [ ] **Step 2: Run them to see them fail**
  Run: `npx vitest run src/components/requests/__tests__/RequestSheet.test.jsx`
  Expected: FAIL.

- [ ] **Step 3: Implement.** `RequestSheet`: show `MatchRow` instead of `LinkRow` while `r.match_open`; `approvable` also needs `!r.match_open`; the `why` line becomes "Waiting for the customer match" when the match is open (it comes first, before stock and fee). `link(c)` drops the unlink step and its comment now says the chat's automatic customer is merged in. Toasts: `taken` → "That customer is on another Messenger now. Pick again." (my call).

- [ ] **Step 4: Run the tests and lint**
  Run: `npx vitest run src/components/requests && npx eslint src --quiet`
  Expected: pass, no output from eslint.

- [ ] **Step 5: Commit** `feat: possible match on the request sheet`.

### Task 5: Order App: latest address, the note, given coupons

**Files:**
- Modify: `src/order/i18n.js`, `src/order/screens/Flow.jsx`, `src/order/App.jsx`, `src/order/order.css`
- Test: `src/order/__tests__/requestSheet.test.jsx` (address step), `src/order/__tests__/logic.test.js` or a new `src/order/__tests__/coupons.test.jsx`

**Interfaces:**
- Consumes: `order_page_state` `given` and `draft.given_coupon` (Task 2); route `coupon` with `{ on, given }` (Task 3).
- Produces:
  - i18n keys (my and en): `saved` → "Latest Address" / `နောက်ဆုံးသုံးခဲ့တဲ့ လိပ်စာ // draft`; `fill_once` → the note / its Burmese draft; `given_title` → "Coupon from Shal Phyoke" / `Shal Phyoke က ပေးတဲ့ coupon // draft`; `until` → "Until {d}" / `{d} အထိ // draft`.
  - The address step (`Place`): when `!state?.saved_place`, the note (`.note`, info icon) right under the heading, above Delivery/Pickup (mockup A1). The saved-place label renders `t("saved")` in sentence case (no tracked capitals), mockup A2.
  - The coupon choice in `App.jsx` local state: `coupon: false | "stamp" | <given id>`, read from the draft as `d.given_coupon ?? (d.coupon ? "stamp" : false)`; sent as `act("coupon", token, { on: coupon === "stamp", given: coupon && coupon !== "stamp" ? coupon : null })`.
  - `Cart`: one `.coupon` button per given coupon (`use_coupon` with its amount) and one for the stamp coupon when `stamps.coupons > 0`; pressing one picks it and unpicks the others (my call: the mockup did not draw the cart); the discount is the picked amount, capped at the food.
  - `Coupons` screen: given coupons first, dark (`.cp.gift`, mockup G3) with `given_title`, the note and `until`; stamp coupons as today. The nav badge counts stamp coupons plus given coupons.

- [ ] **Step 1: Write the failing tests:**
  - Address step with `state.saved_place = null` shows the note text; with a saved place it shows "Latest Address" and no note.
  - `Cart` with `given: [{ id: "g1", amount: 100 }]` and `stamps.coupons = 1` shows two coupon buttons; pressing the ฿100 one calls `onCoupon("g1")`; the shown total drops by 100 (capped at the food).
  - `Coupons` with one given coupon renders "Coupon from Shal Phyoke", its note and "Until 31 Jan".

- [ ] **Step 2: Run them to see them fail**
  Run: `npx vitest run src/order`
  Expected: FAIL.

- [ ] **Step 3: Implement** the Produces items, styles taken from the mockup (`.note`, `.cp.gift`).

- [ ] **Step 4: Run the tests, lint and build**
  Run: `npx vitest run src/order && npx eslint src --quiet && npx vite build`
  Expected: pass.

- [ ] **Step 5: Commit** `feat: latest address note and given coupons in the Order App`.

### Task 6: Customers: Give coupon

**Files:**
- Create: `src/components/customers/GiveCoupon.jsx`
- Modify: `src/components/customers/CustomerSheet.jsx`, `src/api/customers.js`, `src/queries/customers.js`
- Test: `src/components/customers/__tests__/CustomerSheet.test.jsx`

**Interfaces:**
- Consumes: `give_coupon`, `customer_coupons_of` (Task 2).
- Produces:
  - `api.giveCoupon(customerId, { amount, note, expires })` and `api.listCustomerCoupons(customerId)`; hooks `useCustomerCoupons(id, enabled)` and `useGiveCoupon()` (invalidates the coupons key).
  - `CustomerSheet`: for admins only (`useAuth().isAdmin`), a "Coupons" box under Messenger (mockup G1): waiting given coupons (`฿amount · note`, `From <given_by> · until <date>`), waiting stamp coupons (`฿value · stamp card`), and a "Give coupon" button.
  - `GiveCoupon({ customer, onClose })`, mockup G2: quick amounts ฿50 / ฿69 / ฿100 plus Other (number input), note (max 80), optional end date, buttons "Cancel" (soft red) and "Give ฿{n} coupon"; success toast "Coupon given to <name>".

- [ ] **Step 1: Write the failing tests in `CustomerSheet.test.jsx`:**
  - As staff, no "Coupons" box.
  - As admin, the box lists a given coupon "฿100 · Thank you for 1 year" and a "Give coupon" button.
  - In Give coupon, picking ฿100, typing a note and pressing "Give ฿100 coupon" calls `giveCoupon(customer.id, { amount: 100, note: "Thank you for 1 year", expires: null })`.
  - "Other" with `12.5` keeps the Give button disabled.

- [ ] **Step 2: Run them to see them fail**
  Run: `npx vitest run src/components/customers`
  Expected: FAIL.

- [ ] **Step 3: Implement** the Produces items with the house `Sheet`, `Field` and `Button` components.

- [ ] **Step 4: Run the tests, lint and build**
  Run: `npx vitest run && npx eslint src --quiet && npx vite build`
  Expected: pass.

- [ ] **Step 5: Commit** `feat: give a coupon to one customer`.

### Task 7: Docs and the duplicates list

**Files:**
- Modify: `docs/overhaul/pillow-messages.md`, `docs/overhaul/PROJECT-CONTEXT.md`
- Create: `docs/overhaul/2026-12-24-name-duplicates.md`

- [ ] **Step 1:** Add the `🔗 Possible match` ping and `Decide the match in the POS` to `pillow-messages.md`.
- [ ] **Step 2:** Read-only query on production (no writes): customers whose name ends in a space and 4 characters matching the last 4 of their own `messenger_psid`, with name, address, orders and the plain-name customer at the same address if any. Write the list to `2026-12-24-name-duplicates.md` for Damian to merge by hand in Customers. Expected: a short table (or "none").
- [ ] **Step 3:** Update `PROJECT-CONTEXT.md`: built locally, the two migrations and the `messenger` deploy waiting for production, plus the deploy order (migrations → `messenger` → POS and Order App).
- [ ] **Step 4:** Run the full checks: `npx vitest run`, `npx eslint src --quiet`, `npx vite build`, the no-undef check, and pgTAP for `customer_match`, `given_coupons`, `order_page`, `order_requests`, `order_history`, `pickup`, `known_name`, `link_messenger`, `messenger_status`. Expected: all pass (the known time-dependent failures in combine_orders, dashboard and telegram_alerts are not from this branch).
- [ ] **Step 5: Commit** `docs: customer single source built` (`--no-verify`).

### Task 8: Send again after a stock check (mockup section 4, approved 2026-12-24)

Damian: "Don't touch the existing UI components. I'm just approving the new additions." The cart, its lines, totals and button styles stay as they are; only the details card is added and the button's label and action change in this one case.

**Files:**
- Create: `src/order/screens/ResendDetails.jsx`
- Modify: `src/order/screens/Flow.jsx` (Cart renders the card), `src/order/App.jsx` (send path), `src/order/i18n.js`, `src/order/order.css` (`.det` from the mockup), `supabase/functions/messenger/index.ts` (`pagePlace`)
- Test: `src/order/__tests__/resend.test.jsx`, `supabase/functions/messenger/page.test.ts`

**Interfaces:**
- Produces:
  - `resendOf(draft): { fulfilment, address, phone, name } | null` in `src/order/logic.js`: non-null when the page draft is `collecting` and already has `fulfilment` (it was sent once and the stock count sent it back).
  - `ResendDetails({ t, details, onEdit })`: label `t("resend_delivery")` / `t("resend_pickup")`, the card with Deliver or Pick up at the shop, name, phone, address (delivery only), and an Edit link (`t("name_edit")`).
  - Cart: with `resend` set, the card sits under the totals; the button reads `t("send")` and calls `onResend`; Edit calls the old Continue path (address step). Delivery line shows `฿fee` when the draft's fee is known.
  - `App.jsx` `resendCart()`: the same `cart` and `coupon` calls as `continueCart`, then `act("place", token, { fulfilment, address, phone, name })`, then the waiting screen; an `over` answer stays on the cart as today.
  - `samePlace(d, fulfilment, address): boolean` in `page.ts`: true for pickup again, or delivery to the same `address` when `d.fee_done === true`. `pagePlace` with `samePlace`: keeps `d.fee`, `fee_done: true`, skips the phone rule; matches are only looked up when `d.matches` is empty (a decided match is never reopened).
  - i18n: `resend_delivery` "Delivery details" / `ပို့ရမယ့် အချက်အလက် // draft`; `resend_pickup` "Pickup details" / `လာယူမယ့် အချက်အလက် // draft`; `resend_pick` "Pick up at the shop" / `ဆိုင်မှာ လာယူမယ် // draft`.

- [ ] **Step 1: Failing tests:** `resendOf` null for a fresh draft (`fulfilment: null`) and for `approval_wait`; non-null for `collecting` + `fulfilment: "delivery"`. Cart with `resend` shows "Delivery details", the address and "Send order"; clicking it calls `onResend`, Edit calls `onContinue`. `samePlace({ fulfilment: "delivery", address: "Rich Park, Building B", fee_done: true }, "delivery", "Rich Park, Building B")` true; different address false; `fee_done: null` false; pickup → pickup true.
- [ ] **Step 2:** `npx vitest run src/order supabase/functions/messenger` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run && npx eslint src --quiet && npx vite build` and the no-undef check → pass.
- [ ] **Step 5: Commit** `feat: send again after a stock check with the same details`.
