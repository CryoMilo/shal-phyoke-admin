# Order App Restyle and Ongoing Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (Native, Damian's standing choice). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the customer Order App the status link's neo-brutalist look, and let customers follow ongoing orders inside the app.

**Architecture:** The new look replaces the old one inside `src/order/order.css`; computed styles are compared element by element with the approved mockup's screens to prove the match. The status page's body moves out of `TrackPage.jsx` into a shared component that both the status link and the app render. The only database change is one new key, `track_token`, in `order_page_history`; everything else about an ongoing order comes from the existing `get_order_status`.

**Tech Stack:** React 19, Vite 7 (its build flattens nested CSS for Chrome 107 / Safari 16), Supabase Postgres, vitest, pgTAP.

**Spec:** the approved mockup `docs/overhaul/mockups/2026-12-24-order-app-neo.html` (approved 2026-12-24; its embedded `CSS.neo` is the exact stylesheet).

## Damian's changes at the go (2026-12-24), these win over anything below

- **The old look goes.** `order.css` is rewritten in place: overridden old declarations and unused rules are deleted and the new look is written into the same file. There is no `neo.css`. Wherever a task says `neo.css`, read "the look section of `order.css`".
- **Existing logic, states and API calls stay as they are.** The ongoing order screen only adds to them (a `live` screen, a count, one more read of the history on return); `load` keeps its own history read.
- **Reuse the existing components.** No new versions of cards, buttons or the status page's parts.
- **No "Shal Phyoke" brush name** on the status link either: the round logo and the order number stay.

## Global Constraints

- Build exactly what the mockup shows. Propose changes; never slip them in.
- Palette: ink `#1f1a14`, card `#fffaf0`, paper `#efe4d1`, yellow `#f2c12e`, green `#3b7d3e`, soft green `#bfe3c0`, peach `#ffd9b8`, soft red `#fbe3dc`, muted text `#5d5145`, dashes `#e2d6c2`.
- Top bar: the logo alone (50 px), no brush name. Bottom buttons: black, yellow text, yellow hard shadow, no strip behind them, only the blurred fade. Stamp card yellow is `#f2c12e`.
- The status link at `/track/<token>` keeps its look, wording and behaviour, minus the brush name.
- "Ongoing" = placed, not yet delivered, collected or cancelled, and its status link still opens.
- Copy: no ရှင့်, no ။ in new lines, never "rider" for our own staff in new lines, Cancel stays soft red. New Burmese lines are marked `// draft`.
- Local database only: load the migration with `psql`, never `supabase db reset`. Nothing goes to production without Damian's explicit go, after 22:00 Mon–Sat or on Sunday.
- No browser testing of the app by Claude (Damian checks by hand). Final review only after he approves.
- Read `.claude/skills/impeccable/reference/craft-floor.md` right before the first UI edit.
- Never commit `.claude/launch.json`, `.claude/slip-logo-mock.png`, `.claude/vite.*.config.mjs` or `docs/overhaul/assets/lateness-rules-*.png`.
- Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. The pre-commit hook runs the whole vitest suite; never skip it.

## Review Focus

