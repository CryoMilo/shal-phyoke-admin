# Buying System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, Damian's standing choice). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the paper stock checks with short per-vendor counts, orders worked out by the app, arrival checks and payments into Overheads.

**Architecture:** Postgres owns vendors, items and rounds; security definer functions make every decision and one minute job (`buy_tick`) opens rounds, hands over and rings. React draws what `buy_mine()` (staff) and `buy_board()` (admins) return. The telegram function only fills templates.

**Tech Stack:** Postgres 17 (Supabase, pg_cron), Deno edge function, React 19, TanStack Query/Router, Tailwind 4 + daisyUI, vitest, pgTAP.

**Spec:** `docs/overhaul/2026-12-29-buying-system-design.md`. Mockup: `docs/overhaul/mockups/2026-12-29-buying-system.html`, source `.source.jsx.txt`.

## Global Constraints
- Branch `feat/buying` from freshly fetched `origin/develop`, bringing over the docs commits of `docs/closing-pot-merged`. Production only after 22:00 Mon–Sat or on Sunday (Bangkok), with Damian's go.
- Local database: load migrations with `scratchpad/q.sh`. Never `supabase db reset`. Never read, print or serve with `supabase/functions/.env`.
- Never touch `print_jobs`, `src/services/printerService.js` or print-bridge. The speaker uses the existing sound: `shop_sound('stock_check', 'Stock check')`.
- Roles from `jwt_role()` / `app_metadata`, never `user_metadata`. Every function: `set search_path = ''`, execute revoked from public and anon.
- Screens and copy match the mockup exactly, except the four differences the design lists. Rows on phones, never tables. Reuse `Button`, `Sheet`, `Segmented`, `DatePicker`, `ErrorState`, `SkeletonRows`, `copyText`, `showToast`.
- Never "rider". Burmese: no ရှင့်, no ။. Cancel buttons say "Cancel" in soft red.
- The repo is public: made-up staff names in tests; no paper photos and no spending figures.
- No browser tests of the app: Damian checks by hand.

## Review Focus
1. The count day falls on a closed day: it moves back to the last open day (Task 2).
2. Two people save, pass or order at the same second: one `ready`, one Mint message, one Overheads record (Tasks 3, 4, 5).
3. An absence is filed after the person counted half their list: only the uncounted half moves (Task 2).
4. Everyone is off, or nobody has items: the minute job neither fails nor loses an item (Task 2).
5. An arrival is never checked: buying is not held back after 24 hours (Task 3).

---

### Task 1: Tables, access and live signal

**Files:**
- Create: `supabase/migrations/20261230100000_buying.sql`
- Test: `supabase/tests/database/buying_setup.test.sql`

**Interfaces — Produces:**
- `buy_vendors(id uuid, name text, days smallint[] (0 = Sunday), order_at time, count_by time, days_before smallint 0–3, by_message bool, lang 'my'|'en'|'th', intro text, category text, emergency bool, position int, removed_at)`; a unique partial index allows one `emergency` row.
- `buy_items(id, name_my, name_en, name_th, vendor_id null, employee_id null, place text, unit, buy_unit, pack_size numeric > 0, kind 'words'|'steps'|'num', target numeric ≥ 0, usual_qty numeric, parts text[] null, emergency bool, position, removed_at)`; the three names must not be blank.
- `buy_rounds(id, vendor_id, state, order_on date, opens_at, count_by timestamptz, by_admin bool, sounded smallint default 0, ready_at, ordered_at, arrives_at, arrived_at, paid_how 'paid'|'later'|'drawer', record_id references overhead_records on delete set null, created_at)`; unique partial index on `vendor_id where state in ('counting','ready')`.
- `buy_lines(round_id, item_id, counter uuid, from_name text, from_reason 'off'|'handed', left_parts jsonb, left_qty numeric, counted_at, counted_name, need int, order_qty int, bought bool, checker uuid, came_qty int, came_at, came_name, added_name, primary key (round_id, item_id))`.
- `buy_answers(round_id, employee_id, answer 'added'|'passed', by_name, primary key (round_id, employee_id))`.
- `buy_team() returns setof uuid`, `buy_off(p_day date) returns setof uuid`.
- Realtime topic `shop:buying`, sent after any change to rounds, lines or answers, with only `{op}` in it. Readable by `is_staff()`.
- `/stock` added to saved staff permissions and `/buying` to admin ones, the way `closing_stock.sql` does it.

