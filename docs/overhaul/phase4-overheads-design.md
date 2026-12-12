# Phase 4: Monthly overheads (design, 2026-12-13)

Status: approach and logic approved by Damian (2026-12-13). The mockup is pending. Branch `feat/phase4-overheads` from `develop`. This is the last page before launch.

## Why
The old page mixes rent, typed-in salaries and a round ฿200,000 grocery guess under muddled categories, and salaries would be counted twice once payslips are in use (see `2026-12-12-finance-research.md`). Damian wants every overhead estimated ahead, so a profit estimate is always possible, and checked against real paid records as they come in.

## Decided with Damian
- **Three sectors**, each holding lines that have a monthly estimate:
  - **Groceries:** Makro, Local dry goods, Packaging, Vegetables, Emergency.
  - **Bills:** Rent, Electricity, Water, Internet, Ads, Gas, and other utilities. Some are fixed and some are estimated.
  - **Salaries:** the estimate is the sum of active staff's base pay. The real figure is the payslips paid that month. They are paid on the Employees page, so this page has no Paid button for them.
- **Real records.** Either admin records a bill or grocery purchase against its line when it happens.
  - Only **paid** records count toward the real total.
  - An **unpaid** record shows a red dot, and so does the Overheads menu item.
- **The limiter.** Each line shows real against estimate ("฿142,000 of ฿200,000"). While the month runs, a line counts **whichever is higher**, so going over replaces the estimate. A **finished month counts only real figures.**
- **Estimates carry forward.** A new month starts from last month's lines and amounts, which the admins can edit.
- **Daily expenses** stay separate and count at their real value in profit. They are never part of Groceries.
- **For launch, the Dashboard's money figures are removed.** They come back later, reading this new data.

## Approaches
- **A. Two new tables (picked).** `overhead_lines` holds the estimates per month and `overhead_records` the real records. Salaries are worked out from `employees` and `payslips`. The old `monthly_overheads` table stays read-only as history. Clean, and it is what the Dashboard will read later.
- B. Reuse `monthly_overheads` with a kind column. Less new code, but every query would have to work around the muddled old rows and categories.

## Data (approach A)
- **`overhead_lines`:**
  - columns: id, month (first of the month), sector (`groceries` or `bills`), name, estimate, position, created_at;
  - unique on (month, sector, name).
- **`overhead_records`:**
  - columns: id, line_id (references `overhead_lines`), amount (> 0), note, due_date, paid_date (null means unpaid), created_by, created_by_name, created_at;
  - the record's month is its line's month.
- **RLS:** admin only on both tables, using `is_admin()`. No `user_metadata`.
- **Carry forward:** an `ensure_overhead_month(month)` database function copies the previous month's lines when the month has none. It runs when the page opens a month.
- **First month:** the December 2026 lines are seeded with Damian's starting estimates (Groceries ฿200,000 split across the five vendors, Bills from his current recurring rows). He can then edit them.
- **Salaries:**
  - the estimate is, for each active employee, `salary`, or `daily_rate × 26` (the shop opens Mon–Sat);
  - the real figure is the sum of `payslips.net` where status is paid and month is this month.

## Calls made (Claude)
- **Daily-rate staff** are estimated at 26 working days a month.
- **Old `monthly_overheads`:** kept read-only and not shown on the new page. It's exported before release with the other history.
- **Edits and deletes** of records are open to admins. There is no edit history before launch.

## The page as approved (2026-12-13)
Direction A from the mockups (`.superpowers/brainstorm/83460-1797099414/content/overheads-a-calendar.html` and `overheads-sheets.html`):
- **Header row:**
  - the month stepper;
  - a **Lines | Calendar** switch;
  - **Add record**: top right on desktop, and a + in the top bar on phones.
- **Lines view:**
  - a month card with the total, one bar for the month (paid, over, still to come), and the first unpaid bill;
  - Groceries, Bills and Salaries cards side by side on desktop. Each line has a bullet bar filled to what's paid, with a tick at the estimate; it turns soft red with an "over" tag when the paid amount passes the estimate;
  - Salaries lists each person's base pay and paid amount.
- **Calendar view:**
  - **Desktop:** a month grid showing records on their days. Groceries are grey, bills light yellow, and unpaid records are dashed in soft red on their due day. A panel lists the chosen day's records, with "Add record on this day".
  - **Phones:** a compact grid with dots, and the chosen day's records below it.
- **One sheet at a time** (a bottom sheet on phones, a centred panel on desktop). Moving between them replaces the sheet's content:
  - **Add record:** sector, line chips showing what's left, amount with an over warning, Paid or Not yet, the paid or due date, and a note;
  - **Line:** paid against estimate, what it counts this month, the estimate edited in place, and the records with unpaid ones first and Mark paid;
  - **Record:** "Mark paid today" first if it's unpaid, then edit, then delete, which asks once.
- **Red dot** on the Monthly overheads menu item while any record is unpaid.
- **Dashboard:** the overhead cost and net profit cards, the expense breakdown, and their CSV rows are hidden until the Dashboard reads the new data. The month pace and Coming up cards from mockup C go there later, unchanged.

## Calls made in the build
- **Switches and sheet segments** use the kit's Segmented, which shows the selected option in yellow. The mockup drew a white selected segment; the kit keeps one look across the app.
- **All lines show.** The phone mockup's "+ 4 more" for bills isn't used; every line is listed.
- **Adding or renaming lines** isn't built. The first month starts with Makro, Vegetables, Local dry goods, Packaging and Emergency (110k, 40k, 30k, 15k and 5k), and with Rent, Electricity, Water, Internet, Ads and Gas at ฿0, ready for Damian's real estimates.
- **Months:** up to one month ahead can be opened, so estimates can be set early.
