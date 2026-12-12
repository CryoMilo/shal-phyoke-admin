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
- **Admin Cash page.** Redesigned on 2026-12-13; the layout is in "The Cash page" below.
- **Paid time.** Orders record when they were paid (`paid_at`). Old orders get their creation time.
- **Cash ↔ QR switch.** It's on the History order card and logged in `order_payment_changes`. Staff can switch until the session containing the payment is closed; after that only admins can.
- **Discounts.** Only admins can give or change one. A database trigger enforces it, and staff POS screens show no discount box.

## The Cash page (redesign, approved 2026-12-13)

**Why.** The first build showed every figure for both sessions at once, and on desktop it sat in a narrow centred column. Damian found it complicated and the UI bad, and it broke his rule that every page uses the full width on desktop. The redesign went through Impeccable: a mockup first, which he approved, then a build that matches the mockup exactly.

**The question it answers.** Did the cash add up? One answer per session, the week at a glance, and every detail one tap away.

**Layout, top to bottom (phone).**
1. **Day picker:** the kit's date stepper (previous day, date, next day). No future days.
2. **Week strip:** Monday to Sunday of the chosen day's week, on a grey track. Each day shows its letter and one dot:
   - soft red: a session was short;
   - amber: over;
   - green: both sessions balanced;
   - hollow ring: not fully counted;
   - grey: no counts.

   The worst session decides the dot. The chosen day has a thin outlined white chip. Tapping a day opens it; future days are dimmed and can't be tapped.
3. **Sessions card:** one white card holding Morning and Evening, split by a divider. Each row has:
   - a small grey line: the session's name, who counted and when ("Morning · Ko Thu 18:02"), and a chevron;
   - one big answer in medium weight:
     - "฿30 short" in soft red;
     - "฿20 over" in normal text;
     - "Balanced" in green;
     - "Not counted yet" or "No opening count" in grey;
   - one grey line under it: "Counted ฿6,100 · should be ฿6,130". Before the close it says "฿1,900 cash taken so far" instead.

   Until the morning is counted, the Evening row reads "Not counted yet / Starts after the morning count" and can't be tapped.
4. **Timeline:** headed "Today", or the date on past days, with an outline **Refill** button on the right. Rows are only the time and the text, with a grey second line and no icons:
   - "Cash → QR · ORD-7 / Ma Thida · ฿120";
   - "Refill +฿500 / Damian";
   - "Refund ORD-12 −฿200 / wrong dish";
   - drawer expenses.

   Cash taken after the evening close shows as an amber note at the top. With nothing to list: "No refills, refunds, switches or drawer expenses."

**Session sheet** (tap a session row; a bottom sheet on phones, a centred panel on wide screens)
- **Title:** the session's name. **Subtitle:** "Counted by Ko Thu at 18:02".
- **The sum,** one line each, with the sign in the label:
  - Opening count (in the evening: "Change bag from the morning");
  - + Refill;
  - + Cash sales (14);
  - − Refunds (1);
  - − Drawer expenses (1);
  - a divider, then **Should be**;
  - **Counted**;
  - a grey line: "Bag ฿4,000 · change bag left ฿2,100".
- **For the admin:** "Your count of the bag" (money) and "Note", then **Save**.

**Refill sheet:** "Refill change bag", one Amount field, and "Save refill".

**Desktop (1024 px and wider).** Full width, no centred column. The sessions card fills the left with Morning and Evening side by side (from tablet width on), and the timeline is a column on the right (280–380 px). The day picker and the week strip share one row above them.

**States.**
- **Loading:** grey skeleton blocks in the same layout.
- **Error:** the kit's "Couldn't load the cash" with Try again.

**Data.** One query loads the whole week: `getCashRange(from, to)` in `src/api/cash.js`, `useCashRange` in `src/queries/cash.js`.
- `splitByDay` in `src/utils/cashLogic.js` sorts the rows into Bangkok days. A refunded order counts as a sale on the day it was paid and as a refund on the day it was refunded, never twice.
- `dayStatus` gives each day its dot.
- The page is `src/pages/Cash.jsx`, tested in `src/pages/__tests__/Cash.test.jsx`.

**Calls made in the build** (things the phone mockup couldn't show):
- the desktop layout;
- the Evening row before the morning count;
- the past-day timeline title;
- the after-close warning;
- loading and error states;
- the weeks run Monday to Sunday (the mockup started on Sunday).

## Calls made while building
- **Opening count:** both the change bag and the drawer are counted.
- **One opening a day, at most two closes.** A missing opening means no expected figure, shown as "No opening count".
- **Days are Asia/Bangkok.** Expenses are placed in a session by when they were entered.
- **Refunds count when the order is cancelled**, using the existing close time.
- **Admins can count too**, using the same Cash button.
- **Released with the other Phase 4 migrations** on the release night, only with Damian's go.