- [ ] **Step 1: Failing pgTAP test.** Assert: staff, device and anon cannot select or write any of the five tables; an admin can insert, update and select vendors and items, and only select rounds, lines and answers; an item with a blank `name_th` is refused; a second `emergency` vendor is refused; `buy_team()` holds an active employee with an item and leaves out an inactive one and one with no items; `buy_off` holds an approved `points = 1` absence and an approved `day_off`, and leaves out a waiting request and a `points = 0.5` one; the six vendors exist with the design's categories; Makro has days `{3,6}`, all others `{}`.
- [ ] **Step 2: Run it.** `scratchpad/q.sh < supabase/tests/database/buying_setup.test.sql`. Expected: fails, relation `public.buy_vendors` does not exist.
- [ ] **Step 3: Write the migration.** Seed the six vendors. Only Makro's days are known (Wednesday, Saturday); Damian sets the rest in the app, so the others start with none.
- [ ] **Step 4: Load it and rerun.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: buying tables and access`.

### Task 2: Opening rounds, handover and the speaker

**Files:**
- Create: `supabase/migrations/20261230101000_buying_rounds.sql`
- Test: `supabase/tests/database/buying_rounds.test.sql`

**Interfaces — Consumes:** Task 1. **Produces:**
- `buy_count_day(p_order date, p_before int) returns date`
- `buy_open(p_vendor uuid, p_order date, p_count_by timestamptz, p_admin bool) returns uuid` (internal; null when there is nothing to count)
- `buy_deal(p_round uuid, p_from uuid, p_reason text) returns jsonb` (internal) → `{ moved: int, to: [names] }`
- `buy_settle(p_round uuid) returns void` (internal; moves `counting` → `ready` once and posts `buy_ready`; Task 5 extends it for Emergency)
- `buy_start(p_vendor uuid) returns uuid`, `buy_hand_over(p_round uuid, p_employee uuid) returns jsonb` (admins)
- `buy_tick(p_now timestamptz default now()) returns void`, cron job `buy-tick`, every minute.

- [ ] **Step 1: Failing pgTAP test**, passing `p_now` so no test waits:
  - `buy_count_day('2027-01-04', 1)` (a Monday) = `2027-01-02` with Sunday closed; `buy_count_day('2027-01-06', 1)` = `2027-01-05`; `buy_count_day('2027-01-06', 0)` = `2027-01-06`.
  - Tick at 06:59 on the count day opens nothing; at 07:00 opens one round with a line per item of that vendor; a second tick opens no second one.
  - Finish by 08:00 opens at 06:00.
  - A vendor whose items belong to nobody opens no round.
  - Someone off today: their lines go to people who are here, `from_reason = 'off'`, and numbers handed to each differ by at most 1.
  - An absence filed after 1 of 3 items was counted moves exactly 2.
  - Everyone off: the tick succeeds and every line keeps its counter.
  - `buy_hand_over` moves only uncounted lines, sets `'handed'`, never deals back to the same person, and is refused to staff (42501).
  - `buy_start` while a round is counting raises `Already counting`.
  - Two hours before the finish time one `stock_check` sound is sent, one more 30 minutes before, none after everyone has counted (count rows in `realtime.messages`).
- [ ] **Step 2: Run it.** Expected: fails, function `buy_count_day` does not exist.
- [ ] **Step 3: Implement.** `buy_deal` shuffles the lines and the people with `random()` and deals them out in turn. `buy_tick` takes `pg_try_advisory_xact_lock` so two runs never overlap, and handles each vendor in its own `begin … exception` block, so one failure cannot stop the rest. Opening posts `buy_count` to Telegram.
- [ ] **Step 4: Load and rerun.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: count rounds, handover and speaker`.

