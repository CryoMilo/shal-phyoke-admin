# Dashboard redesign: design

Approved by Damian on 2026-12-19. The mockup is `docs/overhaul/assets/dashboard-v1.html`. The build must match it exactly; propose changes, never slip them in.

## Intent

The Dashboard is the admin's money-and-health view, used on an iPhone and on a computer. It answers two questions: is today going well, and is the month making money? Today's page shows one picked day with charts that look out of place. Damian wants it to look like a real dashboard, with charts in the right places, and to work on both phone and desktop.

## Goals

- Today: sales so far against the same weekday last week, plus orders, average order, deliveries and the Cash/QR split.
- Needs attention: late deliveries, a cash count gap and sold-out dishes, one tap from each fix.
- Month: sales, daily expenses, overheads paid, profit so far and an estimated month profit.
- The saved Overheads pace card and Coming up card, unchanged in look (memory: dashboard-pace-cards).
- Charts: sales through the day, sales by hour against a usual same weekday, the last 2 weeks, top dishes, and Bolt against in-house delivery net.
- One column on the phone and a grid on the desktop, built from the same cards.

## Non-goals and anti-goals

- No Export Report and no pie chart (both go).
- No live updating while the page is open; Refresh is enough.
- Anti-goal: numbers that disagree with the Telegram day report or the Overheads page. The day's sales and the delivery nets use the same rules as `telegram_day_report`. Overheads use the same lines and records as the Overheads page.
- Never say "rider" in the UI.

## Constraints

- `user_metadata` is never trusted for roles. The Dashboard is admin-only, and the new read checks the role server-side, like the other admin RPCs.
- Days are Bangkok days. Closed days come from the shop's opening days in Settings.
- The local stack (`supabase db reset`, pgTAP) comes before any production migration. Production only in the window and on Damian's go.
- No new chart library. The current charts use recharts, and only the Dashboard does.

## Approaches considered

1. **Hand-drawn SVG charts as small React components, with one new database read for the day and month figures (chosen).** It matches the mockup exactly: thin marks, 4px rounded ends, a yellow "now" dot. It is one round trip, and the server does the Bangkok-day maths and uses the same sales rules as the day report.
2. **Keep recharts and restyle it.** Getting its bars, end caps, reference labels and tooltips to match the mockup exactly means fighting its defaults on every chart. It is also a heavy dependency for six small charts.
3. **Compute everything in the browser from raw orders.** This needs several reads of many rows (14 days of orders, 4 past weekdays for the "usual" line). It would duplicate the day report's rules in JavaScript, where they can drift.

## The design (as approved)

The page header has a day stepper ("Today · Sat 19 Dec", with ‹ ›) and Refresh. The cards, in phone order, are below. On the desktop, Today (4/6 wide) sits beside Needs attention (2/6). December so far spans the full width. Pace (1.6fr) sits beside Coming up (1fr). Then come pairs: Today by hour with Last 2 weeks, and Top dishes with Deliveries.

1. **Today.** "Sales today, by HH:MM" with the big number, and a ↑/↓ % against the same weekday last week at the same time (with that figure). Beside it: Orders, Average and Deliveries. Below: a cumulative line of today's sales from 9:00 to 21:00, with last week's same weekday in grey. Today's line has a light wash under it and a yellow dot at now, and both lines are named at their ends. Then a thin Cash/QR split bar with a legend.
2. **Needs attention.** A count badge and rows with an icon, a title, a subline and a chevron. Rows are: late delivery (each open delivery past `lateMinutes`), cash count gap (today's counts with a drawer or bag gap), and sold out (active, unarchived dishes switched off). Tapping opens the order, Cash, or Menu. With nothing to show it reads "All clear". It is shown only for today.
3. **December so far.** Sales (with ↑/↓ % on last month by the same date), Daily expenses (with "about ฿X a shop day"), Overheads paid (of ฿Y estimate) and Profit so far (sales − daily expenses − overheads paid). It is 4 across, or 2×2 on the phone. Under it is **Estimated profit for <month>**, big and green (red when it is a loss), with "% of sales" and "on estimated sales of ฿Z". A tall segmented bar splits estimated sales into overheads on pace, daily expenses and profit. It has a legend, and its explainer line says what the estimate assumes.
4. **Pace card.** As saved: "Spent by <date>", the big amount, and "On pace for / estimate" on the right. A line chart shows paid overheads through the month against a dashed estimate-pace line, with a dotted projection to month end and a yellow dot at today. The sector totals are underneath.
5. **Coming up.** As saved: the next unpaid or estimated overhead records by due date (weekday plus big day number, a red dot when unpaid and due, amount on the right), and last a "Groceries left" row.
6. **Today by hour.** Columns per hour with a grey tick for the usual same weekday (the average of the last 4). The current hour is yellow and labelled "now". One sentence below names the busiest hour so far.
7. **Last 2 weeks.** One column per day with closed days shown as "—", today in yellow, a dashed average line labelled with its amount, and the best day labelled.
8. **Top dishes.** A Today / This week toggle and the top 5 as horizontal bars with counts.
9. **Deliveries today.** Bolt net and in-house net, shown as a bar split from the middle (red left for a loss, green right for a gain), with the fees and costs under each side and this month's two nets underneath.

When a past day is picked: the titles say "Sales on Fri 18 Dec", the comparison is the same weekday a week before, Needs attention is hidden, and the month cards are for that day's month up to that day.

## Rules for the numbers

- **Day sales** count paid orders by `paid_at` within the Bangkok day, minus refunds closed that day, the same as `telegram_day_report`. "By this time" comparisons cut both days at the same clock time.
- **Usual same weekday** is the average of the 4 previous same weekdays the shop was open.
- **Month estimate:**
  - estimated sales = sales so far ÷ open days so far × open days in the month;
  - estimated daily expenses works the same way;
  - overheads use the pace card's "on pace" figure;
  - estimated profit = estimated sales − estimated daily expenses − overheads on pace.
  - In the first 7 days of a month the estimate is labelled "rough".
- **Overheads "on pace"** is the Overheads page's own month total (`overheadMonth` in `src/utils/overheadLogic.js`), so the two pages always agree. Line by line it takes the larger of the estimate and what has been **paid**, and salaries use base pay until payslips are paid. An unpaid bill over its estimate raises the figure only once it is paid. "Spent by <date>" is the sum of records paid up to that date, and the pace line plots it by paid date.

## Left to the builder

- The shape of the new database read (one admin-only function returning JSON for a day, built on the day report's rules), its pgTAP tests, and the pure month-pace function in JavaScript with its unit tests.
- Removing the old dashboard components and the recharts dependency once nothing imports them.
- Tooltips: native `title` hover per mark is enough, matching the mockup.
- Loading and empty states: card skeletons, and before 9:00 an empty chart with "No sales yet".
