# Count cash by note (design, 2026-12-13)

Changes the cash routine in `2026-12-12-cash-control-design.md`. Comes from Damian's talk on 2026-12-13 about the change bag, the loopholes, counting by note, coins, and draggable notes. Mockup v1 (approved as "the UI works perfect", with the slip line fixed): `.superpowers/brainstorm/1311-1797174678/content/count-cash-v1.html`, also saved to `docs/overhaul/assets/count-cash-v1.html`.

## Why
Today staff type two totals at each close (rolled income, change bag left), and the app checks them together against one expected figure. That hides three things Damian cares about:
- **The bag can be raided.** Its total is fixed and everyone knows it, so a typed ฿2,200 proves nothing. Money taken from the bag gets mixed into the drawer figure.
- **Admins can't see the bag's notes.** Over time the bag fills with 1000s and has no change left. Admins only find out when staff run out of change.
- **Typing totals is error prone** at 21:30, and it's dull, so staff rush it.

## Damian's rules (his words, settled)
- **Change bag:** its total never changes; the notes inside may change (swaps are fine). Staff may take small notes from it for change and put the same value back.
- **Drawer:** staff may spend from it; every spend is a drawer expense. The point of cash control is to check the drawer against the day's cash sales and drawer expenses.
- **Count by note** for both the bag and the drawer at every close: 1000, 500, 100, 50, 20.
- **No coin counting:** it takes too long.
- **Coin buys:** notes swapped for coins are logged as a "Coins" expense; the Cash page reminds admins, e.g. "Coins bought today: ฿200".
- **Draggable notes:** counting happens on its own page, **Count cash**, in the sidebar. The POS top-bar cash button goes.
- **Many notes:** drag a note into the box to add one; hold it there to keep adding.
- **Staff see their own totals**, never what the drawer should hold or whether it's short or over.
- **One slip per close** (as built): drawer cash big, change bag smaller, who counted, date and time.

## Goals
- Every close checks two things separately: **the bag** against its fixed amount, and **the drawer** against cash sales − cash refunds − drawer expenses, starting from ฿0.
- Admins see the bag's note mix and get a warning when its small notes run low.
- The count is quick enough on an Android phone at 21:30 and fun enough that staff don't skip it.
- The loopholes found on 2026-12-13 get closed where the app can close them (below).

## Non-goals
- Counting coins.
- Matching QR payments against the bank (Damian checks his bank app).
- Receipt photos for drawer expenses (after launch).
- Changing what the cash slip prints. Adding the note mix to the slip needs a print-bridge change and a laptop update, so it waits until after launch.

## Anti-goals
- A count that blocks taking orders (the old Cash Record failed that way).
- Staff seeing the expected amount, short or over: the count stays blind.
- Calling a few baht of coin change "short" every night, which would teach admins to ignore warnings.

## Approaches (my call; Damian talked outcomes, not the how)
- **A. Note counts stored on the existing count row (picked).** `cash_records` gets the counts per note as JSON for the drawer and the bag; the database works out the totals into the existing `income` and `change_bag` columns. Old rows keep working, and reports, slips and the admin page read the same totals.
- **B. One row per note in a new table.** Cleaner to query by note, but every count becomes ten rows and every reader needs a join. Nothing needs to query "all 50s ever".
- **C. Keep typed totals, add a note breakdown as optional extra.** Least work, but it keeps the typed-total loophole and the slips stay error prone.

## The design

### Data
- **`cash_records`, new columns:**
  - `drawer_notes jsonb` and `bag_notes jsonb`: `{"1000": 2, "500": 1, "100": 3, "50": 5, "20": 2}`. Keys only from 1000, 500, 100, 50, 20; whole numbers 0–999.
  - `bag_target numeric(10,2)`: the bag's fixed amount at the time of the count, copied from the setting so later changes don't rewrite history.
  - New kind `bag_check`: an admin's own count of the bag (bag notes only).