1. **Shop closed (after 21:30):** tapping "Order ကို ကြည့်မယ်" must open the ongoing order, not the Closed screen. (Task 3)
2. **Order combined by the shop with another:** the customer's order must stay ongoing while the combined order is on its way. (Task 1)
3. **Delivered while the app is open:** the card moves to past orders and the count drops when the customer comes back. (Task 4)
4. **Status can't load (bad signal):** the ongoing card still shows its number, dishes and button; the ongoing screen offers retry. (Tasks 3 and 4)
5. **Second order waiting for approval while the first is cooking:** both the clock and the ongoing screen work while browsing. (Task 3)

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261225106000_ongoing_orders.sql` | `order_page_history` + `track_token` |
| `src/track/OrderStatus.jsx` (new) | everything the status page shows below its header, with its loading, error, missing and expired states |
| `src/track/status.css` (new) | styles for the above, scoped to `.ostat`, used by both pages |
| `src/track/TrackPage.jsx`, `track.css` | header, language buttons and page background only |
| `src/order/order.css` | rewritten: the new look, old one deleted |
| `src/order/screens/Live.jsx` (new) | the ongoing order inside the app |
| `src/order/screens/Orders.jsx` | ongoing cards on top, past orders below |
| `src/order/App.jsx`, `logic.js`, `components/Nav.jsx`, `screens/Flow.jsx`, `screens/Menu.jsx`, `i18n.js` | wiring, count, copy |

---

### Task 0: Branch

- [ ] **Step 1:** `git switch -c feat/order-app-neo` from `feat/staff-penalties` (all three unreleased branches go out together).
- [ ] **Step 2:** Commit the mockup, this plan and the three notes files: `docs: Order App restyle mockup and plan`.

---

### Task 1: The history says which orders are ongoing

**Files:**
- Create: `supabase/migrations/20261225106000_ongoing_orders.sql`
- Test: `supabase/tests/database/order_history.test.sql`

**Interfaces:**
- Consumes: `public.get_order_status(p_token text) returns jsonb`, which already follows combined orders and returns `{"state":"expired"}` for cancelled, old or long-finished ones.
- Produces: each `order_page_history` entry gains `track_token` (text): the status link token while the order is ongoing, `null` otherwise.

- [ ] **Step 1: Write the failing tests.** Raise `plan(9)` to `plan(15)`. The six new cases use their own chat, `psid-live`, so the existing nine stay as they are. Set up each order's status inside the transaction and insert its `order_links` row.

| Case | Assertion |
|---|---|
| `pending`, 10 minutes old | `track_token` equals its `order_links.token` |
| `out_for_delivery`, `delivered_at` null | `track_token` is not null |
| `out_for_delivery`, `delivered_at` set | `track_token` is null |
| `completed` | `track_token` is null |
| `cancelled` with `combined_into` = a `pending` order that is not this chat's | listed, `track_token` not null, `total` = the combined order's total |
| `cancelled` with `combined_into` = another order of the same chat | not listed (its target already is) |

- [ ] **Step 2: Run it:** `supabase test db supabase/tests/database/order_history.test.sql`. Expected: FAIL on the new cases (`track_token` missing).
- [ ] **Step 3: Write the migration.** `create or replace function public.order_page_history(p_token text)`, body copied from `20261225101800_given_coupons.sql`, with:
  - `left join public.order_links k on k.order_id = o.id`
  - `cross join lateral (select case when o.created_at > now() - interval '24 hours' then public.get_order_status(k.token) end as j) s`
  - ongoing = `s.j ->> 'state' = 'open' and s.j ->> 'status' in ('pending', 'ready', 'out_for_delivery') and s.j ->> 'delivered_at' is null`, wrapped in `coalesce(…, false)`
  - `'track_token', case when ongoing then k.token end`
  - `'total'`: the status's `total_amount` for a combined-away order (its own is set to 0), else `o.total_amount`
  - the filter `o.pos_order_status <> 'cancelled'` becomes: not cancelled, or ongoing with `o.combined_into` not among the `order_id`s of the same customer's own `bot_orders`
  - Keep `stable security definer set search_path = ''`. `create or replace` keeps the grants; the existing test proves `anon` can still call it.
- [ ] **Step 4: Load and run:** `docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -1 -v ON_ERROR_STOP=1 -q < supabase/migrations/20261225106000_ongoing_orders.sql`, then `notify pgrst, 'reload schema'`, then the test. Expected: 15/15.
- [ ] **Step 5: Commit:** `feat: the order history says which orders are ongoing`.

---

### Task 2: Share the status page's body

**Files:**
- Create: `src/track/OrderStatus.jsx`, `src/track/status.css`
- Modify: `src/track/TrackPage.jsx`, `src/track/track.css`, `src/track/main.jsx`
- Test: `src/track/__tests__/TrackPage.test.jsx` (unchanged, must stay green), `src/track/__tests__/OrderStatus.test.jsx`

**Interfaces:**
- Produces:
  - `OrderStatus({ lang, track })`: `track` is what `useTrack(token)` returns. Renders loading, error with retry, not found, expired, or the open order.
  - `heroOf(o, lang): { key, tone, title, sub, eta }`: `key` from `trackView(o).hero`, `tone` `"y" | "g" | "b"`, `eta` the "10–15" text or `null`.
  - Styles under `.ostat`.

- [ ] **Step 1: Write the failing test** for `heroOf` with the `order()` fixture from `TrackPage.test.jsx`: cooking gives tone `y` and a non-null `eta`; `out_for_delivery` in-house gives key `on_the_way`, tone `b`, `eta` null, and a `sub` containing the Bangkok time; `delivered_at` set gives key `delivered`, tone `g`.
- [ ] **Step 2: Run** `npx vitest run src/track`. Expected: FAIL, `OrderStatus` not found.
- [ ] **Step 3: Move the code.** `SHOP`, `HERO`, `linesOf` and every component from `MessengerIcon` to `Notice` move to `OrderStatus.jsx` unchanged; `Hero` reads `heroOf`. `TrackPage` keeps the language buttons, header and saved language, and renders `<OrderStatus lang={lang} track={track} />`; its `main` becomes `className="track ostat"`.
- [ ] **Step 4: Move the styles.** Every rule in `track.css` from `.loading` on goes to `status.css`, nested in `:root .ostat { … }`; `@keyframes` stay outside the nesting, and `pop` is renamed `card-pop`: `order.css` has a different `pop`, and the app loads both files. The `.track>:nth-child(n)` delays stay in `track.css`, rewritten as `:root .track.ostat>:nth-child(n)` so they still win. `main.jsx` imports `status.css` before `track.css`. The reason for `:root .ostat`: inside the app it must beat both `order.css` and `neo.css`.
- [ ] **Step 5: Run** `npx vitest run src/track`. Expected: PASS, with no edit to `TrackPage.test.jsx`.
- [ ] **Step 6: Commit:** `refactor: the order status body is its own component`.

---

### Task 3: The new look, and the ongoing order screen

**Files:**
- Create: `src/order/neo.css`, `src/order/screens/Live.jsx`
- Modify: `order.html`, `src/order/main.jsx`, `src/order/App.jsx`, `src/order/logic.js`, `src/order/components/Nav.jsx`, `src/order/components/StampCard.jsx`, `src/order/screens/Flow.jsx`, `src/order/screens/Menu.jsx`
- Test: `src/order/__tests__/logic.test.js`, `src/order/__tests__/live.test.jsx`

**Interfaces:**
- Consumes: `OrderStatus`, `useTrack(token)`, `status.css` (Task 2).
- Produces:
  - `Live({ t, lang, token, order })`: `order` is `{ order_number, fulfilment } | null`.
  - `local.live: { token, order_number, fulfilment, from } | null`, with `from` `"home" | "orders"`; `null` in `FRESH`.
  - `openLive(o, from)` in `App.jsx`.

**The look**

- [ ] **Step 1: Fonts.** In `order.html`, load Poppins 400/500/600/700/800, Noto Sans Myanmar 400/500/600/700/800, Noto Sans Thai 400/600/700 and keep Cormorant Garamond 500.
- [ ] **Step 2: Create `neo.css`** from `CSS.neo` in the mockup (a JSON string in its script). Leave out the first `.live{…}` block and the keyframes (Task 2's `status.css` covers them). Translate the mockup's phone frame to the page:

| In the mockup | In `neo.css` |
|---|---|
| `.fr{ … }` around everything | `:root{ … }` (same weight, so the same rules win) |
| `&{ --ink… }` | variables stay on `:root`; `color`, `font-family`, `background` go on `body` |
| `&.l-my .lbl` | `&[lang="my"] .lbl` |
| `&:has(>.cartbar)::after` | `.barfade`, a `<div aria-hidden="true">` that `CartBar` renders with the bar |
| `.live` | `.ostat` |
| `.nav .brand span` rules, `.sc .wave path` | dropped: changed in the components instead |

- [ ] **Step 3: Components.** `Nav`: remove the name `span`, logo `alt="Shal Phyoke"`. `StampCard`: wave `fill="#f2c12e"`. `Flow.jsx`: inline `#6d6252` and `#4a4237` become `#5d5145`, and `#8a3d0c` becomes `#a2400f`. `main.jsx`: import `order.css`, `neo.css`, then `../track/status.css`. Add `.ostat .spin{width:18px;height:18px;border:0;background:none}` to `neo.css`, because the app already has a different `.spin`.
- [ ] **Step 4: Check the build output.** `npm run build`, then confirm the built order stylesheet has no nested `&` and contains `:root .cta`. Expected: both true. Older Android phones inside Messenger can't read nested CSS.

