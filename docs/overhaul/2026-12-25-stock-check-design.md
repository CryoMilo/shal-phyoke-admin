# Stock check: counts, cooking again, dine-in priority (design, 2026-12-25)

Mockup: `mockups/2026-12-25-stock-check.html`. Build the screens exactly as drawn.

## Why
Today "Enough" saves no number, edited orders are not deducted, only staff see the first question, and an item that
runs out is gone for the day even when more is being cooked. App orders can also promise food a table has just bought.

## Rules (Damian)
1. Each shared item has two switches: **Count this item**, and **Cooked again when it runs out**.
   Drumsticks: both on. Giant chicken, dough sticks: counted only. မုန့်ဖတ်, fried pork: not counted.
2. Staff and admins see the Stock Check card from the start. The first answer wins. No 2-minute handover.
3. The first count is a number. No Enough / Fewer / None, and no limit of 20.
4. A cooked-again item at 0: speaker + "Ran out". Presets only: **5, 10, 15, 20, 30, 45 min, 1 hour**. Or "No more today".
   The word is "Cooking", never "Frying".
5. While it cooks, app customers **and tables** can order it. The cooking time left is added to that order's waiting time
   and follows the timer, "+5 min" included.
6. When the time is up: speaker + "Ready: how many now?". Staff count the whole batch; what is already ordered comes off.
7. Items not cooked again are "Sold out today" at 0.
8. Every counted POS dish shows what is left, updated after each sale. Uncounted dishes show nothing.
9. Staff can change all of this in Menu management.
10. Submit checks stock again; too few sends the customer back to the cart.
11. **Dine-in priority: Approve is the line.** Nothing is kept for an app order before Approve. Approve checks again: enough,
    and the food is kept until paid, cancelled or 30 minutes pass; too few, and the customer fixes the cart before paying.
    Between two app orders, the first approved wins.
12. Dishes added to an order opened before the count are deducted.

Dropped by Damian: asking whether a cancelled dish was cooked, showing who counted.

## My calls
- Before staff pick a time the item cannot be ordered, in the app or the POS: the answer may be "No more today".
- Minutes are rounded up and never under 5, also past the timer while nobody has counted yet.
- "Ran out" and "Ready" sound at once and then once a minute, 3 times in all. The card stays until answered.
- Batch too small: orders approved but with no slip go back to the cart, newest approval first, until the rest fits.
  Orders with a slip, paid orders and POS orders are never changed; Admins get one Telegram message naming the item, how many
  are missing and the app orders it concerns.
- Uncounted extras and set parts are asked about too (today only ticked dishes are). The "stock check" tick on a dish now
  matters only for dishes with no shared item: Boiled egg, SET B, Coconut Milk Noodle, Mohinga Soup.
- The POS shows a number but the server does not refuse a POS order: a table is never blocked by a wrong count.
- The Pillow setting "Hand stock checks to admins after 2 min" goes away.

## How
- **Ledger.** `stock_moves` gets one row per dish each time an order's lines are written: minus the old, plus the new. "Left" =
  count − moves since the count − kept food. It replaces `orders.created_at >= stock_set_at`, which missed edited orders.
  Moves of a cancelled order don't count, unless it was combined into a live one.
- **Batch.** `shared_items.cook_at` is when the cooking started. The new count is stamped with `cook_at`, not now, so everything
  ordered while it cooked comes off by the same sum.
- **State** of a counted shared item, worked out in `stock_left()`: `ok`, `out` (0, cooked again, no answer), `cooking`
  (`cook_until` set, also when overdue), `done` (0, and not cooked again or "No more today").
- **Kept food** is written only at Approve, by one database function that locks the item, checks and keeps in one step.
- An app order approved from the old batch and paid while the new one cooks keeps its approval time in the ledger, so it neither
  waits nor comes off the new batch.
- `print_jobs` and the printer service are not touched.

## Known limits
- A customer sent back because the batch was small may have just transferred money. Their slip is refused by the app, so the
  Telegram message to Admins lists the orders sent back.
- Right after the release, phones with an old POS page open can't answer stock checks until reloaded.
