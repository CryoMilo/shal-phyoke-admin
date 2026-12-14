# Phase 4 project 4: Employees (design)

Status: draft, from the brainstorm of 2026-12-12. Each screen was locked from an editable mockup in `.superpowers/brainstorm/72459-1797059070/content/` (not committed): `employees-staff-v3`, `employee-profile-v2`, `employees-timeoff-v2`, `employees-trips-v2`, `employees-payslips-v2`, `payslip-pdf-v1`, `staff-profile-v2`.
Damian: "No splitting. We will do everything at once." One build, with Claude's calls listed at the end for him to check.

## Why

Paying the staff is manual today. On payday Damian works out each person's pay by hand: absences, trip money and advances, and then how much cash to take from the ATM. Staff documents (passports, visas, work permits, pink cards) live outside the app, so nothing warns before one expires. Employee data is spread over four pages: Employee management, Staff access, Trip summary and Delivery trips.

**Success:** on payday the admin opens one tab, checks each person's draft, generates the payslips, transfers to the people with a bank account, withdraws the exact cash the tab shows, and hands out printed Burmese payslips.

## Goals

1. One **Employees** page with tabs **Staff · Time off · Trips · Payslips**, plus an **employee profile** page per person.
2. More employee details: photo, birthday, shift start and end, bank name and account number.
3. **Documents** per person with an expiry date, an in-app viewer and older versions kept.
4. **Time off** in one place: day-off requests and absences, with the pay decision made when approving.
5. **Payslips:** a live draft per person per month, Generate, editable until paid, Mark paid, a printable Burmese A4 payslip, and the ATM total.
6. A **staff profile** for each staff member: their details, time off and requests, trips, documents, payslips, Change PIN, Log out.

## Non-goals (held until after launch)

- Clock-in and clock-out, selfies, location and Wi-Fi checks.
- Penalties or rewards beyond the payslip's ฿1,000 perfect month reward. The old bonus pool is already gone from the database and the app.
- A birthday banner on the Dashboard, and a "documents expiring" Dashboard card.
- Staff uploading their own documents.

## Anti-goals

- Staff must never see another person's pay, bank details, birthday year, address or documents.
- Paying must never lose trip money: trips are deleted only after the payslip that paid them is marked Paid, and the payslip keeps what it paid.
- No deleting employees who have payslips; they are deactivated.

## Rules decided by Damian

- **The shop has no riders.** Any employee can go on a delivery. Never say "rider".
- **Forms** (New employee, Edit details, Add time off, Upload document, Ask for a day off, the payslip editor) are a side sheet on desktop and their own page on phones, with a back arrow and the main button pinned at the bottom.
- **Most staff are salaried.** Monthly salary is the default pay type; daily rate stays for the few who need it.
- **Absences are deducted by default.** The admin can forgive one, either when approving the day-off ("Take it off their pay", ticked by default, unticked for visa and work permit trips) or later on the payslip.
- **Deductions:** salaried staff lose salary ÷ the number of days in that month per full day (half a day is half that). Daily-rate staff are paid rate × working days, and an absent day is one day's rate.
- **Starting mid-month** (Damian): in the month of their hire date, salaried staff get salary ÷ days in month × days from the hire date to the month's end; daily-rate staff are paid for the working days from their hire date. No ฿1,000 reward in that first month.
- **The ฿1,000 perfect month reward** goes only to someone with no day off and no absence that month, whether deducted or forgiven. On the slip it is ticked automatically when earned, and the admin can untick it.
- **Trip fees** for the month are added to the payslip.
- **Manual lines**, + or −, with a label, for anything else (a festival bonus, say).
- **Advances** are recorded on the profile when paid and taken off that month's payslip.
- **Paid by:** people with a bank name and account number are paid by transfer, the rest in cash.
- **Generated payslips stay editable.** A person's trips for the month are deleted only when their payslip is **marked Paid**.
- **The payslip PDF** is A4 and in Burmese.
- **Expiring documents:** a small red dot (no number) on Employees in the sidebar when any active employee has a document expired or due within 30 days.

## Screens

### Employees page (admins)

One route, `/employees`, with the tab in the URL (`?tab=staff|timeoff|trips|payslips`). Tab badges: Time off shows the number of waiting requests.