**The screen**

- [ ] **Step 5: Write the failing tests.** In `logic.test.js`:

```js
it("an ongoing order opens even when the shop is closed or paused", () =>
	expect(screenFor({}, menu(), { ...local, screen: "live" }, SUN_NOON)).toBe("live"));
it("and while a second order waits for approval", () =>
	expect(screenFor(page("approval_wait"), menu(), { ...local, browse: true, screen: "live" }, MON_NOON)).toBe("live"));
it("but a payment still comes first", () =>
	expect(screenFor(page("pay_wait"), menu(), { ...local, screen: "live" }, MON_NOON)).toBe("pay"));
```

In `live.test.jsx`, with `fetchStatus` mocked as in `TrackPage.test.jsx`: `Live` shows the order number, the Deliver / Pick up tag, the status title in the app's language and a Refresh button; a failed read shows a retry button.

- [ ] **Step 6: Run** `npx vitest run src/order`. Expected: FAIL on the new cases only.
- [ ] **Step 7: Implement.**
  - `logic.js`: add `"live"` to `BROWSE`; before the closed check in `screenFor`, `if (local.screen === "live") return "live"`.
  - `Live.jsx`: `<main className="page ostat">` with the `.lhead` row, then `<OrderStatus>`.
  - `openLive(o, from)`: goes to `live` with `live: { token: o.track_token, order_number, fulfilment, from }`.
  - `Placed`: the Track link becomes a button with the same class, icon and wording. Tapping it leaves the finished order as "Back to menu" does (`FRESH`, keeping a second cart when `local.second`) and opens `live` with `from: "home"`. Remove `trackUrl` and `TRACK_URL`.
  - `back.live`: to `local.live.from`.