- **`record_cash_count(p_kind text, p_drawer_notes jsonb, p_bag_notes jsonb)`** replaces the two-number version. It validates the notes, works out `income` (drawer total) and `change_bag` (bag total), copies `bag_target`, and keeps today's step rules, the advisory lock, the 5-minute double-close guard and the slip queueing.
- **Opening count:** the bag only. The drawer starts each session at ฿0, because each close rolls the drawer money out. (My call; see open questions.)
- **Setting (admins, on the Cash page):** the bag amount (default ฿2,200), the coin margin (default ฿100) and the small-notes warning level (default ฿1,000), stored in `app_settings`.
- **Refills:** admin refill records stop. Swapping notes in the bag doesn't change its total; changing the total is a change of the bag amount setting. Old refill rows still show on past days.
- **Old days** (records with no notes) are shown with today's combined logic. Only days counted by note use the new checks.

### Checks (admin Cash page)
- **Bag:** counted bag − `bag_target`. Shown as "Bag ฿2,200, matches" or "Bag ฿300 short" / "฿200 over". No coin margin: the bag holds notes only (my call).
- **Drawer, per session:** expected = cash sales (by paid time) − cash refunds (by refund time) − drawer expenses (by entry time), coin buys included. Counted = drawer notes total. A difference smaller than the coin margin shows as "Within coin margin (฿20 over)"; anything larger is short or over as today.
- **Admin bag count:** an admin counts the bag by note, any time. If it's short, the page shows the gap and lists every staff bag count since the last admin count that claimed the full amount, with who counted and when. It replaces the "Your count of the bag" box on a close.
- **Small notes:** the bag's latest mix is shown, with the total of 100s, 50s and 20s. Below the warning level: "Bag has only ฿600 in small notes. Time to change it."
- **Coin buys:** "Coins bought today: ฿200" on that session. Coin buys stay in the drawer check but are left out of expense totals elsewhere (the money is still in the shop).
- **Refunds:** every refund of a paid order is listed on its session with order number, amount, reason and who did it.

### Closing loopholes
- **Bag raided and hidden by a typed total:** the separate bag check, the note mix, and the admin bag count.
- **Refunding a paid cash order and keeping the cash:** staff must give a reason to cancel a paid order (`cancel_order` refuses a blank reason for non-admins); every refund shows on the Cash page.
- **Coin buys logged as expenses:** a fixed "Coins" name pinned first in the expense suggestions; the app recognises it by that exact name (case ignored).