**Staff tab** (`employees-staff-v3`)
- Search (name, phone, position), Filter (Active / Inactive / All, position) and **+ New employee**.
- Desktop table: Employee (photo, name, position) · Shift · Pay · Account (username, or "No account") · Needs attention. Phones show photo, name, position and shift, with the tags underneath and a chevron.
- **Needs attention tags:** document expired (red), document due within 30 days (amber), day-off request waiting (amber), birthday today or this week (pink). Rows that need attention come first, then by name.
- A mini pink banner above the list on someone's birthday. Inactive people show only with the Inactive filter, faded.
- **New employee:** photo, name, phone, position, birthday, hire date, shift start, shift end, pay (Monthly salary default / Daily rate) and amount, bank name and account number (optional), address (optional), and "Create a PIN account now" with a username. The birthday becomes the starting 6-digit PIN, as `staff-accounts` does today, and they must change it at first sign-in.

**Employee profile** (`employee-profile-v2`), at `/employees/$employeeId`
- Left card (on top on phones): photo with ✎ to change it, name, position, a birthday banner on the day, Active and "Since <month year>" tags, phone, shift, pay, birthday, hire date, bank, address, and **Edit details**, which opens the New employee form filled in.
- Sections:
  1. **Overview:** this month's absences, trips, advances and pay so far (the draft's net), plus a Needs attention box (approve or decline a request here; documents about to expire).
  2. **Documents:** big document icons (PDF / JPG) with type, expiry and a status tag (Valid, n days left, Expired, No expiry), and **+ Upload**. Tapping one opens the viewer: page arrows, zoom, Download, **Upload renewed copy** (the same person and type, filled in) and **Older versions (n)**.
  3. **Absences & day-offs:** this month's absences with + Absence; their day-off history with Waiting / Approved / Declined.
  4. **Trips:** this month by day (trips, orders, fees).
  5. **Advances & payslips:** advances with + Advance; past payslips with their PDF.
  6. **Account:** username, last login, Reset PIN, Unlock, and **Deactivate** (it hides them from lists and payslips and stops their login; history stays). People without an account get "Create PIN account".
- **Upload document:** type (Passport, Visa, Work permit, Pink card, Contract, Other), photos or a PDF (several photos, such as the front and back of a card, make one document), an expiry date or "No expiry", and an optional note. Up to 10 MB a file.

**Time off tab** (`employees-timeoff-v2`)
- Left: **Waiting for you · n.** Each request shows the person, when they asked, the dates (one day, a range, or a half day), the reason, and an amber note if someone else is off that day (it only warns). **Approve** opens the check "Take it off their pay" (ticked). **Decline** asks for an optional reason, which the employee sees.
- Below it: **<Month> · per person.** Days off, absences, how many are deducted, and "On track · ฿1,000" or "No reward".
- Right: a **month calendar** with ‹ ›, and photos on each day: a day-off solid, an absence with a red ring, a waiting request faded, ½ for a half day, and FREE when it isn't deducted. Days the shop is closed are grey. Tapping a day lists who's off and why.
- **+ Add:** kind (Day-off / Absent), person, from and to, full or half day, reason, and "Take it off their pay". It is approved straight away.

**Trips tab** (`employees-trips-v2`)
- A tools card: Today / Month on the left, ‹ period › on the right. On phones they are separate rows, with Today / Month full width.
- The total for the period ("฿1,240 · 62 trips · 97 orders · 3 people"), then one card per person who made trips (trips, orders, fees). Tap a card to filter; tap again to clear.
- Trips grouped by day with each day's total. Row: time, person, orders (number and customer or building), fee, **⇄ Move** (any active employee) and **✕ Delete** (with a confirm; the orders stay).
- Trips still come only from POS. There is no "+ Trip" and no "Reset all trips".
- After a month's payslips are paid, that month's trips are gone from this tab; their totals live on the payslips.

