# Pillow (Messenger bot) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pillow answers every kind of message in the approved case book the way the admins would, never handles an amount itself, can be switched off from the admin panel, and saves daily numbers.

**Architecture:** The code keeps driving the steps. Gemini only returns what the customer means (a structured reading) and one short reply line. A new pure function `decide()` turns the reading plus the shop facts into an action. `index.ts` only carries out actions (I/O). Every price, fee, total, hour and status line is written by code from the database (`lines.ts`). Each step Pillow takes is written to a `bot_events` table, and the admin panel reads the daily numbers from it.

**Tech Stack:** Supabase edge function (Deno, TypeScript), Postgres + pgTAP, Gemini REST with `responseSchema`, Meta Send API (text, image, quick replies), Telegram (the Pillow bot), React 19 admin panel (TanStack Router/Query), vitest.

**Spec:** `docs/overhaul/2026-12-21-messenger-case-book.md` (approved by Damian 2026-12-21). Earlier design: `docs/overhaul/2026-12-21-messenger-flow-test-design.md`.

## Global Constraints

- Branch `feat/messenger-bot`. Local stack only (`supabase start`, `supabase db reset`, `supabase functions serve --env-file supabase/functions/.env`). No production DB change, deploy or Meta change without Damian's explicit go, and only after 22:00 Mon–Sat or on Sunday (Asia/Bangkok).
- Never switch git branches in this folder while `functions serve` runs.
- **Gemini never handles amounts:** no prices in the menu text it gets, and no baht number in anything it writes. Code writes every price, fee and total.
- The order summary is always `summaryText()` (the POS Copy-order text).
- Reply style: one short line, ends ရှင့်, softened with လေး, no ။, at most one 🙏🏼, never အမ/ညီမ/အကို/ကို or a name. Numbers in English digits.
- Language: English-only messages get English lines; any Thai letter (U+0E00–U+0E7F) hands over at once.
- Shop facts: open on the days in `app_settings` key `sidebar_permissions` → `openingDays` (JS days, 0 = Sunday; default Mon–Sat). Orders accepted 09:30–21:30 Asia/Bangkok. Day menu (dishes tagged `day`) 09:30–18:00, night menu (tagged `night`) 18:00–21:30. Untagged dishes: all day.
- Fee list (the bot answers these itself): ฿20 Rich Park, Lumpini A, Lumpini B, Lumpini Huamak, The Rich, Blitz A, Blitz B, Blitz C; ฿10 Rye A, Rye B. Anywhere else, an admin sets the fee. COD only for places on this list.
- Payment: PromptPay QR by default; TrueMoney QR when asked; KPay hands over; COD orders get "COD" in the General Note and no slip step.
- Add-on: while the customer's last bot order is `pending`, `preparing` or `ready`, new dishes are an add-on with fee 0, noted "Add to #ORD-…", and the Pillow bot posts `[add-on] combine into #ORD-…`. Once it's `out_for_delivery` or later, it's a normal new order.
- Telegram: a new bot named **Pillow** (Damian creates it and adds it to the Admins and Staff groups) does all of this bot's Telegram work instead of Cocoa. Env: `PILLOW_TOKEN`, `ADMIN_CHAT_ID`, `STAFF_CHAT_ID`, webhook secret `TELEGRAM_WEBHOOK_SECRET`. Stock checks go to Staff; everything else (fee, slip/Paid, COD Place, handovers, add-on, exchange, 👎) goes to Admins (Damian confirmed).
- Voice message: Pillow greets, says it is Pillow, an AI taking orders, and is sorry it can't hear voices like a person; it asks them to type. No handover (Damian).
- Handover lines: customer gets `ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်`. Exchange posts `{name} ဘတ်လာလဲနေပါတယ်` to Admins.
- Name: Pillow. It reveals that it's an AI only in the feedback message after a hands-free delivered order, or when asked directly. It never claims to be a person.
- Real customer chats stay in gitignored `exports/` and are never printed or sent to a free Gemini key. Test cases are synthetic.
- Every admin-panel screen goes through the impeccable skill: mockup first, Damian approves it, and the build matches it.
- Secrets: never print them; check them by length only.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. After each run, append to `docs/overhaul/LOG.md` and `CONVERSATION.md` without reading them, and update `PROJECT-CONTEXT.md`.
- Tests: `npx vitest run supabase/functions/messenger` (unit) and `supabase test db` (pgTAP). The pre-commit hook runs lint plus all vitest.

## Review Focus

1. **A sticker or 👍 sent while waiting for the slip** must not be taken as a slip. Stickers arrive as `image` attachments carrying `payload.sticker_id`. Test in Task 6.
2. **Mixed Burmese and English** ("Set A 2 ခု", "Rye B ပို့ပေး") must count as Burmese, not English-only. Test in Task 1.
3. **Bangkok time at the edges:** 17:59 vs 18:00, 21:29 vs 21:30, and a UTC instant that is still Saturday in UTC but already Sunday in Bangkok. Test in Task 1.
4. **Near-miss place names:** "The Rich" must not match "Rich Park", "Rye condo building B" must match Rye B, and "Lumpini Huamark" (a typo) is not on the list, so it goes to an admin. Test in Task 1.
5. **Switched off mid-order, then on again:** messages sent while off get no reply but are logged as `off`. When Pillow is back on, the open draft carries on from its step. Test in Task 5.

---

## File Structure