### Task 3: Counting and ordering

**Files:**
- Create: `supabase/migrations/20261230102000_buying_orders.sql`
- Test: `supabase/tests/database/buying_orders.test.sql`

**Interfaces — Consumes:** `buy_settle`. **Produces:**
- `buy_need(p_item uuid, p_left numeric, p_word text) returns int` (internal)
- `buy_save_count(p_round uuid, p_counts jsonb) returns void`; `p_counts` = `[{ item, parts: ["5","0"] }]`, one value for an item without parts; a value is a number, `1/2`, `N+`, or `out` / `low` / `have`.
- `buy_order(p_round uuid, p_lines jsonb, p_arrives timestamptz) returns void` (admins); `p_lines` = `[{ item, qty, bought }]`.
- `buy_mine() returns jsonb` (staff) → `{ me, rounds: [{ id, vendor, count_by, lines: [{ item, name, en, unit, kind, target, parts, place, left_parts, from_name, from_reason }] }], arrivals: [{ round, vendor, arrives_at, lines: [{ item, name, unit, ordered, came }] }], emergency: null | { id, names: [text], open: bool }, coming: [{ vendor, count_on, count_by }] }`.
- `buy_board() returns jsonb` (admins) → `{ vendors: [{ id, name, emergency, by_message, lang, intro, next_order, round: null | { id, state, order_on, arrives_at, missing: int, people: [{ id, name, items, done }], off: [{ name, to: [names] }], lines: [{ item, my, en, th, buy_unit, left_text, need, order_qty, bought, came_qty, missed, added_name }] } }] }`.

- [ ] **Step 1: Failing pgTAP test**:
  - Need: target 15 with parts 5 and 0 → 10; target 150, 0 left, pack size 30 → 5; `N+` → 0; `1/2` of target 2 → 2; `low` → `usual_qty`; `have` → 0; more left than the target → 0.
  - On the way: 6 ordered and unchecked lowers the need by 6; at 25 hours past `arrives_at` it does not.
  - Staff save their own lines; someone else's line raises 42501 and saves nothing; an admin may save any; a count after `ordered` raises `Already ordered`; `abc` and `-1` raise `Bad request`.
  - The last count makes the round `ready` and queues exactly one `buy_ready`; correcting a count afterwards updates `need` and queues none.
  - `buy_order` while someone has not counted raises `Not everyone has counted`; a second `buy_order` raises `Already ordered`; an unticked line in a tick-list vendor's round shows `missed` in that vendor's next round.
  - `buy_mine` never contains another person's lines; `buy_board` is refused to staff.
- [ ] **Step 2: Run it.** Expected: fails, function `buy_need` does not exist.
- [ ] **Step 3: Implement.** Every write locks the `buy_rounds` row `for update` first, then checks its state.
- [ ] **Step 4: Load and rerun.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: counts and orders`.

### Task 4: Arrivals and paying

**Files:**
- Create: `supabase/migrations/20261230103000_buying_arrivals.sql`
- Test: `supabase/tests/database/buying_arrivals.test.sql`

**Interfaces — Produces:**
- `buy_save_arrival(p_round uuid, p_lines jsonb) returns void`; `[{ item, came: int }]`, 0 = did not come.
- `buy_send_arrival(p_round uuid, p_to uuid) returns void`
- `buy_pay(p_round uuid, p_amount numeric, p_how text, p_due date default null) returns void` (admins)
- `buy_delete_vendor(p_vendor uuid) returns int` (admins; the number of items left without a vendor)
- `buy_hand_over` and `buy_tick` also move unchecked arrival lines on the arrival day.

- [ ] **Step 1: Failing pgTAP test**:
  - Arrival lines appear in `buy_mine` from 07:00 on the arrival day, not the day before.
  - The checker starts as the counter; `buy_send_arrival` moves only the caller's unchecked lines; sending to an inactive person is refused.
  - The last checked line makes the round `arrived`; with one missing and one short, exactly one `buy_missing` is queued, naming both; with all present, none.
  - `buy_pay` with `paid` adds one Overheads record under Groceries › Vegetables for Veg, dated today; `later` with a due date is unpaid and lands in the due date's month; `later` without one raises `Choose a due date`; `drawer` adds none; a second call raises `Already paid` and adds nothing; a missing `Rice noodles` category is created.
  - Paying before `arrived` raises `Check what arrived first`.
  - Deleting a vendor clears `vendor_id` on its items and returns the count; refused for Emergency and while a round is not `done`.
- [ ] **Step 2: Run it.** Expected: fails, function `buy_save_arrival` does not exist.
- [ ] **Step 3: Implement.** `buy_pay` calls `ensure_overhead_month` before it looks for the category.
- [ ] **Step 4: Load and rerun, together with `overheads.test.sql`.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: arrivals and payments`.