**Payslips tab** (`employees-payslips-v2`)
- ‹ month › and **Check drafts · n left**, which opens each remaining draft in turn.
- Three numbers: **Total to pay** (people, and "n of m generated"), **Bank transfers** (amount, people) and **Withdraw from the ATM** (cash amount, people, and the notes needed: ฿1,000, ฿500, ฿100, ฿50, ฿20, then coins). The ATM card says "final once all are generated".
- One row per active employee who worked that month (plus anyone with a payslip already): paid by (Cash, or bank and the last 4 digits), status (Draft, Generated, Paid), net pay, and an action: Check & generate (draft), Copy account and Mark paid (generated, bank), Mark paid (generated, cash), PDF (paid).
- **Payslip editor:** person, month, status, pay rate.
  - **Pay:** Monthly salary, or working days × rate. Working days default to the shop's opening days in that month and can be changed for the month (a public holiday, say).
  - **Absences:** every day-off and absence that month, each deducted unless ticked to forgive. Forgiving here and unticking "Take it off their pay" when approving are the same setting.
  - **Added:** trip fees (trips · orders), the perfect month reward (tick), manual lines (+ Add a line).
  - **Taken off:** advances that month, each with its date and note.
  - **Paid by:** Cash, or the bank name and account with Copy.
  - **Net pay**, Preview, and **Generate** (with a confirm). On a generated payslip the button is Save changes.
- **Mark paid** confirms first, then deletes that person's trips for the month. The payslip keeps the trip count, order count and fee. A paid payslip can still be edited, but its trip line stays as saved.

**Payslip PDF** (`payslip-pdf-v1`), in Burmese
- Header: logo, shop name, address, phone; "Payslip", the month, the number (PS-YYYY-MM-NNN) and a PAID stamp once paid.
- Employee (name, position, pay rate, hire date) and Pay period (dates, shop days, pay date, paid by).
- Earnings and Deductions side by side, each with a total. Net pay in a large box, with the sum and the amount in words.
- Attendance box (shop days, days off, absences, perfect month), then Cash envelope (notes) or Bank transfer (bank, account, name).
- Signature lines "Paid by (shop)" and "Received by (employee)", and a footer with when it was made.

### Staff side

**Sidebar:** the bottom row (photo, name, "My profile ›") replaces Change PIN and Sign out, and opens `/me`. Admin accounts keep their current bottom items. Admins see the red dot on Employees.

**My profile** (`staff-profile-v2`), at `/me`
- A colleague's birthday banner on the day ("Ko Zaw's birthday today, say happy birthday!"), with no year or age.
- Card: photo (they may change their own photo), name, position, shift, "Since <month year>", "0 absences this month".
- This month: trips, trip fees, days off.
- **Time off:** their requests with status (a decline shows the reason), and **Ask for a day off** (its own page: from, to, full or half day, reason, Send).
- **My documents:** read-only, with the big icons and expiry tags; "Give a renewed copy to the shop to upload."
- **My payslips:** paid ones only, each opening the Burmese payslip.
- **My details:** phone, birthday, shift, bank (masked), read-only; "Something wrong? Tell the shop."
- **Change PIN** and **Log out** (soft red).

## Data

The `supabase-postgres-best-practices` skill applies to every table and policy below. All new tables get RLS, `set search_path = ''` on functions, and pgTAP tests.

**Privacy fix first.** Today every POS account can read all of `employees` ("employees: pos select"), so salaries are already visible to staff accounts, and the `shop_accounts` migration avoided storing birthdays for that reason. New rules:
- `employees`: admins all; a staff member reads **their own row** only. The policy "employees: pos select" is dropped.
- A helper `public.my_employee_id()` (stable, security definer) returns `shop_accounts.employee_id` for `auth.uid()`.
- A function `public.staff_directory()` (security definer, any staff or device account) returns only `id, name, position, photo_path, is_active, birthday_today, birthday_this_week` for active employees, for trip assignment, photos and birthday banners. Every place that lists employees for POS (`DeliveryTripSelectModal`) uses it.

**`employees` new columns:** `birthday date`, `shift_start time`, `shift_end time`, `photo_path text`, `bank_name text`, `bank_account text`. `pay_type_check` stays. The `staff-accounts` Edge Function's `EMPLOYEE_FIELDS` gains these, and create_employee takes the starting PIN from the stored birthday.

**Time off: `employee_absences` grows** instead of a new table, so its history stays:
- `kind text not null default 'absent'` (`absent` | `day_off`), `status text not null default 'approved'` (`waiting` | `approved` | `declined`), `deducted boolean not null default true`, `decline_reason text`, `request_id uuid` (groups the days of one request), `requested_at timestamptz`.
- `points` (0.5 or 1.0) stays and means half or full day. The UI says "Full day" / "Half day", never points.
- One row per day, as now (`unique (employee_id, absence_date)`). A range request makes one row per day with the same `request_id`.
- Policies: admins all; staff read their own rows; staff insert only their own rows with `kind = 'day_off'` and `status = 'waiting'`. The old "staff insert" and "staff select" for everyone are dropped.
- Counted on payslips: rows with `status = 'approved'` (absences are always approved). Waiting and declined rows count for nothing.

