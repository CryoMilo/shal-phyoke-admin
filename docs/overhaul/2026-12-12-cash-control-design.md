# Cash control (design, 2026-12-12)

Comes from the finance research (`2026-12-12-finance-research.md`) and Damian's interview. He approved approach A, then said "let's build it".

## How money moves today (from the interview)
- **Two pots.**
  - The shop bank account (Damian's girlfriend holds it) takes in QR sales and delivery fees. It pays groceries (Makro and three suppliers), rent, utilities, Meta ads, Bolt and Grab, salaries paid by transfer, and Damian's reimbursements.
  - The cash takes in cash sales. It pays change, gas, small top-ups and salaries paid in cash.
- **Two sessions a day.** Morning runs 9:30–18:00 and evening 18:00–21:30. At each close one staff member rolls the income drawer's cash with a paper (amount, date, time) into a cash bag that the admins collect and count later. Nobody compares that figure with sales.
- **Two drawer sections.** The change bag holds a ฿2,200 float in its own section. Change can come out of either section. Coin exchanges swap notes for coins.
- **Expenses from the drawer.** The staff leader pays day expenses out of the income drawer and writes them in a ledger book, which the Expenses page now replaces.
- **Out of scope for now:** QR against bank matching (Damian: the cash/QR slip is too small to need it), and groceries and overheads, which get their own brainstorm next.

## Goals
- **Expected against counted:** a daily variance between the cash there should be and the cash staff count, per session, using what staff already do.
- **Blind count:** only admins see the variance. Every variance is logged with a note.
- **Close the loopholes:** a cash/QR switch after the count, and discounts by anyone.

## Approaches
- **A. A count sheet on the POS plus an admin Cash page (picked).** It never blocks taking orders.
- **B. Counts on the Expenses page and the report on the Dashboard.** It mixes counts in with expenses and makes the Dashboard busier.
- **C. Strict shifts (Loyverse style).** Orders are blocked until someone opens a session. That's the friction that made the old Cash Record fail.

## The design
- **Counts.**
  - **Opening:** staff count the change bag and the income drawer.
  - **Each close:** staff count the rolled income and the change bag left.
  - The POS top bar has a Cash button. It shows a dot when the opening count is missing, or after 18:15 or 21:45 without a close. Staff see only "Saved".
- **Sessions.** A session ends when its close count is saved. The morning runs from the start of the day to the first close, and the evening from the first close to the second.
- **Expected cash.** Expected = start + refills + cash sales (by paid time) − cash refunds (by refund time) − drawer expenses (by entry time). The morning's start is the opening count. The evening's start is the change bag the morning left. Counted = rolled income + change bag left.
- **Refills.** An admin who refills the change bag records the amount.
- **Admin Cash page.** One day per screen: both sessions with expected, counted, who counted and when, and the variance. It also shows details (sales, refunds, expenses), refills, cash/QR switches, cash taken after the evening close, and a note per close with the admin's own count of the rolled income.
- **Paid time.** Orders record when they were paid (`paid_at`). Old orders get their creation time.
- **Cash ↔ QR switch.** It's on the History order card and logged in `order_payment_changes`. Staff can switch until the session containing the payment is closed; after that only admins can.
- **Discounts.** Only admins can give or change one. A database trigger enforces it, and staff POS screens show no discount box.

## Calls made while building
- **Opening count:** both the change bag and the drawer are counted.
- **One opening a day, at most two closes.** A missing opening means no expected figure, shown as "No opening count".
- **Days are Asia/Bangkok.** Expenses are placed in a session by when they were entered.
- **Refunds count when the order is cancelled**, using the existing close time.
- **Admins can count too**, using the same Cash button.
- **Released with the other Phase 4 migrations** on the release night, only with Damian's go.