- [ ] **Step 8: Run** `npx vitest run src/order src/track`. Expected: PASS.
- [ ] **Step 9: Commit:** `feat: the Order App in the status link's look, with the ongoing order inside`.

---

### Task 4: Ongoing orders in My orders, and the count on the clock

**Files:**
- Modify: `src/order/screens/Orders.jsx`, `src/order/components/Nav.jsx`, `src/order/App.jsx`, `src/order/i18n.js`
- Test: `src/order/__tests__/orders.test.jsx`

**Interfaces:**
- Consumes: `track_token` (Task 1), `heroOf`, `useTrack` (Task 2), `openLive` (Task 3).
- Produces: `Orders` gains `onOpen(order)` and `onEnded()`; `Nav` gains `ongoing` (number, default 0).

New copy in `i18n.js`:

| Key | Burmese | English |
|---|---|---|
| `ongoing` | `လက်ရှိ Order များ` `// draft` | `Ongoing` |
| `past_orders` | `ပြီးခဲ့တဲ့ Order များ` `// draft` | `Past orders` |
| `my_orders_n` (screen readers, on the clock) | `မှာခဲ့တဲ့ Order များ · လက်ရှိ {n} ခု` `// draft` | `My orders, {n} ongoing` |

- [ ] **Step 1: Write the failing tests** in `orders.test.jsx`, with `fetchStatus` mocked:
  - two ongoing and one past: the Ongoing heading comes first with two cards, then Past orders with one; ongoing cards have the Track button and no Order again; Track calls `onOpen` with that order.
  - no ongoing orders: neither heading shows and the screen is as today.
  - a cooking order's band shows its title and minutes; an order on the way shows when it left.
  - a failed status read leaves the card with its number, dishes and Track button.
  - a status read that comes back delivered or expired calls `onEnded` once.
  - `Nav` with `ongoing={2}` shows 2 on the clock; with 0 it shows no number.
- [ ] **Step 2: Run** `npx vitest run src/order/__tests__/orders.test.jsx`. Expected: FAIL on the new cases.
- [ ] **Step 3: Implement.**
  - `Orders.jsx`: split the history by `track_token`. An `OngoingCard` calls `useTrack(o.track_token)` and shows the `.lst` band from `heroOf` (title; then `eta`, or `sub` when there is none). Tones: `y` yellow, `g` `var(--gs)`, `b` peach. While loading or failed, the band keeps its height without text. The "order again at today's prices" line sits under the Past orders heading when there are ongoing orders, else where it is today.
  - `App.jsx`: add `loadHistory`, run when the screen becomes `home` or `orders`, and when the customer returns to the window on either (`load` is unchanged). `onEnded={loadHistory}`, `onOpen={(o) => openLive(o, "orders")}`, `ongoing={history.filter((o) => o.track_token).length}`.
  - Code comment: `shortcut: the count is read on open and return, not live; poll if customers leave Home open while waiting`.
- [ ] **Step 4: Run** `npx vitest run src/order src/track`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: ongoing orders in My orders, counted on the clock`.

---

### Task 5: Checks and notes

- [ ] **Step 1: Compare with the mockup without opening the app.** Render the mockup's saved screen markup (`SHOTS` in the HTML) with the built order stylesheet, next to the mockup itself, in Chrome at 375 px, both languages. Expected: the same on all 39 screens, apart from parts now changed in components (brand name, wave colour, bar fade). Fix any difference in `neo.css`.
- [ ] **Step 2: Run the full checks,** in this mix so the Mac isn't overloaded: `npx vitest run --maxWorkers=4`, `supabase test db` and `npx eslint .` together, then `npm run build` alone. Expected: vitest and eslint clean, build OK, pgTAP with only the known failures (`combine_orders` 15, `dashboard` 17, `telegram_alerts` 17–19).
- [ ] **Step 3: Update** `PROJECT-CONTEXT.md`, append to `CONVERSATION.md` and `LOG.md`, and commit.
- [ ] **Step 4: Hand over** test links and a short hand-check list: every screen in both languages on a phone, the last screen's button, 1 and 2 on the clock, an order turning delivered, and the shop closed.

## Release (only with Damian's go)

Goes out with the app fixes, check-in and penalties. This part adds one migration, `20261225106000`. The old page ignores the new key, and the new page shows no count without it, so the order of the two doesn't matter. No `messenger` deploy is needed for this part.
