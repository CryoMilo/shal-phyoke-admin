# Staff penalties implementation plan

> Native execution (superpowers:executing-plans), test first. Damian, 2026-12-24: "Approve. Write plan. Then build. don't ask for me again". Local only: no push, no merge, no production change.

**Goal:** order mistakes split by salary onto payslips, and lateness worked out from check-ins with owed time, warnings and duties.

**Architecture:** the database works out every late, step, share and balance; the screens only show and ask. Lates are recomputed from check-ins each time; only what people did is stored (excused, talked, duty done, warnings with their wording).

**Spec:** `2026-12-24-staff-penalties-design.md`. **Mockup (exact):** `mockups/2026-12-24-staff-penalties.html`. Branch `feat/staff-penalties`, on top of `feat/staff-check-in`.

## Global constraints
- Levels, in whole minutes late: small 4–10 (up to 3 doesn't count), mid 11–45, long over 45. Small counts per calendar month, long over the 12 months up to that day.
- Long: 1st time owed; 2nd warning + back alley; 3rd warning + wall mounted fans; 4th talk, warning, fridge + grease filter; 5th talk, last warning; 6th notice only, nothing owed.
- Small (changed 2026-12-24): 3rd reminder; 4th closing cleanup for 3 days; 5th talk, that month's small minutes owed; 6th on, its own minutes owed. No warning. Mid: time owed only.
- Missed check-out: out at shift end − 30 minutes, via `auto`, after midnight. Leaving early owes the missing minutes.
- Extra time: after shift end, 15 minutes or more, on days not late; unused extra ends with the month; owed time carries on.
- Nothing about where mistake money goes, anywhere in the app. No agree step. No Telegram. No automatic firing.
- Burmese lines are marked `draft`, no ရှင့်, no ။. Never "rider". Cancel is soft red.
- `print_jobs` and `printerService.js` are not touched.

## Rulings made while planning
- Shift times are copied onto each check-in, so changing someone's shift never rewrites old lates. Closed days copy nothing, so they never count.
- Automatic check-out runs only for days since lateness was switched on.
- Switching lateness off and on starts every count again, so off asks first. Old warnings stay on record.
- A warning is stored when the person reads it, in the words they saw. It counts as withdrawn when that day no longer has the same step.
- The 6th-time notice stays on the Lateness view for 30 days; the person's history always shows it.
- Closing cleanup runs 3 days the shop opens, the late day included.
- A payslip can't be marked paid while its mistake lines differ from the saved shares: the admin opens it and saves first. Otherwise a share could be lost.

## Review focus
- Excusing an early late: later warnings are withdrawn or reissued at the new step.
- Approving a day off afterwards removes that day's late and its warning.
- Shares always add up to the total, including awkward remainders and daily-rate staff.
- Staff can't read other people's lateness, or any mistake.
- An error in lateness must never stop a check-in.

### Task 1: Mistakes in the database
`supabase/migrations/20261225104000_staff_mistakes.sql`, test `supabase/tests/database/staff_mistakes.test.sql`.
- Tables `staff_mistakes`, `staff_mistake_shares (mistake_id, employee_id, amount int, pay_month date)`. Admin select only; writes only through functions.
- `save_mistake(p_id uuid, p_what text, p_amount int, p_date date, p_order text, p_people uuid[]) returns uuid`, `delete_mistake(p_id uuid)`, `list_mistakes(p_month date) returns jsonb`.
- Trigger on `payslips`: refuses `paid` when mistake lines and shares differ.
- [x] Test fails, then passes: ฿500 over 15,000/12,000/9,000 is 208/167/125; daily rate × open days; paid month moves to the next; locked once paid; staff see nothing.

### Task 2: Lateness in the database
`supabase/migrations/20261225105000_staff_lateness.sql`, test `supabase/tests/database/staff_lateness.test.sql`.
- `check_in_settings.lateness_from`; `staff_check_ins.shift_start/shift_end`; `via` gains `auto`; tables `staff_late_marks`, `staff_warnings`.
- `lateness_days(uuid)` internal; `lateness_overview()`, `excuse_late(uuid, date, boolean, text)`, `late_talk(uuid, date, text)`, `late_duty_done(uuid, date)`, `set_lateness(boolean)` admin; `my_lateness()`, `read_warning(uuid)` staff; `auto_check_out()` by cron at 00:05 Bangkok.
- [x] Test every row of both tables, the ledger, auto check-out, excusing, days off, and who may call what.

### Task 3: Payslip line and Mistakes tab
`src/utils/payslip.js` (`mistakes` → lines of kind `mistake`), `usePayDrafts.js`, `PayslipEditor.jsx`, `PayslipPrint.jsx`; new `src/components/penalties/{mistakeLogic.js,MistakesTab.jsx,MistakeForm.jsx}`, `src/api/penalties.js`, `src/queries/penalties.js`; tab in `Employees.jsx`.
- [x] `splitBySalary(amount, people)` gives the same shares as the database. Tests first.

### Task 4: Lateness for admins
`src/components/penalties/{lateLogic.js,LatenessView.jsx,LateSheets.jsx,PersonLates.jsx}`; `CheckInsTab.jsx` (Day | Lateness, late and Auto tags), `CheckInPage.jsx` (switch, shifts), `EmployeeProfile.jsx`.
- [x] Tests first: to-do list, step wording, excuse, talk sheet, switch.

### Task 5: Lateness on My Profile
`src/components/penalties/MyLateness.jsx`, `TodayCard.jsx`, `MyProfile.jsx`.
- [x] Tests first: counts, warning read, automatic check-out, paid-off toast.

### Task 6: Checks
- [x] vitest in 3 parts, eslint, build, whole pgTAP suite, a run through the local API with real sign-ins. Final review only after Damian says yes.