| File | Job |
|---|---|
| `supabase/functions/messenger/shop.ts` (new) | Pure shop facts: open/closed, day/night menu, fee list, language of a message |
| `supabase/functions/messenger/lines.ts` (new) | Every line the code writes, in Burmese and English: SAY, prices, fees, hours, menu, status, Pillow lines |
| `supabase/functions/messenger/flow.ts` | Adds `decide()` and add-on/COD aware `nextStep`; `matchItems` learns day/night |
| `supabase/functions/messenger/bot.ts` | `menuText` without prices; prompt rewritten from the case book; `parseEvents` learns stickers, audio, quick replies, Messenger payment messages |
| `supabase/functions/messenger/services.ts` | Reading v2 schema; images sent to Gemini inline; `sendQuickReplies`; QR images from storage |
| `supabase/functions/messenger/index.ts` | Carries out `decide()` actions; logs events; off switch; COD; add-on; feedback |
| `supabase/functions/messenger/cases.json` (new) | Synthetic test messages, at least two per case-book row |
| `scripts/pillow-eval.mjs` (new) | Runs `cases.json` through `readMessage` + `decide`, prints pass/fail per row |
| `supabase/migrations/20261222100000_pillow.sql` (new) | bot_orders columns, `bot_events`, `bot_place_order` v2, `pillow_day()`, storage bucket `pillow` |
| `supabase/migrations/20261222100100_pillow_search_words.sql` (new) | Menu aliases from the approved search-words list |
| `supabase/tests/database/pillow.test.sql` (new) | pgTAP for the migration |
| `src/api/pillow.js`, `src/queries/pillow.js`, `src/pages/settings/PillowPage.jsx` (new) | Admin panel: switch, menu links, daily numbers |
| `src/pages/Settings.jsx`, router file | A "Pillow" row linking to the new page |

---

### Task 0: The Pillow Telegram bot replaces Cocoa

**Files:**
- Modify: `supabase/functions/messenger/services.ts`, `supabase/functions/messenger/index.ts`, `supabase/functions/.env.example` (names only, no values)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Produces: `tg(method: string, body: Record<string, unknown>)` (uses `PILLOW_TOKEN`; replaces `cocoa`), `adminChat()`, `staffChat()`, and `chatFor(kind: "stock" | "fee" | "slip" | "cod" | "handover" | "addon" | "feedback"): string` in `flow.ts` (stock → staff, all else → admins). `onTelegram` accepts taps from either group.