**`employee_documents`:** `id`, `employee_id` (restrict), `doc_type text` (passport, visa, work_permit, pink_card, contract, other), `title text`, `expires_on date null`, `note text`, `files jsonb` (ordered storage paths with their content type), `replaced_by uuid null` (set when a renewed copy is uploaded: rows with it set are the Older versions), `created_at`, `created_by`. Admins all; staff read their own current documents.
- Storage: a **private** bucket `employee-documents`, paths `<employee_id>/<document_id>/<n>.<ext>`. Admins read and write; staff read objects under their own employee id. Files open through signed URLs.
- "Expiring": `expires_on <= current_date + 30` on a current document of an active employee. The sidebar red dot and the Staff tags come from one function, `public.employee_attention()` (admins), returning per employee: expired count, expiring count, waiting requests.

**Photos:** a private bucket `employee-photos`, path `<employee_id>.jpg`, resized on the device before upload (the menu's `uploadImage` pattern). Admins write any; a staff member writes their own; every staff and device account can read (they appear in the sidebar, trip picker and banners).

**`employee_advances`:** `id`, `employee_id`, `amount numeric(10,2) > 0`, `paid_on date`, `note`, `created_at`. Admins only. An advance belongs to the payslip month of `paid_on`.

**`payslips`:** one per employee per month.
- `id`, `employee_id` (restrict), `month date` (first of the month), `number text unique`, `status` (`generated` | `paid`), `pay_method` (`cash` | `bank`), and a bank snapshot (`bank_name`, `bank_account`).
- Inputs the admin can change: `working_days int null`, `reward boolean`, `manual_lines jsonb` (label, amount signed).
- A frozen snapshot of the whole slip, `lines jsonb` (every earning and deduction line with its label and amount, including the trips line with trip and order counts), and `net numeric(10,2)`.
- `generated_at`, `paid_at`, `updated_at`. `unique (employee_id, month)`.
- Admins all; staff read their own with `status = 'paid'`.
- Drafts are not stored: the page computes them live from absences, trips, advances and pay. Generating stores the row; saving changes recomputes `lines` and `net` from the same rules, except the trips line once paid.
- **Mark paid** is one function, `public.mark_payslip_paid(p_payslip_id)`: it sets `status`/`paid_at` and deletes `delivery_trips` for that employee whose `created_at` falls in the month (Bangkok time), in one transaction. It deletes rows directly, not through `delete_trip()`, so orders keep `delivery_fee_paid` and `delivery_provider` (their `delivery_trip_id` becomes null by the existing FK).

**The payslip calculation** lives in one pure function in `src/` (unit-tested), used by the draft, Generate and Save:
- Base: salary, or rate × working days.
- Per approved absence or day-off with `deducted`: salary ÷ days in month × points, or rate × points, each rounded to the baht.
- Plus trip fees (sum of `trip_fee` that month), the reward (฿1,000) when ticked, manual lines; minus advances. Net rounded to the baht.
- Perfect month = no approved day-off or absence rows that month. It sets the reward tick's default; it is shown struck through when not earned.
- Cash notes: greedy over 1000, 500, 100, 50, 20, 10, 5, 2, 1.

## Navigation and old pages

- New routes: `/employees`, `/employees/$employeeId`, `/me`, and a payslip print route `/payslips/$payslipId`.
- `/employee-management`, `/trip-summary` and `/delivery-trips` redirect to the matching Employees tab and are removed from the sidebar and `DEFAULT_PERMISSIONS`. Their pages and components go.
- `reset_all_trips()` is dropped.
- **Old trips** (Damian): the migration deletes every `delivery_trips` row created before 1 December 2026 (Bangkok time), directly, so orders keep `delivery_fee_paid` and `delivery_provider`. December 2026 is the first month paid through Payslips.
- **The Staff access page becomes Settings** (Damian), with a gear icon in the sidebar, for admins only. It keeps the shop tablet (device) accounts, which pages staff can open (one setting for all staff), the opening days and auto-print kitchen tickets. Its staff-account part moves to the employee profile. The route becomes `/settings`; `/staff-access-settings` redirects.
- Staff lose `/trip-summary` (everyone's trips); they see their own on `/me`.

## Approaches considered

**Payslip PDF**
1. *Print-styled page* (chosen): `/payslips/$id` renders the payslip as an A4 HTML page with print CSS and a Noto Sans Myanmar web font; Print / Save as PDF uses the browser. The browser shapes Burmese correctly, and the payslip row itself is the fixed record.
2. *@react-pdf/renderer*: makes a real PDF file, but Burmese needs complex-script shaping that its font engine handles poorly; a wrong-looking payslip is worse than no file.
3. *html2canvas (already installed) to an image PDF*: blurry text, large files.

**Document viewer**
1. *react-pdf (pdf.js)* (chosen): every page renders on iPhone and iPad, unlike an iframe, which shows only the first page on iOS. Photos show as pages in the same viewer.
2. *iframe / object tag*: no new dependency, but fails on the shop's iPads.

**Time off storage**
1. *Grow `employee_absences`* (chosen): one table for everything that affects pay, history kept, one calendar query.
2. *A separate `day_off_requests` table*: copying rows on approval, two sources for the payslip.

## Left to the builder

File layout, component split, query keys, exact Tailwind classes, empty and loading states (in the house style: Skeleton, ErrorState), test names, migration file names, and the Burmese wording (Damian reads it before release).

## Release

- One migration, tested on the local stack (`supabase db reset`, pgTAP) only. It joins the other phase 4 migrations on release night (`db push --include-all`, rehearsed locally first), after 22:00 or on a Sunday and only with Damian's go.
- New npm dependency: `react-pdf`.
- Storage buckets are created in the migration (`storage.buckets` insert plus policies).

## Claude's calls

- `employees` locked to admins and own row; POS gets `staff_directory()` instead. Birthdays are now safe to store, so the starting PIN comes from the stored birthday.
- Staff can change their own photo and nothing else about themselves.
- Staff see only **paid** payslips, never generated ones that may still change.
- Staff can request half days and ranges; the clash note never blocks.
- Working days on a daily-rate payslip default to the shop's opening days and can be changed per payslip.
- Documents of inactive staff don't count for the red dot or the tags.
- A paid payslip stays editable, but its trip line is frozen.
- The ฿1,000 amount is a constant in the payslip function. `shortcut: fixed ฿1,000, move it to app_settings if it ever changes`.
- No Documents tab, no Dashboard changes.
- **A generated payslip stays as generated** until the admin saves it. If absences, advances or trips for that person and month change afterwards, the row shows "Changed since generated" and the editor offers Update; the ATM total uses the saved nets.
- **Editing a paid payslip** is allowed (Damian: "editing should be allowed"); the slip shows "Edited after payment" with the date, and the staff member sees the latest version.
- **Birthday** is required when creating a PIN account from it; otherwise the admin types a 6-digit PIN (the Edge Function's existing fallback). Existing employees get their birthday filled in by hand through Edit details.
- **A day-off request on a day that already has time off** is refused with "You already have time off on <date>"; the unique key stays.
- **Holidays** don't change the calendar; only the payslip's working days are overridden.
- **The ATM card** lists notes from ฿1,000 to ฿20 and then "coins ฿n"; each envelope on its payslip does the same.
- **Nothing in Employees prints** on the thermal printer; `print_jobs` and `printerService.js` are untouched.

## Build calls (2026-12-12)

- Settings keeps the Staff access layout; Employees is an admin-only page, never offered to staff.
- Saved permissions are upgraded when read: `/employee-management` becomes `/employees` for admins; the trip pages drop out.
- The payslip header shows "Shal Phyoke · Bangkok" only: the app stores no address or phone. Add them when Damian gives them.
- Burmese payslip dates use English month abbreviations; the amount in words comes from `src/utils/burmeseWords.js`. Damian reads the Burmese before release.
- The Noto Sans Myanmar font is bundled and loaded only on the payslip page; react-pdf loads only when a document opens.
- Forgiving an absence on the payslip writes `employee_absences.deducted` straight away.
- Trips: POS accounts record and read trips but can't move, delete or edit them (trip fees feed payslips). The fee typed on the POS is still trusted, as before.
