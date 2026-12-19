# Settings page and Telegram batch — design (approved mockup: assets/settings-v1.html, 2026-12-19)

## Why
Damian wants to run the shop's setup in one place, without Supabase or Claude: bot wording, alerts, scheduled messages and the Dispatch message, plus the small Telegram improvements he picked on 17 Dec.

## Scope
**Settings (admins only), as the mockup shows, built exactly:**
- `/settings`: Shop (opening days, inline, saved on tap), Access (Device accounts → `/settings/devices`; Pages each role sees → `/settings/access`), Deliveries (Dispatch message → `/settings/dispatch`), Telegram (Bot alerts → `/settings/alerts`; Scheduled messages → `/settings/scheduled`). The auto-print switch goes (nothing reads it).
- Dispatch message page: pickup directions, drop off with phone, drop off without phone, call on arrival, the two headings; each opens an edit sheet with blank chips, a live preview and Reset. The whole copied message shows at the bottom.
- Bot alerts page: timings (late, second nudge, printer down), one switch per alert group, a row tap opens the wording sheet (one text per message, a picker when a row has several, blank chips, Telegram-style preview, Reset, Send test to Admins; an unknown blank blocks Save).
- Scheduled page: waiting (soonest first), sent (last 30 days, greyed); New sheet (bot by face, group, Bangkok date and time, text, Send test, Schedule); a waiting one opens the same sheet with Cancel message; a sent one opens it prefilled as new.

**Telegram:**
- Mint: cash count gap at each close (drawer outside the coin margin or bag off its target), using the Cash page's own rules.
- Mint day report: Bolt (orders, fees charged, rides paid, net) and in-house (orders, trips, fees charged, trip pay, net). No Wobble ride warning.
- Wobble: second late nudge (default 60 min); printer down/back and late/nudge go to both groups.
- Mint: change bag small notes (100/50/20) below the warning level at a count (off by default).
- Mint: weekly summary, Sundays 22:30 Bangkok, this week against last.
- Failed sends recorded in `telegram_failures`; the day report shows how many were missed (line hidden at 0).

## Approaches
- **Chosen: templates in one shared module.** `supabase/functions/telegram/templates.ts` holds every message: key, bot, groups, label, blanks, default text, sample values, and `render()`. The function renders with real data; the app imports the same file for previews and checks. Edited texts and switches live in `app_settings` (`telegram`), Dispatch texts in `app_settings` (`dispatch_message`). One source for defaults, previews and sends.
- Templates in a database table: more rows and policies for no gain; the defaults would still need code.
- Hard-coded messages with only switches: rejected by Damian (he wants the wording editable).

## Rules
- **Blanks:** `{name}`. Telegram: a line whose blank is empty is dropped. Dispatch: an empty blank drops itself and the word before it (`ตึก {building}`).
- Unknown blank → error under the box, Save off. Text is escaped before sending (no HTML from templates).
- Bangkok time everywhere in the app; the database stores timestamptz.
- Only admins read or change Telegram settings and scheduled messages (RLS); staff read the Dispatch texts (shop select already allows it).
- Send test always goes to the Admins group.
- Cash bag settings stay on the Cash page.

## Left to the builder
Sample values, exact Burmese wording of the new messages in each bot's voice (Damian can edit them in Settings), and the layout details the mockup doesn't show (loading and empty states).