### Task 5: Emergency orders

**Files:**
- Create: `supabase/migrations/20261230104000_buying_emergency.sql`
- Test: `supabase/tests/database/buying_emergency.test.sql`

**Interfaces — Produces:** `buy_emergency_add(p_items uuid[]) returns uuid`, `buy_emergency_qty(p_item uuid, p_qty int)`, `buy_emergency_pass(p_people uuid[])`, `buy_emergency() returns jsonb` → `{ id, state, items: [{ item, my, en, th, buy_unit, qty, added_name }], people: [{ id, name, answer, by_name }], choices: [{ item, my, en, th, who }] }`; `buy_order` accepts the emergency round.

- [ ] **Step 1: Failing pgTAP test**:
  - Adding opens one round and plays one sound; a second person adding joins the same round.
  - An item without the emergency mark is refused.
  - Adding answers for the adder and the item's owner; passing for three others leaves only the rest open; the last answer makes it `ready` and queues one `buy_emergency` with the full list.
  - Adding while `ready` queues the new list again; adding after `ordered` starts a new round.
  - Someone off today is not waited for, also when the absence is filed after the round opened and theirs was the last open answer.
  - An amount of 0 removes the item, but the last item stays and raises `Keep at least one item`.
  - A device account is refused.
- [ ] **Step 2: Run it.** Expected: fails, function `buy_emergency_add` does not exist.
- [ ] **Step 3: Implement; extend `buy_settle` and `buy_tick`.**
- [ ] **Step 4: Load and rerun all five `buying_*` tests at once.** Expected: all pass.
- [ ] **Step 5: Commit** `feat: emergency orders`.

### Task 6: Telegram messages

**Files:**
- Create: `supabase/functions/telegram/units.ts`
- Modify: `supabase/functions/telegram/templates.ts`, `messages.ts`
- Test: `supabase/functions/telegram/messages.test.ts`, `templates.test.ts`

**Interfaces — Produces:** `UNITS`, `amountIn(qty: number, unit: string, lang: "my"|"en"|"th"): string` (the app imports it too). Template keys `buy_emergency`, `buy_ready`, `buy_missing` (Mint, admin; group `buying`) and `buy_count`, `buy_emergency_open` (Wobble, staff; group `buying_staff`).

- [ ] **Step 1: Failing tests.** `amountIn(10, "kg", "th")` = `10 กก.`; `amountIn(1, "box", "en")` = `1 box`; `amountIn(2, "box", "en")` = `2 boxes`; an unknown unit is shown as typed. Each of the three Mint texts equals the mockup's wording for its sample; `buy_missing` leaves out the "short" part when nothing was short; Mint's go only to admins and Wobble's only to staff; a group switched off sends nothing.
- [ ] **Step 2: Run** `npx vitest run supabase/functions/telegram`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Mint's texts come from `mint.jsx` in the mockup source. Wobble's drafts: `ဟဲ့ {vendor} အတွက် ပစ္စည်းစစ်ရမယ့်နေ့\n\n{count_by} မတိုင်ခင် ကိုယ့်စာရင်း စစ်ပေးကြပါဦး` and `ဟဲ့ {items} ကုန်သွားပြီ\n\nလိုတာရှိရင် app ထဲမှာ ထည့်ပါ၊ မလိုရင် Pass နှိပ်ပါ`. Settings › Bot alerts lists the new groups by itself.
- [ ] **Step 4: Rerun.** Expected: pass.
- [ ] **Step 5: Commit** `feat: buying messages`.

