# Staff penalties: design (design and mockup approved by Damian 2026-12-24; built, not released)

**Why:** staff check orders carefully and arrive on time. Getting the money back matters less.

Builds on staff check-in, so lateness can't go live before it. It replaces two check-in rules: "records only, no lateness" and "times are never guessed" (see Missed check-out). The order-mistake part doesn't need check-in.

Marks: **[D]** decided by Damian, **[C]** Claude's call, to check while reading.

## Approaches considered
Order mistakes:
- Split across everyone's wages: the first idea. Dropped: Thai rules don't allow charging people who weren't involved.
- A team bonus that mistakes reduce: safest legally, but the shop pays for the bonus. Not picked.
- **Picked [D]: the responsible person or group pays, split by salary.** An "I agree" step on their phone was planned, then removed by Damian: admins always tell people in person before deducting.

Lateness, how it is counted:
- Store each late as its own record: excusing one leaves the later steps wrong.
- **Picked [C]: work lates out from check-in times each time, and store only what people did** (excused, duty done, talk done, warning read). Excusing one recounts the rest by itself.

## 1. Order mistakes
1. An admin enters the amount, reason and date, with the order if there is one, and picks one or more employees. [D]
2. The amount is split between them by salary, in whole baht that always add up to the total. Someone on a daily rate counts as rate × the shop's open days that month. [D, daily rate C]
3. Admins tell the people in person before deducting. The app asks nobody to agree and sends nothing. [D]
4. The share appears under "Taken off" on that month's payslip. If that payslip is already paid, it goes on the next one. [C]
5. An admin can edit or delete a mistake until a payslip with a share of it is paid. [C]
6. The admin gets a notice when a share is over 10% of that person's pay for the month. It doesn't block. [C]

## 2. Lateness
Minutes late = check-in time minus shift start. Up to 3 minutes doesn't count: that is waiting to scan. Admins know this; the staff notice doesn't mention it. [D, changed 2026-12-24 after the first build]

**4 to 10 minutes** (count restarts each month [C]; softened by Damian 2026-12-24, no written warning)

| Time | What happens |
|---|---|
| 1st, 2nd | They see their own count, nothing more [D] |
| 3rd | Count only, with a reminder on their profile [D] |
| 4th | Closing cleanup for 3 days the shop opens, that day included, within their shift [D, which days C] |
| 5th | A private talk, and they make up the minutes of that month's five lates [D] |
| 6th and later | They make up those minutes each time [D] |

**Over 10, up to 45 minutes:** they owe the same time back. No warnings. [D]

**Over 45 minutes** (counted over the last 12 months [C]; steps below replace the earlier version, there is no double time [D])

| Time | Extra time | Also |
|---|---|---|
| 1st | Time owed | No warning |
| 2nd | Time owed | Warning, back alley cleaning alone |
| 3rd | Time owed | Warning, wall mounted fan cleaning alone |
| 4th | Time owed | Talk with warning, fridge and grease filter cleaning alone |
| 5th | Time owed | Talk with last warning |
| 6th | – | Fire: the app tells admins, who decide. It never fires anyone or closes a login by itself |

Each level keeps its own count. [D]

**Not counted [C]:** days with approved time off (half days too), days the shop is closed, people with no shift times, check-ins still waiting for an admin, and anything before the day lateness is switched on.

**Excusing [D]:** in Employees > Check-ins an admin can excuse a late, with an optional reason. It stops counting, its owed time goes, and later lates move down a step. A warning no longer earned is marked withdrawn, not deleted. [C]

## 3. Owed time
- Owed time and extra time come from check-in and check-out against the shift. [D]
- Extra time is time after shift end, on days they weren't late, 15 minutes or more at once. Arriving early doesn't count. [C]
- It pays off what they owe, including time worked earlier that month. What is still owed carries into the next month. [D, earlier in the month C]
- Extra time beyond what they owe isn't saved past the month and adds no pay here. [C]
- Owed time never changes a payslip. [C]

**Missed check-out [D]:** after midnight the app checks them out at 30 minutes before their shift end, marked "Auto". Those 30 minutes are added to what they owe, every time, and that day earns no extra time. An admin can put in the real time, which removes the 30 minutes. A check-out waiting for approval isn't a missed one. On an approved half day nothing is owed. [half day C]

**Leaving early [C]:** a real check-out before shift end also owes the missing minutes. Otherwise, going home early would cost less than forgetting to check out.

## 4. Who sees what
- **Staff, My Profile:** their own late counts, owed time, duties and warnings (with "I have read this"). A mistake shows only on their paid payslip. Never anyone else's.
- **Admins, Employees > Check-ins:** lates by day with Excuse; who owes time; duties and talks to tick off; a clear notice at a last warning and at the 6th.
- **Admins, an employee's profile:** warnings and mistakes. Payslip editor: mistake shares.
- Warnings keep their wording, date and the time it was read. New Burmese lines are drafts for Damian to check.
- No Telegram messages. [C]

## 5. Security
Staff can read only their own rows, and can only mark a warning read. Everything else is admin-only, checked in the database. Shares and steps are worked out on the server.

## Legal points to confirm before staff are told
Labour Department (1546) or a labour lawyer:
- Damage deductions need serious carelessness and the person's written consent for that incident. Telling them in person isn't written consent, so a signed paper is needed outside the app. Is a wrong order serious enough?
- There is no longer an extra hour (removed 2026-12-24). Time longer than what was missed may count as overtime: agreement each time and 1.5x pay. That goes for the 30 minutes on a missed check-out when they really worked them.
- Dismissal at the 6th: each warning should be a proper letter about the same offence, less than a year old.
Based on articles, not the law's own text.

## Not included
Lateness deductions from pay, changes to the ฿1,000 perfect month reward, automatic firing, Telegram alerts, paid overtime.

## Next
Built from `2026-12-24-staff-penalties-plan.md`. Damian's hand check, final review, then release after check-in is live.