### Count cash page (staff, matches mockup v1)
- **Route and access:** `/count-cash`, in the sidebar under Money, with a soft red dot when a count is due (today's 18:15 / 21:45 rule). Anyone who can use the POS sees it, admins included. It uses the existing `cash_next_step` / `record_cash_count` access (`can_use('pos')`), and it isn't a page staff permissions can switch off. The POS top-bar cash button is removed.
- **Layout:** title from the step ("Opening count", "Close the morning", "Close the evening"), one hint line, a Drawer / Change bag switch with each total, the box with a stack per note (count, value, − button), the row of notes to drag from, "Coins aren't counted.", the running total and the main button ("Next: change bag", then "Save count"). The opening count shows the bag only.
- **Dragging:** pointer events, so touch and mouse work alike. Dragging a note into the box adds one; holding it there adds again after 550 ms, then faster down to every 90 ms, with a "+N" badge by the finger and a tiny vibration where the phone supports it. Tapping a note in the row also adds one, so the page works without dragging (and with a keyboard).
- **After saving:** "Evening count saved. The slip is printing. Roll the drawer money with it." with both totals and who counted, and "Back to orders".
- **Both sessions done:** "Both sessions are counted today."
- **Errors:** the database's message in a toast, as today; the counts stay on screen so nothing is lost.
- **Note colours:** softened Thai note colours (1000 brown, 500 purple, 100 red, 50 blue, 20 green). No images of real banknotes.

### Admin Cash page
The approved Cash page layout stays. Each session row gains a second answer (bag) beside the drawer answer, and the session sheet gains the note mixes, coin buys, refunds with reasons, and the admin bag count. **This change gets its own mockup for Damian's approval before it's built** (his rule: builds match approved mockups).

## Answers to the builder check (my calls unless marked)
- **Migrations:** production is still at `20261206075558`; the cash-control and slip migrations are not live. If this ships with the 20 Dec release, edit those migrations in place (one clean schema, re-run the rehearsal); if after, write a new migration that replaces `record_cash_count` and widens the `cash_records` checks for `bag_check` rows. No overload for the old two-number call: no live app has ever called it.
- **Admin Cash page:** in scope, as its own phase, blocked until its mockup is approved. The database, the checks in `cashLogic.js` and the Count cash page can be built first.
- **Coin buys left out of:** the Daily expenses totals and the Dashboard expense figures. Only a "Coins" expense paid from the drawer (`paid_by = cash_drawer`) counts as a coin buy.
- **Admin bag count:** admins only, from the Cash page. Its window runs from the previous admin bag count (any result) to now. It prints no slip and doesn't change `cash_next_step`.
- **Staff saves never block or warn** on a bag mismatch (blind). The opening bag is checked against the bag amount too, shown to admins only.
- **Bag amount changes** apply from the next count; earlier counts keep the amount copied onto them.
- **Reason required** only when a non-admin cancels a **paid** order. The POS cancel dialog asks for a reason in that case; unpaid cancels stay as they are.

## Left to the builder
- Component split, query keys, test layout.
- Exact copy for errors, within the product's voice.
- How old rows and new rows meet on the same day if the release lands mid-day (it won't: release is at 22:00 Sunday).

## Damian's answers (2026-12-13)
- **Timing:** build it now, before the 20 Dec release. So the unreleased cash-control and slip migrations are edited in place, and the rehearsal is re-run on production data.
- **Drawer at opening:** empty; everything is rolled at 21:30. The opening count is the bag only.

## Additions (2026-12-13, after the admin mockup was approved)

### Refund photo (Damian's rule)
- **Who:** every staff refund of a paid order, cash or QR, needs a photo (the cash handed back, or a screenshot of the transfer) **and** a reason. Admins give a reason only, as before. Unpaid cancels need neither.
- **Where it's kept:** a private bucket `refund-photos`, not `order-proofs` (that folder is public and emptied 20 minutes after an order closes). POS accounts can upload; only admins can view. Path `<order id>/<random>.jpg`; `orders.refund_photo_path` names it.
- **How long:** 60 days, then deleted by the existing purge job (Damian's answer).
- **Database:** `cancel_order(p_order_id, p_reason, p_photo_path)` refuses a staff refund of a paid order without both; the path must be in the order's folder.
- **POS:** the refund confirm on all three screens asks for the reason and a photo (camera first), shrunk like delivery proofs, then confirms.
- **Admin Cash page (proposed addition to the approved mockup):** each refund line in Today and in the session sheet gets a small "Photo" link that opens the picture.

### Cancel ticket for the kitchen (Damian's rule)
- When an order whose kitchen ticket **has printed** is cancelled or refunded, the kitchen printer prints a cancel ticket:
  - **ORDER CANCEL** in the biggest type;
  - order number; table (dine-in) or customer name;
  - ordered: date and time; submitted by;
  - cancelled by, and when.
- **If the kitchen ticket hasn't printed yet** (still waiting at the bridge), it is stopped instead and no cancel ticket prints: the kitchen never saw the order. (My call.)
- **If the kitchen ticket never printed** (failed), nothing prints.
- **How:** a new table `cancel_tickets`, like `cash_slips`, so a bridge that hasn't been updated ignores it rather than misprinting it as an order. The bridge (branch `feat/cash-slips`, not yet on the laptop) gets `printCancelTicket` beside `printCashSlip`. No npm changes. Until the laptop is updated, cancels simply print nothing, as today.
- Applies to both staff and admin cancels and refunds.

### Changes after Damian's phone test (2026-12-13)
- No drag and drop: tap a note to add one, hold it to keep adding (Damian). The stacks were broken on phones (each note's `relative` class beat `absolute`); now positioned inline.
- A count of ฿0 can be saved (Damian: the morning drawer often starts at 0). Admin bag counts too.
- A close is refused as a repeat only when its notes match the last close's within 5 minutes; then it answers as saved. Different notes are the next close however soon (the old 5-minute refusal blocked a quick evening close).
- Cancel ticket, delivery: the customer's name, else the address, else "Delivery" (Damian). Takeaway: the name, else "Takeaway". Dine-in: the table.
- The refund's reason, who refunded it, and (admins only) the photo show in the order's details on Order history (Damian), not on the Cash page.