### Task 7: App data and rules

**Files:**
- Create: `src/api/buying.js`, `src/queries/buying.js`, `src/components/buying/buyingLogic.js`
- Modify: `src/api/settings.js` (default pages: `/stock` for staff, `/buying` for admins; `/buying` admin only), `src/components/shell/nav.js` (Menu group: "Stock" and "Buying")
- Test: `src/components/buying/__tests__/buyingLogic.test.js`, `src/api/__tests__/settings.test.js`, `src/components/shell/__tests__/nav.test.js`

**Interfaces — Produces:**
- `answered(line, value)`, `stepsFor(target)`, `matches(item, query)`, `messageFor(vendor, lines)`, `shareEvenly(items, people) → { [itemId]: personId }`, `staffCards(mine, pathname) → [{ kind, title, sub, to }]`
- Hooks `useMine`, `useBoard`, `useEmergency`, `useBuyItems`, `useBuyVendors`, and one mutation per function; all refetch on `shop:buying` through `subscribeShop`.

- [ ] **Step 1: Failing tests.** `stepsFor(3)` = `["0","1/2","1","2","3+"]`; an item with two parts is answered only when both are; `matches` finds eggs by `ไข่`, `egg` and `ကြက်ဥ`; `messageFor` gives the preset, a blank line, then `เส้นขนมจีนใหญ่ - 10 แพ็ค`, and no leading blank line without a preset; `shareEvenly` differs by at most 1 in total and within each vendor, and keeps one shelf together where that allows; `staffCards` gives emergency, count, handed over, arrival in that order, skips the page that is open, and says "Nilar is off today" for `off` and "From Nilar" for `handed`; saved staff permissions that hold `/buying` lose it.
- [ ] **Step 2: Run** `npx vitest run src/components/buying src/api src/components/shell`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** `shareEvenly`: per vendor, sort by shelf and cut into equal runs, starting each vendor with whoever has the fewest so far.
- [ ] **Step 4: Rerun.** Expected: pass.
- [ ] **Step 5: Commit** `feat: buying data layer`.

### Task 8: Staff screens

**Files:**
- Create: `src/pages/Stock.jsx`, and in `src/components/buying/`: `TaskCards.jsx`, `CountRow.jsx`, `CountPage.jsx`, `TickRow.jsx`, `ArrivalPage.jsx`, `EmergencyPage.jsx`, `PickSheet.jsx`
- Modify: `src/router.jsx` (`/stock`, `/stock/count/$roundId`, `/stock/arrival/$roundId`, `/stock/emergency`), `src/components/shell/AppShell.jsx` (cards inside the sticky header on phones, at the top of `<main>` on computers; staff only)
- Test: `src/pages/__tests__/Stock.test.jsx`, `src/components/buying/__tests__/TaskCards.test.jsx`

**Interfaces — Consumes:** Task 7. **Produces:** `EmergencyPage({ me })` and `TickRow`, used again in Task 9.

- [ ] **Step 1: Failing tests.** The card shows on `/orders` and not on its own page; no card and no request for admins and devices; "Next: ကြက်ပေါင်" until all are answered, then Save sends the typed values; a failed save keeps them; what was typed survives a reload (localStorage per round, cleared once saved); arrival "Save, 1 didn't come" sends 0 for that item; Send to someone lists neither me nor people who are off; Pass for all left sends every open person.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Build from the mockup source.** Follow impeccable's craft floor.
- [ ] **Step 4: Rerun, then compare with the mockup** at 390 and 320 px with the scratch pixel compare. Expected: only cursor and focus ring differences.
- [ ] **Step 5: Commit** `feat: staff stock pages`.

### Task 9: Admin buying pages