- [ ] **Step 1: Failing test:** `expect(chatFor("stock", { admins: "A", staff: "S" })).toBe("S")` and `chatFor("slip", …)` is `"A"` (`chatFor` takes the two ids as its second argument so it stays pure).
- [ ] **Step 2: Run** `npx vitest run supabase/functions/messenger/flow.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**; rename every `cocoa(` call to `tg(` with `chat_id: chatFor(...)`. Keep the Mint QR fallback until Task 7.
- [ ] **Step 4: Run all messenger tests.** Expected: PASS. Damian then sets the Pillow bot's webhook to `/messenger/telegram` with the secret (local tunnel when testing).
- [ ] **Step 5: Commit** `feat(pillow): own Telegram bot; stock checks to Staff, the rest to Admins`.

---

### Task 1: Shop facts (`shop.ts`)

**Files:**
- Create: `supabase/functions/messenger/shop.ts`
- Test: `supabase/functions/messenger/shop.test.ts`

**Interfaces:**
- Produces:
  - `bangkokNow(now: Date): { day: number; minutes: number }`. Day is 0–6 (0 = Sunday) and minutes count from midnight, both in Asia/Bangkok.
  - `shopState(now: Date, openingDays: number[]): "open" | "closed_day" | "before_open" | "after_close"`. Open means 09:30 ≤ t < 21:30.
  - `menuPart(now: Date): "day" | "night"`, where night means t ≥ 18:00.
  - `availableNow(tags: string[] | null, part: "day" | "night"): boolean`
  - `FEES: { place: string; fee: number; words: string[] }[]`
  - `feeFor(address: string | null): { place: string; fee: number } | null`
  - `language(text: string): "my" | "en" | "th"`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { availableNow, feeFor, language, menuPart, shopState } from "./shop.ts";

const bkk = (iso: string) => new Date(`${iso}+07:00`);
const DAYS = [1, 2, 3, 4, 5, 6];

describe("shopState", () => {
	it("is open 09:30 to 21:30 on an opening day", () => {
		expect(shopState(bkk("2026-12-21T09:29"), DAYS)).toBe("before_open");
		expect(shopState(bkk("2026-12-21T09:30"), DAYS)).toBe("open");
		expect(shopState(bkk("2026-12-21T21:29"), DAYS)).toBe("open");
		expect(shopState(bkk("2026-12-21T21:30"), DAYS)).toBe("after_close");
	});
	it("uses Bangkok's day, not UTC's", () => {
		// 2026-12-19T17:30Z is Saturday in UTC, Sunday 00:30 in Bangkok
		expect(shopState(new Date("2026-12-19T17:30:00Z"), DAYS)).toBe("closed_day");
	});
});

describe("day and night menu", () => {
	it("switches at 18:00", () => {
		expect(menuPart(bkk("2026-12-21T17:59"))).toBe("day");
		expect(menuPart(bkk("2026-12-21T18:00"))).toBe("night");
	});
	it("keeps untagged dishes all day", () => {
		expect(availableNow(null, "night")).toBe(true);
		expect(availableNow(["night"], "day")).toBe(false);
		expect(availableNow(["day", "best-seller"], "day")).toBe(true);
	});
});

describe("feeFor", () => {
	it("knows the nearby places", () => {
		expect(feeFor("Rye condo building B")).toEqual({ place: "Rye B", fee: 10 });
		expect(feeFor("lumpini huamak")).toEqual({ place: "Lumpini Huamak", fee: 20 });
		expect(feeFor("Blitz C room 1203")).toEqual({ place: "Blitz C", fee: 20 });
	});
	it("does not guess near misses", () => {
		expect(feeFor("The Rich")).toEqual({ place: "The Rich", fee: 20 });
		expect(feeFor("Rich Park")).toEqual({ place: "Rich Park", fee: 20 });
		expect(feeFor("Lumpini Huamark")).toBeNull();
		expect(feeFor("Lumpini")).toBeNull(); // which building?
		expect(feeFor("https://maps.app.goo.gl/xyz")).toBeNull();
	});
});

describe("language", () => {
	it("tells English-only, Thai and Burmese apart", () => {
		expect(language("Hi, can I order 2 mohinga?")).toBe("en");
		expect(language("Set A 2 ခု")).toBe("my");
		expect(language("สวัสดีค่ะ")).toBe("th");
		expect(language("👍")).toBe("my"); // nothing to go on: the shop's default
	});
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/shop.test.ts`
Expected: FAIL, `Cannot find module './shop.ts'`.

- [ ] **Step 3: Implement `shop.ts`**

- Bangkok time is UTC+7 with no daylight saving. Use `new Date(now.getTime() + 7 * 3600_000)` with the `getUTC*` getters.
- `feeFor`: lower-case the text and collapse spaces. `words` holds each place's spellings: building letters as "a" / "bldg a" / "building a", "huamak" and "hua mak", and the condo names. Match the place name first and the building letter second, so that "Rye B" needs both "rye" and a B-building token.
  - The Rich: match it only when "the rich" appears and "park" does not.
  - Rich Park: match when "rich park" appears.
- `language`: any Thai letter means `th`. Otherwise it is `en` when there is at least one Latin letter and no Burmese letter (U+1000–U+109F). Anything else is `my`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run supabase/functions/messenger/shop.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/shop.ts supabase/functions/messenger/shop.test.ts
git commit -m "feat(pillow): shop facts: hours, day/night menu, fee list, language"
```

---

### Task 2: Lines the code writes (`lines.ts`)

**Files:**
- Create: `supabase/functions/messenger/lines.ts`
- Modify: `supabase/functions/messenger/index.ts` (drop the local `SAY`; import `say` texts from `lines.ts`)
- Test: `supabase/functions/messenger/lines.test.ts`

**Interfaces:**
- Consumes: `language` type `"my" | "en"` (from Task 1).
- Produces:
  - `type Lang = "my" | "en"`.
  - `SAY: Record<Lang, {...}>`, with the same keys as today's `SAY` plus `voiceNote`, `closedDay`, `hours`, `codNo`, `whoAmI`, `feedbackAsk`, `feedbackThanks`, `addonNote`.
  - `priceText(lang, items: { name: string; english?: string | null; price: number }[]): string`
  - `feeText(lang, place: string, fee: number): string`
  - `menuLinkText(lang, part: "day" | "night", link: string): string`
  - `notNowText(lang, dish: string, part: "day" | "night"): string`. The part is the one the dish belongs to.
  - `statusText(lang, status: string, trackLink: string, rideLink: string | null): string`
  - `exchangeNote(name: string | null): string`
  - `handoverNote(reason: string, name: string | null, text: string): string`
  - `addonNote(orderNumber: string): string`

Copy, Burmese. Lines marked (real) are the admins' own; lines marked (draft) are for Damian to approve at plan review:

| Key | Text |
|---|---|
| closedDay | `တနင်္ဂနွေနေ့တိုင်း ဆိုင်ပိတ်ပါတယ်ရှင့်` (real) |
| hours | `ဆိုင်ဖွင့်ချိန် မနက် 9:30AM မှ ည 10:00PM အထိပါရှင့်\nSunday တိုင်း ဆိုင်ပိတ်ပါတယ်` (real, shortened) |
| menu day | `မနက် 9:30 ကနေ ညနေ ၆:၀၀ နာရီအထိရတဲ့ Menu လေးပါ\n{link}` (real) |
| menu night | `ညနေ ၆:၀၀ ကနေ ည 9:30 အထိရတဲ့ Menu လေးပါ\n{link}` (draft) |
| notNow day dish | `{dish}က ညနေ ၆ အထိပဲ ရတာပါရှင့်` (real) |
| notNow night dish | `{dish}က ညနေ ၆ နာရီကစပြီး ရတာပါရှင့်` (draft) |
| price | `{dish} {price} ပါရှင့်`, one line per dish (real style) |
| fee | `{place} ကို ပို့ခ {fee} ပါရှင့်` (draft) |
| codNo | `Deli ကို bolt နဲ့ ပို့ပေးပါတယ်ရှင့် COD မရသေးပါဘူးရှင့်` (real) |
| status pending / preparing | `ချက်ပေးနေပါပြီရှင့် ခဏလေးစောင့်ပေးပါနော်\n{track}` (draft) |
| status ready | `ပြင်ဆင်ပြီးပါပြီ ပို့ပေးပါတော့မယ်ရှင့်\n{track}` (draft) |
| status out_for_delivery | `လာပို့နေပါပြီရှင့်\n{ride or track}` (draft) |
| status delivered | `ပို့ခဲ့ပါပြီရှင့်` (real) |
| voiceNote | `မင်္ဂလာပါရှင့် ကျွန်မက Shal Phyoke မှာ order လက်ခံပေးနေတဲ့ AI Pillow ပါ အသံကို လူတွေလို နားမထောင်နိုင်လို့ တောင်းပန်ပါတယ်ရှင့် စာလေးနဲ့ ရိုက်ပေးပါနော်` (draft, Damian's content); English: "Hello! I'm Pillow, Shal Phyoke's AI assistant taking orders. Sorry, I can't listen to voice messages like a person can. Could you type it for me?" |
| whoAmI | `ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် လိုအပ်တာ ပြောပေးပါနော်` (draft) |
| feedbackAsk | `ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် ဒီနေ့ order လေး အဆင်ပြေရဲ့လားရှင့်` + buttons `👍 အဆင်ပြေတယ်` / `👎 အဆင်မပြေဘူး` (draft) |
| feedbackThanks | `ကျေးဇူးပါရှင့် 🙏🏼` (real) |
| exchange note (Admins) | `{name} ဘတ်လာလဲနေပါတယ်` (Damian) |
| add-on note (Admins) | `[add-on] combine into #{order}` (Damian) |

English: plain short equivalents in the same order, for example "Sorry, we're closed on Sundays", "{dish} is ฿{price}" and "Delivery to {place} is ฿{fee}". The receipt stays the POS text in both languages.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { SAY, feeText, priceText, statusText, exchangeNote } from "./lines.ts";

describe("lines", () => {
	it("writes prices from the numbers it is given", () => {
		expect(priceText("my", [{ name: "ရှမ်းခေါက်ဆွဲ", price: 79 }])).toBe("ရှမ်းခေါက်ဆွဲ 79 ပါရှင့်");
		expect(priceText("en", [{ name: "ရှမ်းခေါက်ဆွဲ", english: "Shan noodles", price: 79 }])).toBe("Shan noodles is ฿79");
	});
	it("writes the fee for a place", () => {
		expect(feeText("my", "Rye B", 10)).toBe("Rye B ကို ပို့ခ 10 ပါရှင့်");
	});
	it("shows the ride link once the order is out", () => {
		expect(statusText("my", "out_for_delivery", "T", "https://bolt.eu/r/1")).toContain("https://bolt.eu/r/1");
		expect(statusText("my", "pending", "https://x/track/t", null)).toContain("https://x/track/t");
	});
	it("posts the exchange note with the name", () => {
		expect(exchangeNote("Ko Ko")).toBe("Ko Ko ဘတ်လာလဲနေပါတယ်");
	});
	it("follows the reply rules in every Burmese line", () => {
		for (const t of Object.values(SAY.my).filter((v) => typeof v === "string") as string[]) {
			expect(t).not.toMatch(/။|အမ|ညီမ|အကို/);
		}
	});
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/lines.test.ts`
Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement `lines.ts`** with the copy above. Move today's `SAY` from `index.ts` into `SAY.my` unchanged, and point `index.ts` at `SAY.my` for now (Task 5 passes the language through).

- [ ] **Step 4: Run all the messenger tests**

Run: `npx vitest run supabase/functions/messenger`
Expected: PASS (the 24 existing tests plus the new ones).

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/lines.ts supabase/functions/messenger/lines.test.ts supabase/functions/messenger/index.ts
git commit -m "feat(pillow): every code-written line in one place, Burmese and English"
```

---

### Task 3: Database: columns, events, COD and add-on orders, daily numbers

**Files:**
- Create: `supabase/migrations/20261222100000_pillow.sql`
- Test: `supabase/tests/database/pillow.test.sql`

**Interfaces:**
- Produces (used by Tasks 5–9 and 12):
  - `bot_orders` new columns: `pay text not null default 'promptpay' check (pay in ('promptpay','truemoney','cod'))`, `addon_to uuid references public.orders(id)`, `feedback text check (feedback in ('up','down'))`, `lang text not null default 'my' check (lang in ('my','en'))`.
  - `bot_events (id bigint generated always as identity primary key, psid text not null, draft_id uuid references bot_orders(id) on delete set null, kind text not null check (kind in ('reply','handover','placed','feedback','gemini','off','error')), reason text, hands_free boolean, tokens_in int, tokens_out int, created_at timestamptz not null default now())`, with an index on `(created_at)` and RLS on with no policies (service role only).
  - `bot_place_order(p_draft uuid)` v2. When `pay = 'cod'`: `payment_status 'unpaid'`, `payment_method null`, and General Note (`orders.notes`) `COD`. When `addon_to` is set: delivery fee 0, and the note gets `Add to #<that order_number>` (joined with ` · ` when there is also COD). The return value gains `addon_to_number text`.
  - `pillow_day(p_day date) returns jsonb`: `{ chats, replies, placed, hands_free, handovers: {reason: n}, feedback_up, feedback_down, tokens_in, tokens_out }` for that Bangkok day. It is `security definer`, raises `42501` unless `public.is_admin()`, and is granted to `authenticated`.
  - `app_settings` row `pillow` seeded as `{"enabled": true, "menuLinks": {"day": "", "night": ""}}`.
  - Storage bucket `pillow` (private) for `promptpay.jpg` and `truemoney.jpg`.

- [ ] **Step 1: Write the failing pgTAP test**

Assertions (`plan(10)`):
- `has_column('bot_orders','pay')`, `has_column('bot_orders','addon_to')`, `has_table('bot_events')`.
- A COD draft placed by `bot_place_order` gives an order with `payment_status = 'unpaid'` and `notes = 'COD'`.
- An add-on draft (`addon_to` = an existing order `#ORD-1`, `fee = 0`) gives an order with `delivery_fee = 0`, a note containing `Add to #ORD-1`, and `addon_to_number = 'ORD-1'` in the return value.
- A normal draft is still `paid`/`qr` with a null note (no regression).
- `pillow_day(current_date)` counts two `reply` events from one psid as `chats = 1, replies = 2`, and counts a `handover` with reason `thai` under `handovers.thai = 1`.
- `pillow_day` run as a `staff` user throws `42501`.
- `select value->>'enabled' from app_settings where key = 'pillow'` is `'true'`.

- [ ] **Step 2: Run it and watch it fail**

Run: `supabase db reset && supabase test db`
Expected: FAIL on `has_column('bot_orders','pay')`.

- [ ] **Step 3: Write the migration** as the interfaces say. `pillow_day` groups on `(created_at at time zone 'Asia/Bangkok')::date = p_day`. Keep `bot_place_order` idempotent per draft, as it is now. Follow the supabase-postgres-best-practices rules: `set search_path to ''`, revoke from public, an index for the day query.

- [ ] **Step 4: Run it and see it pass**

Run: `supabase db reset && supabase test db`
Expected: all files pass (`messenger_flow.test.sql` 16 tests still pass, `pillow.test.sql` 10).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261222100000_pillow.sql supabase/tests/database/pillow.test.sql
git commit -m "feat(pillow): COD and add-on orders, events log, daily numbers, on/off setting"
```

---

### Task 4: Reading v2: what Gemini returns, and the prompt from the case book

**Files:**
- Modify: `supabase/functions/messenger/bot.ts` (`menuText`, `systemPrompt`)
- Modify: `supabase/functions/messenger/services.ts` (`Reading`, `SCHEMA`, `task`, `readMessage`)
- Test: `supabase/functions/messenger/bot.test.ts`

**Interfaces:**
- Consumes: `menuPart`, `availableNow` (Task 1).
- Produces:

```ts
export type Reading = {
	intent: "order" | "cancel" | "price" | "fee" | "hours" | "menu" | "status" | "pay_method" | "who_are_you" | "thanks" | "smalltalk" | "other";
	items: Read[];                 // the full current order, menu names copied exactly
	asked: string[];               // dishes a price question is about, menu names
	fulfilment: "delivery" | "pickup" | "unknown";
	address: string;
	pay: "promptpay" | "truemoney" | "cod" | "kpay" | "none";
	handover: "none" | "unclear" | "complaint" | "exchange" | "later_order" | "paid_change" | "discount";
	photo: "none" | "menu" | "dish" | "map" | "slip" | "other";
	reply: string;                 // one line, admins' style; never a number of baht
};
```
  - `menuText(dishes, part)` gives `burmese | english | category | words | NOW/NOT NOW (day menu)/(night menu)/SOLD OUT | set contents` with no price. Set contents come from `combo_members` names. Dishes with `requires_addon` are marked `ADD-ONS: <Extra dishes>`.
  - `readMessage(history, menu, draft, facts: { lastAddress: string | null; images: string[] })`

Prompt content (rewrite of `systemPrompt` + `task`, case-book rows in brackets):
- WHO: "You are Pillow, Shal Phyoke's Messenger assistant. If asked whether you are a bot or a person, set intent who_are_you" [44]. Never say you are a person.
- LANGUAGE: Burmese replies; English replies when the customer writes only in English [rules].
- TONE: unchanged from today.
- MENU: as above. "Prices are not shown to you and you must never write an amount, a fee or a total. For a price question set intent price and list the dishes in asked" [6, amounts].
- ORDER rules:
  - copy the menu names exactly;
  - a dish not on the menu goes in its own words [17];
  - a bare "ဖက်တီးထမင်း" or any name that fits several dishes is not added: reply by asking which, naming the choices [12];
  - a dish with ADD-ONS whose add-ons the customer didn't name: ask which add-ons [13];
  - sets: match by name or contents [14];
  - a photo: work out what it is and match a menu or dish photo to menu names, asking if unsure [15];
  - a map link or pin is the address [24];
  - "same as last time" uses the last address given in facts [26];
  - drop-off requests go in the dish note of the first item [27].
- HANDOVER reasons: complaint [36], exchange [39], an order for later or tomorrow [21], a change after paying [37], a discount or gift [38], unclear [41]. Only `unclear` when you genuinely can't tell. Greetings, thanks and small talk are never handovers [1, 35].
- PAY: KPay → `pay: kpay`, TrueMoney → `truemoney`, cash/COD → `cod` [8, 9, 9a].
- Remove the old "you cannot confirm orders" line. The code now confirms fees and status.

- [ ] **Step 1: Write the failing tests** (in `bot.test.ts`)

```ts
it("never shows Gemini a price", () => {
	const t = menuText([{ name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 69, category: "Noodle", aliases: [], is_active: true, tags: null }], "day");
	expect(t).not.toMatch(/฿|69/);
});
it("marks a night dish NOT NOW in the day", () => {
	const t = menuText([{ name_burmese: "ကြက်ကင်", name_english: "Grilled chicken", price: 99, category: "Night", aliases: [], is_active: true, tags: ["night"] }], "day");
	expect(t).toContain("NOT NOW (night menu)");
});
it("names Pillow and forbids amounts in the prompt", () => {
	const p = systemPrompt("");
	expect(p).toContain("Pillow");
	expect(p).toMatch(/never write an amount/i);
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/bot.test.ts`
Expected: FAIL (`menuText` still prints `฿69`).

- [ ] **Step 3: Implement.** Make `SCHEMA` mirror `Reading` (every field required). In `readMessage`, fetch each image URL (≤ 2 images, ≤ 4 MB each) and add it as an `inlineData` part on the last user turn. If an image can't be fetched, keep the text "[image]". Return `{ reading, tokensIn, tokensOut }` as now.

- [ ] **Step 4: Run all the messenger tests**

Run: `npx vitest run supabase/functions/messenger`
Expected: PASS. Fix the existing `menuText` assertions that expected a price; that change is intended.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/bot.ts supabase/functions/messenger/services.ts supabase/functions/messenger/bot.test.ts
git commit -m "feat(pillow): reading v2 and the prompt from the case book; no prices to Gemini"
```

---

### Task 5: `decide()`: one pure function from reading to action, wired into the handler

**Files:**
- Modify: `supabase/functions/messenger/flow.ts`
- Modify: `supabase/functions/messenger/index.ts` (`onCustomer` becomes: store → gather context → `decide` → carry out)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Consumes: `shopState`, `menuPart`, `feeFor`, `language` (Task 1); `lines.ts` (Task 2); `Reading` (Task 4).
- Produces:

```ts
export type Ctx = {
	enabled: boolean; humanHere: boolean; text: string; kinds: ("text" | "image" | "sticker" | "audio" | "payment")[];
	state: "open" | "closed_day" | "before_open" | "after_close"; part: "day" | "night";
	draft: Draft | null; lastOrder: { id: string; number: string; status: string; ride: string | null; track: string } | null;
	menuLinks: { day: string; night: string };
};
export type Action =
	| { do: "silent"; log: "off" | null }
	| { do: "handover"; reason: string; say: string; note: string }
	| { do: "say"; text: string }
	| { do: "order"; reading: Reading }   // falls through to today's matchItems → patch → advance
	| { do: "slip" }
	| { do: "cancel" };
export function decide(ctx: Ctx, reading: Reading | null): Action;
export function preRead(ctx: Ctx): Action | null; // decisions that need no Gemini call
```

Order of checks. `preRead` takes the first three:
1. `!enabled` gives `silent` with log `off`; `humanHere` gives `silent` with log null.
2. A Thai message gives handover `thai`. Audio gives `say` `SAY[lang].voiceNote` (case 40, Damian); a sticker only gives handover `media`. A `payment` or image while the draft is `pay_wait` gives `slip`.
3. Closed (`closed_day`, `before_open`, `after_close`) with no open draft gives `say` closedDay or hours.
4. `reading == null` gives handover `unclear` (logged as `error`).
5. A KPay reading gives handover `kpay`. Any other `reading.handover` other than none hands over with that reason. Exchange uses `exchangeNote`.
6. The intents `price`, `fee`, `hours`, `menu`, `status` and `who_are_you` each get a `say` written with `lines.ts`:
   - fee: `feeFor(address)`; when that is null and there is no open draft, it is handover `fee_question`.
   - status: from `lastOrder`. When that order is delivered and has a proof photo, `index.ts` also sends the photo [34]; `lastOrder` gains `proof: string | null`.
   - menu: `menuLinks[part]`; an empty link hands over as `unclear`.
7. `cancel` with a draft gives `cancel`. `pay === "cod"` and the place is not on the fee list gives `say` codNo (the draft stays).
8. Everything else gives `order`. On that path `matchItems(read, dishes, part)` gains a `notNow` bucket: active dishes that `availableNow(tags, part)` rejects. These are answered with `notNowText` and are not added [19].

In `index.ts`, every action writes one `bot_events` row:
- `say` → `reply`;
- `handover` → `handover` with its reason;
- `silent`/off → `off`;
- each Gemini call → `gemini` with tokens.

Handover keeps today's behaviour: the draft goes to `handover`, the Pillow bot posts the note, and the customer gets the handover line. The language is `language(text)` (Thai excluded), saved on the draft as `lang`, and every line uses `SAY[lang]`.

In-order fee: in `advance`, the `fee` step first tries `feeFor(d.address)`. When it matches, the fee is saved with no Pillow-bot question. Otherwise it is today's ฿20/฿29 question.

- [ ] **Step 1: Write the failing tests** (in `flow.test.ts`, using a `ctx()` helper with open, day, enabled defaults)

```ts
it("stays silent and logs when Pillow is off", () => expect(preRead(ctx({ enabled: false }))).toEqual({ do: "silent", log: "off" }));
it("carries on the draft once switched back on", () => expect(preRead(ctx({ enabled: true, draft: draftAt("collecting") }))).toBeNull());
it("answers a voice note as Pillow instead of handing over", () => expect(preRead(ctx({ kinds: ["audio"], text: "[audio]" }))).toEqual({ do: "say", text: SAY.my.voiceNote }));
it("hands Thai over before asking Gemini", () => expect(preRead(ctx({ text: "สวัสดีค่ะ" }))?.do).toBe("handover"));
it("says closed on Sunday", () => expect(preRead(ctx({ state: "closed_day" }))).toEqual({ do: "say", text: SAY.my.closedDay }));
it("answers a price from the menu, not from Gemini", () =>
	expect(decide(ctx({ menu: [dish("ရှမ်းခေါက်ဆွဲ", 79)] }), reading({ intent: "price", asked: ["ရှမ်းခေါက်ဆွဲ"] }))).toEqual({ do: "say", text: "ရှမ်းခေါက်ဆွဲ 79 ပါရှင့်" }));
it("answers a nearby fee itself", () => expect(decide(ctx(), reading({ intent: "fee", address: "Rye B" }))).toEqual({ do: "say", text: "Rye B ကို ပို့ခ 10 ပါရှင့်" }));
it("hands KPay over", () => expect(decide(ctx(), reading({ pay: "kpay" }))).toMatchObject({ do: "handover", reason: "kpay" }));
it("posts the exchange note", () => expect(decide(ctx({ name: "Ko Ko" }), reading({ handover: "exchange" }))).toMatchObject({ note: "Ko Ko ဘတ်လာလဲနေပါတယ်" }));
it("keeps a night dish out of a day order", () => expect(matchItems([{ name: "ကြက်ကင်" }], [nightDish("ကြက်ကင်")], "day").notNow).toEqual(["ကြက်ကင်"]));
it("refuses COD outside the list", () => expect(decide(ctx(), reading({ intent: "order", pay: "cod", address: "Bang Na" }))).toEqual({ do: "say", text: SAY.my.codNo }));
```

`Ctx` gains `menu: Dish[]` and `name: string | null` for these. Add them to the type above.

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/flow.test.ts`
Expected: FAIL, `decide is not a function`.

- [ ] **Step 3: Implement `preRead` and `decide`, then rewire `onCustomer`** so that it calls `preRead` before Gemini and `decide` after. Read `pillow` and `sidebar_permissions` from `app_settings` once per message (two keys, one query). `lastOrder` is the newest `bot_orders` row of this psid with an `order_id`, joined to `orders(order_number, pos_order_status, delivered_at, ride_link)` and `order_links.token`.

- [ ] **Step 4: Run all the tests**

Run: `npx vitest run supabase/functions/messenger`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/flow.ts supabase/functions/messenger/flow.test.ts supabase/functions/messenger/index.ts
git commit -m "feat(pillow): decide() routes every case-book row; events logged; off switch"
```

---

### Task 6: Messenger events: stickers, voice, payment messages, quick replies

**Files:**
- Modify: `supabase/functions/messenger/bot.ts` (`BotEvent`, `parseEvents`)
- Test: `supabase/functions/messenger/bot.test.ts`

**Interfaces:**
- Produces: `BotEvent` gains `kinds: ("text" | "image" | "sticker" | "audio" | "payment")[]` and `payload?: string`, the quick-reply payload. Images exclude stickers.

- [ ] **Step 1: Find Messenger's payment message shape.** Count it in the export without printing anyone's details:
  `python3 -I -c "import json,re,collections;c=json.load(open('exports/messenger-2026-12-19-21d.json'))['chats'];print(collections.Counter(re.sub(r'\d','9',m['text'])[:30] for x in c for m in x['messages'] if m['role']=='customer' and re.search(r'(sent|payment|฿)',m['text'])).most_common(8))"`
  Expected: the most common shapes with digits replaced by 9. Write the pattern you find in `bot.ts` as `PAYMENT_MESSAGE`. If none shows up, ledger a ruling and treat only images as slips.

- [ ] **Step 2: Write the failing tests**

```ts
it("does not treat a sticker as a slip", () => {
	const [e] = parseEvents(msg({ attachments: [{ type: "image", payload: { url: "https://x/s.png", sticker_id: 369239263222822 } }] }));
	expect(e.kinds).toEqual(["sticker"]);
	expect(e.images).toBeUndefined();
});
it("reads a voice note as audio", () => expect(parseEvents(msg({ attachments: [{ type: "audio", payload: { url: "u" } }] }))[0].kinds).toEqual(["audio"]));
it("keeps the quick-reply payload", () => expect(parseEvents(msg({ text: "👍 အဆင်ပြေတယ်", quick_reply: { payload: "fb:abc:up" } }))[0].payload).toBe("fb:abc:up"));
```

- [ ] **Step 3: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/bot.test.ts`
Expected: FAIL, `kinds` is undefined.

- [ ] **Step 4: Implement** in `parseEvents`.

- [ ] **Step 5: Run the tests and see them pass**, then commit.

```bash
git add supabase/functions/messenger/bot.ts supabase/functions/messenger/bot.test.ts
git commit -m "feat(pillow): stickers, voice notes, payment messages and quick replies in events"
```

---

### Task 7: Payments: PromptPay or TrueMoney QR, and COD

**Files:**
- Modify: `supabase/functions/messenger/services.ts` (`qrImage(kind: "promptpay" | "truemoney")`)
- Modify: `supabase/functions/messenger/flow.ts` (`nextStep` knows COD), `index.ts` (`advance`, `onTelegram` place button)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Consumes: `bot_orders.pay`, `bot_place_order` v2 (Task 3); `Reading.pay` (Task 4).
- Produces:
  - `qrImage(kind)` downloads `pillow/<kind>.jpg` from storage. When it's missing, it falls back to Mint's photo, so local tests still work.
  - Callback `c:<draft>`: the "✅ Place (COD)" button.
  - `parseCallback` returns `{ kind: "cod", draft }`.

Behaviour:
- When the reading's `pay` is `truemoney` or `cod`, the draft's `pay` is saved. A COD place must pass `feeFor(address)`.
- At `summary`, a QR order is: receipt → QR of `d.pay` → `SAY.pay`, as today.
- A COD order is: receipt → `ဟုတ်ကဲ့ COD နဲ့ တင်ပေးပါမယ်ရှင့်` (draft line), and the draft goes to `slip_wait`. the Pillow bot posts `[COD] {name}\n{receipt}` with a Place button, and the admin's tap calls `bot_place_order`. The customer then gets `SAY.placed` as now.

- [ ] **Step 1: Write the failing tests**

```ts
it("parses the COD place button", () => expect(parseCallback("c:abc-1")).toEqual({ kind: "cod", draft: "abc-1" }));
it("skips the slip for COD at the summary", () => expect(summaryPlan(draft({ pay: "cod" }))).toEqual(["receipt", "cod_note", "admin_place"]));
it("sends the TrueMoney QR when asked", () => expect(summaryPlan(draft({ pay: "truemoney" }))).toEqual(["receipt", "qr:truemoney", "pay_line"]));
```

`summaryPlan(d: Draft): string[]` is a new pure helper in `flow.ts` that `advance` follows. `Draft` gains `pay`.

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run supabase/functions/messenger/flow.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**, including the `c:` branch in `onTelegram`, which acts only while the draft is in `slip_wait` with `pay = 'cod'`.

- [ ] **Step 4: Run all the messenger tests and see them pass**, then commit.

```bash
git add supabase/functions/messenger/
git commit -m "feat(pillow): PromptPay/TrueMoney QR and COD with an admin Place button"
```

---

### Task 8: Add-on orders after Paid

**Files:**
- Modify: `supabase/functions/messenger/flow.ts` (`addonTarget`), `index.ts` (draft creation, after place)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Consumes: `Ctx.lastOrder` (Task 5); `bot_orders.addon_to`, `addon_to_number` from `bot_place_order` (Task 3); `addonNote` (Task 2).
- Produces: `addonTarget(last: Ctx["lastOrder"]): string | null`. It returns the order id when the status is `pending`, `preparing` or `ready`, and otherwise null.

Behaviour:
- A new draft whose `addonTarget` is set gets these on insert: `addon_to`, `fee: 0`, and `fulfilment`/`address` copied from the last bot order. So the flow skips the address and fee questions.
- After Paid (or a COD Place), when `addon_to_number` comes back, the Pillow bot posts `addonNote(number)`.
- A COD/QR mismatch with the first order is left to the admin. The note already shows both.

- [ ] **Step 1: Write the failing tests**

```ts
it("adds on while the first order is in the kitchen", () => {
	for (const s of ["pending", "preparing", "ready"]) expect(addonTarget(last({ status: s }))).toBe("o1");
});
it("starts a new order once the first has left", () => {
	for (const s of ["out_for_delivery", "completed", "cancelled"]) expect(addonTarget(last({ status: s }))).toBeNull();
	expect(addonTarget(null)).toBeNull();
});
```

- [ ] **Step 2: Run them and watch them fail.** Then **Step 3: implement**, and **Step 4: run all the messenger tests**.

Run: `npx vitest run supabase/functions/messenger`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/
git commit -m "feat(pillow): add-on orders skip the second fee and ask Admins to combine"
```

---

### Task 9: Feedback after a hands-free delivery

**Files:**
- Modify: `supabase/functions/messenger/services.ts` (`sendQuickReplies`), `index.ts` (`onEvent`, quick-reply payload in `onCustomer`, the `placed` event)
- Modify: `supabase/functions/messenger/flow.ts` (`isHandsFree`)
- Test: `supabase/functions/messenger/flow.test.ts`

**Interfaces:**
- Produces:
  - `sendQuickReplies(psid: string, text: string, replies: { title: string; payload: string }[]): Promise<string | null>`
  - `isHandsFree(draftCreatedAt: string, placedAt: string, humanTimes: string[]): boolean`. It is false when any human message falls in between.
  - Quick-reply payloads `fb:<draft>:up` and `fb:<draft>:down`.

Behaviour:
- When a draft is placed, write a `placed` event with `hands_free`.
- When delivered: send `SAY.delivered`, the proof photo and `SAY.thanks` as now. If the order was hands-free, also send `feedbackAsk` with the two buttons.
- When a feedback payload arrives (handled before `preRead`; it works even when Pillow is off):
  - save `bot_orders.feedback` once (ignore repeats);
  - write a `feedback` event;
  - 👍 gets `feedbackThanks`;
  - 👎 gets the handover line, plus a Pillow-bot post `👎 {name} order #{n} အဆင်မပြေဘူးလို့ ပြောပါတယ်`.

- [ ] **Step 1: Write the failing tests**

```ts
it("is hands-free when no person typed during the order", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T09:00:00Z"])).toBe(true));
it("is not hands-free when an admin typed", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T10:05:00Z"])).toBe(false));
it("parses feedback payloads", () => expect(parseFeedback("fb:abc:down")).toEqual({ draft: "abc", vote: "down" }));
```

- [ ] **Step 2: Run them and watch them fail.** Then **Step 3: implement** (`parseFeedback` lives in `flow.ts`), and **Step 4: run all the messenger tests**. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/messenger/
git commit -m "feat(pillow): feedback after hands-free orders; Pillow says it's an AI there"
```

---

### Task 10: Search words (menu aliases)

**Files:**
- Create: `supabase/migrations/20261222100100_pillow_search_words.sql`
- Modify: `supabase/tests/database/pillow.test.sql` (+2 assertions; bump `plan`)

**Interfaces:**
- Consumes: the search-words list in `docs/overhaul/2026-12-21-messenger-search-words.md` **as Damian approves it at plan review**. Bare ဖက်တီးထမင်း gets no alias, because Pillow always asks which one (decision 1).

- [ ] **Step 1: Add the failing assertions**: the dish `ရှမ်းခေါက်ဆွဲ` has `ရှမ်း` in `aliases`, and no dish has the bare alias `ဖက်တီးထမင်း`.
- [ ] **Step 2: Run** `supabase db reset && supabase test db`. Expected: FAIL on the first new assertion.
- [ ] **Step 3: Write the migration.** Use one `update public.menu_items set aliases = '<json>'::jsonb where name_burmese = '<name>'` per approved dish. Match on the trimmed Burmese name and leave archived dishes alone.
- [ ] **Step 4: Run** `supabase db reset && supabase test db`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261222100100_pillow_search_words.sql supabase/tests/database/pillow.test.sql
git commit -m "feat(pillow): the words customers really type, as menu aliases"
```

---

### Task 11: Case checks against Gemini (synthetic)

**Files:**
- Create: `supabase/functions/messenger/cases.json`, `scripts/pillow-eval.mjs`

**Interfaces:**
- Consumes: `readMessage` (Task 4), `preRead`/`decide` (Task 5).
- Produces:
  - `cases.json`: `[{ row: "6", history: [{role, text}], expect: { do: "say", contains: "79" } | { do: "handover", reason: "kpay" } | { do: "order", items: ["မုန့်ဟင်းခါး"] } }]`. At least two messages per case-book row (1–45), written by hand, with no real names, phones or addresses.
  - `node scripts/pillow-eval.mjs` uses the local `.env` and a local menu fixture. It prints `row  pass/fail  what came back`, then a total, and exits 1 if any row fails.

- [ ] **Step 1: Write `cases.json`**, covering every row. The edge rows are: bare ဖက်တီးထမင်း asks; English gets English; "same address as last time"; a night dish at 14:00.
- [ ] **Step 2: Write `pillow-eval.mjs`**, run through Deno with `deno run -A scripts/pillow-eval.mjs` because it imports the `.ts` modules. Pace it at 1 call per 4 s for the free key.
- [ ] **Step 3: Run it**

Run: `deno run -A scripts/pillow-eval.mjs`
Expected: at least 90% of rows pass. For each row that fails, fix the prompt in `bot.ts`/`services.ts` (not the case), rerun, and ledger anything left as a ruling.
- [ ] **Step 4: Commit**

```bash
git add supabase/functions/messenger/cases.json scripts/pillow-eval.mjs supabase/functions/messenger/bot.ts supabase/functions/messenger/services.ts
git commit -m "test(pillow): synthetic case checks for every case-book row"
```

---

### Task 12: Admin panel: Pillow page (mockup first)

**Files:**
- Create: `docs/overhaul/mockups/2026-12-22-pillow.html` (the mockup)
- Create: `src/api/pillow.js`, `src/queries/pillow.js`, `src/pages/settings/PillowPage.jsx`, `src/pages/settings/__tests__/PillowPage.test.jsx`
- Modify: `src/pages/Settings.jsx` (Pillow row), the router file that lists `/settings/*` pages

**Interfaces:**
- Consumes: `app_settings` key `pillow`; `pillow_day(p_day)` (Task 3).
- Produces:
  - `getPillow(): Promise<{ enabled: boolean; menuLinks: { day: string; night: string } }>` and `savePillow(v)` in `src/api/pillow.js`, using the existing `getSetting`/`saveSetting` pattern in `src/api/settings.js`.
  - `getPillowDay(day: string /* YYYY-MM-DD */)`, which calls the RPC.
  - `usePillow`, `useSavePillow`, `usePillowDay(day)`.

- [ ] **Step 1: Mockup.** Run the impeccable skill in Operate mode, using the existing Settings pages (`src/components/settings/parts.jsx`) as the house style. The page has:
  - the on/off switch, with a one-line note on what "off" means;
  - day and night menu links;
  - today's numbers with a day picker: chats, replies, orders placed, hands-free, handovers by reason, 👍/👎, tokens and estimated cost at $1.50/M in and $7.50/M out (constants in the page, with a comment).

  Show it to Damian. **Stop until he approves.** The build matches the approved mockup exactly.
- [ ] **Step 2: Write the failing component test.** It should check that:
  - turning the switch off calls `savePillow` with `enabled: false`;
  - the numbers render from a mocked `pillow_day` result (`hands_free 3 of placed 4`);
  - handover reasons are listed with their counts.
- [ ] **Step 3: Run** `npx vitest run src/pages/settings/__tests__/PillowPage.test.jsx`. Expected: FAIL.
- [ ] **Step 4: Build the page** to match the mockup; the Settings row reads "Pillow · On/Off".
- [ ] **Step 5: Run** `npx vitest run && npm run lint`. Expected: PASS.
- [ ] **Step 6: Commit**

```bash
git add docs/overhaul/mockups/2026-12-22-pillow.html src/api/pillow.js src/queries/pillow.js src/pages/settings/PillowPage.jsx src/pages/settings/__tests__/PillowPage.test.jsx src/pages/Settings.jsx
git commit -m "feat(pillow): admin page with on/off switch and daily numbers"
```

---

## Closing checks

- `npx vitest run` → all pass. `supabase db reset && supabase test db` → all pass.
- `deno run -A scripts/pillow-eval.mjs` → at least 90% of rows pass. List the rows that fail.
- Local end-to-end run by Damian (he checks by hand; no browser checks by me):
  - a Burmese order to Paid;
  - an English order;
  - a COD order for Rye B;
  - an add-on after Paid;
  - a KPay handover;
  - a Thai handover;
  - a voice message;
  - switching off and on.
- Log the run to LOG.md, CONVERSATION.md and PROJECT-CONTEXT.md.
- Production (migration, function deploy, QR files in storage, Meta webhook, removing the `[TEST]` tags) is a separate step after Damian's go, at shop-closed hours.
