# Finance research (2026-12-12)

Damian asked for research on the money controls in the old app before the Overheads page: what is missing, what isn't consistent, and where the loopholes are, with suggestions from real-world systems. The production data was read only. Nothing was changed.

## Where money is recorded today

| Flow | Where it lives | Notes |
|---|---|---|
| Sales | `orders` (`total_amount`, `discount_amount`, `delivery_fee`, `payment_method` cash/qr) | June to Dec 2026: 14,017 paid orders, ฿1.94M, 79% QR by count |
| Refunds and cancels | `cancel_order`: any POS account, any open order, paid ones become "refunded" | about 30 a month, ฿4–5k |
| Discounts | a free amount per order, typed by staff | 421 orders, ฿20k, no reason, no approval |
| Delivery fees | on the order; left out of income on the Dashboard | ฿108k collected; staff get ฿20 a trip (฿4.3k in all) |
| Daily expenses | `daily_expenses` | 66 rows, none since 12 Sept |
| Overheads | `monthly_overheads` | rent, salaries typed per name, and "grocery" at a round ฿200,000 a month |
| Payroll (new) | `payslips`, `employee_advances` | not linked to overheads or expenses |
| Profit | Dashboard, worked out in the browser (`src/utils/processData.js`) | sales − that day's expenses − monthly overheads ÷ open days |

Monthly picture (food sales without delivery fees, against overheads):

| Month | Food sales | Salaries (overheads) | Other overheads | Daily expenses |
|---|---|---|---|---|
| Aug | 347k | 89k | 225k | 9k |
| Sep | 342k | 89k | 258k | 2k |
| Oct | 320k | 80k | 235k (200k "Glocery") | 0 |
| Nov | 271k | 84k | 236k (200k "grocery") | 0 |

## Findings

**Missing**
1. No cash control: no open or close of the drawer, no counted against expected, no pay-ins or pay-outs. ("Daily cash" was removed in Phase 2 as unused.) Cash sales are about ฿65k a month with nothing to check them against.
2. No QR reconciliation: an order marked "QR" is never matched to the bank statement.
3. No supplier bills: groceries are one guessed ฿200,000 line, so food cost, which is the biggest cost, is unknown.
4. No owner money: "oak" as a payer shows the owner pays shop costs personally, and there is no record of owner top-ups or withdrawals.
5. No audit trail: overheads, expenses and advances can be hard-deleted or edited with no history.

**Inconsistent**
6. Three ways of grouping costs: an overhead category list (rent, salaries, utilities, gas, other; grocery is filed as utilities in one month and other in another), free names on daily expenses, and payslip lines.
7. Salaries are counted twice in waiting: they're typed by hand in overheads, and the new payslips work out real pay (absences, advances, trips). Once both are used, the Dashboard either counts salary twice or uses the wrong figure.
8. Dates mean different things: sales by order time, overheads by "month" (October's are paid on 1 Nov), expenses by day, advances by paid day. Profit mixes "when it was owed" with "when it was paid".
9. Delivery fees are left out of income completely, but the staff trip fee and Bolt's cost are never set against them, so the delivery profit or loss is invisible.
10. Profit is spread evenly: a month's overheads ÷ open days lands on each day, so one guessed figure (groceries) decides whether the Dashboard says profit or loss.

**Loopholes**
11. Cash refund: any POS account can cancel a paid cash order. It becomes "refunded" with an optional reason and no second person, so the cash can leave the drawer with no trace.
12. Discounts: any amount, by anyone, no reason.
13. A paid order can still be edited: `update_order_lines` only checks "pending", not "unpaid", so the total can change after payment.
14. Pay outs from the drawer (an expense paid in cash) aren't tied to a count, so a made-up expense can't be caught.
15. Advances are paid out (in cash?) with no link to the drawer or to the bank.

## Real-world patterns that fit a small shop

- **Shifts and the cash drawer** (Loyverse, which many Thai shops use; Square; Toast): open with a float, cash sales add up, pay-outs and pay-ins are recorded with a reason, then close by counting. The system shows expected, counted and the difference. A difference over a set amount needs a note.
- **Voids, refunds and discounts with a reason and a manager PIN** (Toast, Lightspeed): staff can ask, an admin approves on the spot. Each one shows on the end-of-day report.
- **End-of-day (Z) report**: one page per day with sales by cash and QR, refunds, discounts, pay-outs, the drawer difference and delivery fees.
- **Bills, not overheads** (Xero and QuickBooks bills; FlowAccount in Thailand): every cost is a bill from a payee, with a due date, paid date and method (cash drawer, bank, owner). Recurring bills (rent, internet) copy themselves each month. Groceries become real bills (a supplier invoice or a market receipt), not a guess.
- **One chart of accounts**: one short list of cost groups shared by bills, expenses and payroll, for example Food & ingredients, Staff, Rent, Utilities, Delivery, Marketing, Repairs, Other.
- **Payroll posts itself**: a paid payslip becomes the salary cost (Gusto to QuickBooks). Nobody types salaries again.
- **Restaurant KPIs**: prime cost (food + staff as a % of sales, healthy is under 60–65%), food cost %, labour %, and delivery net (fees − trip fees − Bolt).
- **Owner draws and contributions**: kept apart from profit.