**Files:**
- Create: `src/pages/Buying.jsx`, and in `src/components/buying/`: `Overview.jsx`, `VendorPage.jsx`, `MessageSheet.jsx`, `ArrivesSheet.jsx`, `PaySheet.jsx`
- Modify: `src/router.jsx` (`/buying`, `/buying/$vendorId`, admin only)
- Test: `src/pages/__tests__/Buying.test.jsx`

- [ ] **Step 1: Failing tests.** Order stays disabled as "Waiting for 2 staff"; Hand over names who got the items; Copy puts `messageFor` on the clipboard and shows "Copied"; a failed copy says so; a tick-list vendor shows Missed, To buy, Bought and "Ordered, keep N for next time"; Pay later needs a due date; From drawer explains it adds nothing; an ordered vendor lists who has not checked the arrival.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Build from the mockup source.**
- [ ] **Step 4: Rerun and compare with the mockup.** Expected: pass; same picture.
- [ ] **Step 5: Commit** `feat: admin buying pages`.

### Task 10: Items, vendors and assigning

**Files:**
- Create: `src/components/buying/ItemsTab.jsx`, `ItemSheet.jsx`, `VendorsTab.jsx`, `VendorSheet.jsx`, `AssignTab.jsx`, `ShareSheet.jsx`
- Modify: `src/pages/Buying.jsx`
- Test: `src/components/buying/__tests__/AssignTab.test.jsx`, `VendorsTab.test.jsx`, `ItemsTab.test.jsx`

- [ ] **Step 1: Failing tests.** Save is off until all three names are filled; dropping a ticked item moves every ticked item, dropping an unticked one moves only that; on a phone, tick then "Give 3 items to" then a person; Share evenly lists people with current counters ticked and changes nothing on Cancel; deleting asks first, then the red notice counts the items and goes away once each has a vendor; the preset text field shows only for vendors you message.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Build from the mockup source.** The item sheet also needs fields the mockup left out, or a new item cannot be counted: unit, how it is counted, shelf, and pack size.
- [ ] **Step 4: Rerun and compare with the mockup** at 390 px and 1180 px. Expected: pass.
- [ ] **Step 5: Commit** `feat: buying setup pages`.

### Task 11: The item list

**Files:**
- Create: `docs/overhaul/2026-12-29-buying-items.md` (for Damian to correct), then `supabase/migrations/20261230105000_buying_items.sql`

- [ ] **Step 1: Write the list** from the four papers (about 130 rows): Burmese, English, Thai, vendor, shelf, unit, kind, keep, pack size, emergency. Use the minimums in the git-ignored old export where a name matches; mark every guess. Tomato goes to Veg only; "–" rows such as cardamom are left out and listed below the table.
- [ ] **Step 2: Damian corrects it.** The build carries on; only the release waits for this.
- [ ] **Step 3: Turn it into the migration.** Items start with nobody assigned, so nothing opens or rings until he shares them out.
- [ ] **Step 4: Test.** Load it. Expected: the row count equals the list's, no blank names, no duplicate Burmese names, and `buy_tick()` opens nothing.
- [ ] **Step 5: Commit** `feat: buying item list`.

### Task 12: Whole check

- [ ] **Step 1: In parallel:** `npm run lint`, `npm test`, `npm run build`, and every `supabase/tests/database/*.test.sql`. Expected: all pass.
- [ ] **Step 2: Walk one full week on the local database** by calling `buy_tick` with made-up times: Makro counted on Tuesday, one person off, ordered, one item missing, paid; one emergency order. Expected: 5 kinds of message queued once each and one Overheads record per payment.
- [ ] **Step 3: Local advisors** (`supabase db advisors --local`). Expected: nothing new for `buy_*`.
- [ ] **Step 4: Update the notes**, commit, and list the calls made. The final review waits until Damian approves the build.

## Release (needs Damian's go)
1. Backup, migrations, `telegram` function, then `develop` → `main`.
2. In the app: correct vendor days, check amounts, Share evenly.
3. Watch the first Makro round from count to payment. The papers stay in use until then.
