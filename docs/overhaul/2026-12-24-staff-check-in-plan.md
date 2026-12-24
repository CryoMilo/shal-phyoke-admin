# Staff check-in Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (Damian's standing choice: native, no subagents). Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Staff check in and out on their own phone at the shop, and admins see the day and approve what the checks refuse.

**Architecture:** Postgres functions decide everything: they compare the caller's internet address with the shop laptop's, then the distance to the shop, then the phone's id and the QR. The app only asks for location when told to and shows one neutral message on failure. print-bridge reports the shop's address once a minute.

**Tech Stack:** Supabase Postgres (RLS, security definer functions, pgTAP), React 19 + TanStack Query/Router, vitest. New packages: `uqr` (draws the QR, no dependencies) and `jsqr` (reads it where the browser can't, loaded only then).

**Spec:** `docs/overhaul/2026-12-24-staff-check-in-design.md`. **Approved mockup (build exactly):** `docs/overhaul/mockups/2026-12-24-staff-check-in.html`.

## Global Constraints

- Staff never see the words Wi-Fi or location, or a reason. Reasons are readable by admins only, also through the API.
- Wi-Fi is always checked first. Location is asked for only when Wi-Fi fails. Within 150 m passes and is marked "Location only".
- Both fail, or not their own phone: "Contact an admin" / "We couldn’t check you in. An admin can approve it." and a request.
- One phone per staff account, for check-in only. POS login is unchanged.
- Approve saves the time they asked, not the time of approval.
- Server time only, day in Asia/Bangkok. Store the distance in metres, never coordinates of staff.
- The laptop counts as silent after 10 minutes without a report.
- Records only: nothing touches payslips, absences or rewards. No alerts.
- Never read `x-forwarded-for`: a phone can fake it (tested locally 2026-12-24). Use `cf-connecting-ip` only; missing means the Wi-Fi check fails.
- Roles from `app_metadata` through `is_admin()` / `my_employee_id()`, never `user_metadata`.
- Local stack only: load migrations with `psql`, never `db reset`. No production change in this plan.
- `print_jobs` and `printerService.js` are not touched. Never run the real print-bridge locally.
- Never say "rider". Cancel and Decline are soft red. Commits end with the Co-Authored-By line; the hook is never skipped.

## Review Focus

1. A phone sends its own `x-forwarded-for`: must not pass as the shop. (Task 1)
2. Two quick taps, or a retry after a dropped connection: one check-in, same time. (Task 1)
3. A colleague logs in as someone on a phone already used by themselves, on shop Wi-Fi with the right QR: a request, not a check-in, and the phone does not change hands. (Task 1)
4. Someone reads their own row or the settings through the API to learn the reason or the QR code: nothing. (Task 1, 2)
5. Camera refused, or location refused: a clear way forward, never a stuck spinner. (Task 4, 5)

## Before Task 1 (gate, Damian)

**Ruling 2026-12-24:** built before the screenshots came, on his "Build it"; the rule sits in `on_shop_wifi()` / `same_network()`, so a change is small. The test is now a gate before release.

"What is my IP" screenshots from the shop laptop and 2–3 staff phones on the shop Wi-Fi. All the same: go. Different, or some with `:` (IPv6) and some without: stop and change the Wi-Fi rule in the design first.

---

### Task 1: The check, in the database

**Files:**
- Create: `supabase/migrations/20261225103000_staff_check_in.sql`
- Test: `supabase/tests/database/staff_check_in.test.sql`

**Interfaces:**
- Produces tables (RLS on, all rights revoked from anon and authenticated, then only what is listed):
  - `check_in_settings`: one row (`id boolean primary key default true check (id)`), `lat`, `lng`, `radius_m int default 150`, `code text` (32 random hex), `shop_ip inet`, `shop_seen_at timestamptz`. Admin select only.
  - `staff_phones`: `employee_id uuid primary key`, `phone_id uuid unique not null`, `since timestamptz default now()`. Admin select and delete.
  - `staff_check_ins`: `id uuid`, `employee_id uuid`, `work_date date`, `kind text ('in','out')`, `at timestamptz`, `status text ('ok','waiting','declined')`, `via text ('wifi','location','admin')` null while waiting, `wifi_ok boolean`, `distance_m int`, `phone_owner uuid` (whose phone, when not theirs), `other_phone boolean default false`, `note text`, `decided_by uuid`, `decided_at timestamptz`. Unique index on `(employee_id, work_date, kind) where status <> 'declined'`. Admin select.
- Produces functions:
  - `shop_ping() returns void`: service_role only. Saves the caller's address and time.
  - `staff_check_in(p_kind text, p_phone uuid, p_code text default null, p_lat float8 default null, p_lng float8 default null, p_accuracy float8 default null, p_no_location boolean default false) returns text`: authenticated. Returns `scan`, `locate`, `ask`, `wrong_code` or `done`.
  - `my_check_in_today() returns jsonb`: `{"in": {"at", "status"}, "out": {"at", "status"}}`, each null when absent. Nothing else.
  - Internal, not granted: `request_ip() returns inet`, `same_network(inet, inet) returns boolean` (equal for IPv4, same /64 for IPv6).

**Order of decisions in `staff_check_in`:**
1. No linked employee, or inactive: raise 42501. `out` without an `ok` check-in today: raise `Check in first`.
2. An active row for this kind today: return `done` (ok) or `ask` (waiting). Nothing changes.
3. Phone: wrong if this employee has another phone, or this phone is another employee's.
4. Wi-Fi: `shop_seen_at` within 10 minutes and `same_network`.
5. Wrong phone: add a waiting row, return `ask`.
6. Wi-Fi failed: without coordinates return `locate`, or with `p_no_location` treat as failed. Passes when distance ≤ `radius_m + least(coalesce(p_accuracy, 0), 100)`. No saved shop spot means failed. Failed: waiting row, return `ask`.
7. No `p_code`: return `scan`. Wrong code: return `wrong_code`.
8. Save the phone if they have none, save the `ok` row, return `done`. Inserts use `on conflict do nothing`.

- [x] **Step 1: Write the failing tests.** Set the address with `set_config('request.headers', '{"cf-connecting-ip": "203.0.113.5"}', true)`. Assert:
  - shop Wi-Fi: `scan` without a code, `done` with it, one `ok` row with `via = 'wifi'`, and their phone saved
  - the same call again: `done`, still one row, same `at`
  - wrong code: `wrong_code` and no row
  - `{"x-forwarded-for": "203.0.113.5"}` alone: `locate`, not `scan`
  - laptop silent for 11 minutes: `locate`
  - Wi-Fi fails, 100 m away with the code: `done`, `via = 'location'`; 4 km away: `ask`, one waiting row with `wifi_ok = false` and the distance; `p_no_location`: `ask`
  - a colleague's phone on shop Wi-Fi with the right code: `ask`, `phone_owner` is the colleague, `staff_phones` unchanged
  - a second phone of one's own: `ask`, `other_phone = true`
  - `out` before `in`: raises `Check in first`
  - IPv6 in the same /64 passes, in another /64 fails
  - as staff: select on all three tables is refused, `shop_ping()` is refused, and `my_check_in_today()` has only `at` and `status`
  - a device account: refused
- [x] **Step 2: Run it.** `supabase test db supabase/tests/database/staff_check_in.test.sql` Expected: FAIL, `staff_check_in` does not exist.
- [x] **Step 3: Write the migration** and load it: `docker exec -i supabase_db_shal-phyoke-admin psql -U postgres -1 -v ON_ERROR_STOP=1 -q < supabase/migrations/20261225103000_staff_check_in.sql`. Distance: haversine in SQL, no extension.
- [x] **Step 4: Run it again.** Expected: PASS.
- [x] **Step 5: Commit** `feat: staff check-in checks in the database`

### Task 2: What admins can do, in the database

**Files:**
- Modify: `supabase/migrations/20261225103000_staff_check_in.sql` (not released yet, so one migration)
- Test: `supabase/tests/database/staff_check_in.test.sql`

**Interfaces (all authenticated, all raise 42501 unless `is_admin()`):**
- `decide_check_in(p_id uuid, p_ok boolean) returns void`: waiting only. Yes: `ok`, `via = 'admin'`, `at` unchanged. No: `declined`. Sets `decided_by`, `decided_at`.
- `add_check_in(p_employee uuid, p_kind text, p_date date, p_time time, p_note text) returns void`: adds the row, or replaces the time on that day's active row. `via = 'admin'`. Raises `That time hasn't come yet` or `Check-out must be after check-in`.
- `set_shop_spot(p_lat float8, p_lng float8) returns void`; `new_check_in_code() returns void`.
- `check_in_setup() returns jsonb`: `{seen_at, working, spot_set, radius_m, code, here_ok}`. `here_ok`: the admin's own phone is on the shop's internet now, so Damian can test in the shop.
- `check_ins_missing_out() returns table (employee_id uuid, work_date date)`: `ok` in, no active out, from the last 7 days, not today.

- [x] **Step 1: Write the failing tests:** approve keeps the asked time; decline lets them ask again; a decided row can't be decided twice; add, then add again changes the time; the two error messages; missing out appears, then goes after `add_check_in`; a new code makes the old one `wrong_code`; deleting a phone lets the next check-in save a new one; staff are refused on every function.
- [x] **Step 2: Run it.** Expected: FAIL, `decide_check_in` does not exist.
- [x] **Step 3: Add the functions.** Locally, drop what Task 1 created, then load the file again.
- [x] **Step 4: Run it, and `employees.test.sql` and `lockdown.test.sql` in the same command.** Expected: PASS.
- [x] **Step 5: Commit** `feat: admins approve and correct check-ins`

### Task 3: The app's calls and day list

**Files:**
- Create: `src/api/checkIns.js`, `src/queries/checkIns.js`, `src/components/checkIns/checkInLogic.js`
- Test: `src/components/checkIns/__tests__/checkInLogic.test.js`

**Interfaces:**
- `phoneId() -> string`: a uuid kept in `localStorage["shop-phone-id"]`. Signing out never clears it. Storage blocked: a new one each time (which becomes a request).
- `readPlace() -> Promise<{lat, lng, accuracy} | null>`: `getCurrentPosition`, high accuracy, 10 s limit. Refused, missing or too slow: null.
- `runCheckIn({ kind, code, call, place }) -> Promise<'scan' | 'ask' | 'wrong_code' | 'done'>`: calls once; on `locate` reads the place and calls once more with it, or with `p_no_location: true`.
- `groupDay({ date, today, employees, rows, off, missing }) -> { waiting, in, out, notIn, off }`. Waiting: requests, then missing check-outs (today's view only). Active employees only. Off: approved absences. Someone waiting also stays in "Not in yet", as in the mockup.
- Hooks: `useMyCheckIn()` (every 30 s while something is waiting), `useCheckInDay(date)` (every 60 s), `useCheckInWaiting()` (the tab's count), `useCheckInSetup()`, `useStaffPhones()`, and writes through one helper like `useWrite` in `src/queries/employees.js`.

- [x] **Step 1: Write the failing tests:** `phoneId` is stable and survives a throwing `localStorage`; `runCheckIn` with `scan` makes one call and never reads the place; `locate` with a place, and with null; a second `locate` ends as `ask`; `groupDay` for each group, checked out people under `out`, an inactive employee left out, an absent person not in "Not in yet".
- [x] **Step 2: Run** `npx vitest run src/components/checkIns`. Expected: FAIL, module not found.
- [x] **Step 3: Write the three files.**
- [x] **Step 4: Run it.** Expected: PASS.
- [x] **Step 5: Commit** `feat: check-in calls and day grouping`

### Task 4: The scanner

**Files:**
- Create: `src/components/checkIns/QrScanner.jsx`
- Modify: `package.json`, `package-lock.json` (`jsqr@1.4.0`, `uqr@0.1.3`, exact versions)
- Test: `src/components/checkIns/__tests__/QrScanner.test.jsx`

**Interfaces:**
- `<QrScanner onRead={(text) => void} />`: back camera (`facingMode: "environment"`), a look every 250 ms, calls `onRead` once per different text. `BarcodeDetector` when it supports `qr_code`, else `import("jsqr")` on a canvas frame. Stops the camera on unmount.
- Camera refused or missing: "The camera is off. Allow it for this site, then try again." with **Try again**.

- [x] **Step 1: Write the failing tests** with a fake `getUserMedia` and `BarcodeDetector`: reads once; stops every track on unmount; a refusal shows the message, and Try again asks again.
- [x] **Step 2: Run it.** Expected: FAIL, module not found.
- [x] **Step 3: Install the two packages and write the component.** Look: the camera box in the mockup.
- [x] **Step 4: Run it.** Expected: PASS.
- [x] **Step 5: Commit** `feat: QR scanner for check-in`

### Task 5: Staff: the Today card

**Files:**
- Create: `src/components/checkIns/TodayCard.jsx`
- Modify: `src/pages/MyProfile.jsx` (the card goes right after the person's card)
- Test: `src/components/checkIns/__tests__/TodayCard.test.jsx`

**Interfaces:** consumes Task 3 hooks and `runCheckIn`, Task 4 `QrScanner`, `ui/Sheet`, `ui/Button`.

**Copy, exact:** "Not checked in" / "Check in"; "In since 08:56" / "Check out"; "Waiting for an admin" / "Asked to check in at 08:51" (or "Asked to check out at 18:04"); "Out at 18:04"; sheet "Scan the shop QR"; sheet "Contact an admin" with "We couldn’t check you in. An admin can approve it." ("check you out" for out) and **OK**; toasts "Checked in at 08:56" and "Checked out at 18:04"; wrong QR: "That’s not the shop’s QR."

- [x] **Step 1: Write the failing tests:** each state's text and button; `scan` opens the scanner, a read sends the code and `done` closes it; `ask` opens no camera and shows the message; `wrong_code` keeps the camera open; the button is busy while checking; a network error uses the usual error toast and leaves the button ready; no text on the card or sheets matches `/wi-?fi|location/i`.
- [x] **Step 2: Run it.** Expected: FAIL, module not found.
- [x] **Step 3: Write the card and place it.**
- [x] **Step 4: Run it.** Expected: PASS.
- [x] **Step 5: Commit** `feat: staff check in from My Profile`

### Task 6: Admins: the Check-ins tab

**Files:**
- Create: `src/components/checkIns/CheckInsTab.jsx`, `src/components/checkIns/CheckInSheets.jsx` (Approve, Add a time)
- Modify: `src/pages/Employees.jsx` (tab `check-ins` between Time off and Trips, with the waiting count)
- Test: `src/components/checkIns/__tests__/CheckInsTab.test.jsx`

**Details:** rows and sheets as in the mockup. Approve sheet facts: Asked, Shop Wi-Fi (Connected / Not connected), Location ("About 4 km away", "Not shared", or no row when it wasn't checked), Phone (Their own / Another phone / "Min Khant’s"). A missing check-out opens Add a time filled in with that person, day and Check out. Hand-added times say "Added by an admin". People who have checked out move to an "Out" group with both times (the mockup shows a morning, so it has no such group; told to Damian). The next-day arrow is off on today.

- [x] **Step 1: Write the failing tests:** the groups and counts; the "Location only" badge only on `via = 'location'`; Approve and Decline send the right id and answer; each fact wording; a missing check-out opens the filled-in sheet; Save sends the values; the arrows change the day and never pass today; the tab count.
- [x] **Step 2: Run it.** Expected: FAIL, module not found.
- [x] **Step 3: Write the tab and sheets.**
- [x] **Step 4: Run it, with the existing employees tests.** Expected: PASS.
- [x] **Step 5: Commit** `feat: Check-ins tab on Employees`

### Task 7: Settings and the printed QR

**Files:**
- Create: `src/pages/settings/CheckInPage.jsx`, `src/pages/CheckInPrint.jsx`
- Modify: `src/router.jsx` (`/settings/check-in`, and `/check-in-qr` printed bare the way the payslip page is, both admin only), `src/App.jsx:29` (add `/check-in-qr` to the bare pages), `src/pages/Settings.jsx` (a "Staff check-in" row under Access)
- Test: `src/pages/settings/__tests__/CheckInPage.test.jsx`

**Details:** as in the mockup. Shop internet: "Laptop reported 1 minute ago" + Working, or "No report for 25 minutes" + a warning badge "Off"; below it "This phone is on the shop’s internet" or "This phone isn’t on the shop’s internet" from `here_ok` (added for the shop test; not in the mockup, told to Damian). Set here uses `readPlace()` and refuses an accuracy worse than 100 m: "Your phone can’t place itself well enough. Step near the door and try again." Make a new QR and Remove ask first. Print page: A5, `renderSVG` from `uqr`, the mockup's text.

- [x] **Step 1: Write the failing tests:** both laptop states; both `here_ok` lines; Set here saves, and refuses 300 m accuracy; a new QR and Remove wait for the confirm; "No phone yet" has no Remove; the print page draws an SVG for the code.
- [x] **Step 2: Run it.** Expected: FAIL, module not found.
- [x] **Step 3: Write the pages, routes and row.**
- [x] **Step 4: Run it.** Expected: PASS.
- [x] **Step 5: Commit** `feat: staff check-in settings and printed QR`

### Task 8: print-bridge reports the shop's address

**Files (in `/Users/damianaung/Code/print-bridge`, branch `feat/shop-ping` from its `main`):**
- Create: `shop-ping.js`; Modify: `index.js` (one import, one call at the end)
- Test: `shop-ping.test.js` with `node --test`

**Interfaces:** `startShopPing(supabase, { every = 60000, log = console }) -> stop()`: calls `supabase.rpc("shop_ping")` at once and then every minute. It never throws and never touches the printer. A failure is logged once, and again only after it has worked in between.

- [x] **Step 1: Write the failing tests** with a fake client and `mock.timers`: called at once and each minute; a returned error and a thrown error are both swallowed and logged once; `stop()` ends it.
- [x] **Step 2: Run** `node --test shop-ping.test.js`. Expected: FAIL, module not found.
- [x] **Step 3: Write it.** Do not run `index.js`.
- [x] **Step 4: Run the test and `node --check index.js`.** Expected: PASS, no output.
- [x] **Step 5: Commit** there: `feat: report the shop's internet address for staff check-in`. Pushing or merging it waits for Damian.

### Task 9: Check everything together

- [x] **Step 1: In one command, side by side:** vitest in 3 shards, `npx eslint src --quiet`, `npx vite build`; the pgTAP files in one `supabase test db` call. Expected: all pass, except the known `combine_orders` 15, `dashboard` 17 and `telegram_alerts` 17–19.
- [x] **Step 2: Through the local API** with a local staff account: set the address header, then `scan`, `done`, `locate`, `ask`, approve, and read `my_check_in_today`. Expected: as in Task 1.
- [x] **Step 3: Compare each screen with the mockup's code.** Damian checks on real phones himself.
- [x] **Step 4: Update the logs and PROJECT-CONTEXT.md, commit.**

## Release (separate, only on Damian's go, shop closed)

1. Migration `20261225103000`. 2. Netlify. 3. print-bridge merged, pulled and restarted on the shop laptop. 4. In the shop: Set here, check "This phone is on the shop’s internet", print the QR. 5. Everyone does their first check-in themselves, since the first phone becomes theirs. 6. Tell staff that check-in may use their location.
