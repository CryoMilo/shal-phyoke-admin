# Settings + Telegram batch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The approved Settings page (assets/settings-v1.html) with editable bot wording, alert switches and timings, scheduled messages and the Dispatch message, plus Damian's seven Telegram items.

**Architecture:** One shared template module (`supabase/functions/telegram/templates.ts`) defines every bot message and renders it; the function sends with it, the app previews with it. The database decides events and numbers (triggers, cron, report functions) and reads timings from `app_settings.telegram`; the function reads texts and switches from the same row. Settings is a short page with nested routes and sheets.

**Tech Stack:** Postgres (pgTAP, pg_cron, pg_net), Deno edge function, React + TanStack Router + Query, vitest.

**Spec:** docs/overhaul/2026-12-19-settings-telegram-design.md (mockup docs/overhaul/assets/settings-v1.html, approved 2026-12-19).

## Global Constraints
- Build matches the approved mockup; nothing extra slipped in.
- Admins only for Telegram settings and scheduled messages; never trust `user_metadata`.
- Times shown and entered in Bangkok; stored as timestamptz.
- Telegram text is escaped; templates hold no HTML.
- Production only with Damian's go, in the window (after 22:00 Mon–Sat or Sunday).
- Never write "rider" in app UI copy (bot wording is Damian's own and may say it).

## Review Focus
1. A template saved with an unknown blank must never reach Telegram: app blocks Save; the function falls back to the default if a stored text still has one.
2. An empty optional value (no driver name, no building, zero missed alerts) drops the line (Telegram) or the blank and the word before it (Dispatch), never leaving "ပို့သူ -  ပါနော်".
3. Scheduled time typed in Bangkok saves as the right UTC instant (09:00 Bangkok = 02:00Z).
4. Cash gap uses the Cash page's rules: drawer within the coin margin is fine (strictly under), bag compared with its target.
5. Turning an alert off stops every message in its group, in both chats.

---

### Task 1: Shared templates and renderer
**Files:** Create `supabase/functions/telegram/templates.ts`, `supabase/functions/telegram/templates.test.ts`.
**Produces:**
- `type Tpl = { key; group; bot; chats: ("admin"|"staff")[]; label; blanks: string[]; text; sample: Record<string,string> }`
- `TEMPLATES: Tpl[]`, `GROUPS: { key; label; bot; chats; keys: string[] }[]` (the nine switch rows of the mockup)
- `render(text: string, values: Record<string,string>): string` — fills `{blank}`; a line whose blank is empty is dropped; collapses 3+ newlines to 2.
- `unknownBlanks(text, blanks): string[]`
- `textFor(key, settings): string` — the saved text, or the default when unsaved or it has unknown blanks.
- `isOn(key, settings): boolean` — false when its group is in `settings.off`.
- Tests: render fills and drops lines; unknownBlanks finds `{tip}`; textFor falls back on a bad saved text; isOn reads groups; every default renders with its sample without leftover `{`.
- Defaults: today's texts as blanks (Damian's exact lines); new: late_nudge, cash_gap, bag_low, weekly, day_report additions (Bolt/in-house/missed lines), in each bot's voice.

### Task 2: Function uses templates
**Files:** Modify `messages.ts` (build values per kind, map kind→template keys, use `textFor`/`isOn`/`render`, Wobble's printer and late to both chats), `index.ts` (read `app_settings.telegram`, record failures, kind `test`), `messages.test.ts`.
**Produces:** `buildMessages(event, order, photo, settings = {})`; kinds added: `late_nudge`, `cash_gap`, `bag_low`, `weekly`, `test` (`extra: {key, text}` → sample values, admin chat only).
- Tests: existing Damian lines still pass with empty settings; an off group sends nothing; a saved text is used; Wobble's late goes to admin and staff; `test` renders the given text with samples to admin only.

### Task 3: Database
**Files:** Create `supabase/migrations/20261219100000_settings_telegram.sql`, `supabase/tests/database/settings_telegram.test.sql`.
- `telegram_failures (id, kind, bot, chat, error, created_at)`, RLS, admin select only; service role inserts.
- `telegram_setting(p_key text, p_default numeric) returns numeric` from `app_settings.telegram`.
- `telegram_watch()`: late after `lateMinutes` (40), nudge `late_nudge` once after `nudgeMinutes` (60), printer after `printerMinutes` (2).
- `telegram_day_report`: adds bolt_count, bolt_fees, bolt_rides, home_count, home_trips, home_fees, home_paid, missed (failures that Bangkok day).
- `telegram_week_report(p_end date)` and cron `telegram-week-end` `30 15 * * 0`.
- Trigger on `cash_records` insert kind close: `cash_gap` when drawer outside margin or bag ≠ target; any count with bag notes: `bag_low` when 100+50+20 notes total < smallNotesLevel.
- `telegram_scheduled`: admin policies (select all; insert/update/delete only while `sent_at is null`); `telegram_send_test(p_key text, p_text text)` and `telegram_send_test_scheduled(p_bot text, p_text text)` admin only.
- `dispatch_message` and `telegram` rows in app_settings (defaults empty `{}`).
- Tests: nudge once after 60; settings change the late minutes; gap fires on a short drawer and not within margin; bag_low fires under the level; day report Bolt/in-house numbers; week report totals; admin can insert scheduled, staff can't; sent rows can't be edited; test functions admin only.

### Task 4: Dispatch texts
**Files:** Modify `src/utils/riderMessage.js` (templates with defaults, `fillDispatch(text, values)` dropping the empty blank and the word before it), `DispatchSheet.jsx` (read `dispatch_message` setting), tests.

### Task 5: Settings pages
**Files:** Rewrite `src/pages/Settings.jsx`; create `src/pages/settings/{AccessPage,DevicesPage,DispatchPage,AlertsPage,ScheduledPage}.jsx`, `src/components/settings/{TemplateSheet,ScheduleSheet,SettingsGroup}.jsx`; `src/api/settings.js` + `src/queries/settings.js` (telegram settings, dispatch settings, scheduled CRUD, send test); routes in `src/router.jsx`; tests for template sheet validation, Bangkok time conversion and the alerts switches.

### Task 6: Docs, full test run, PR into develop.
