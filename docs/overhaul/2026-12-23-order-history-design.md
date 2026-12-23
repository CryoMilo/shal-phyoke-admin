# Order App · My orders (order again)

Approved by Damian 2026-12-23 (mockup: claude.ai artifact "Order App · My orders mockup").

## Why
Regulars order the same food again. One tap should rebuild the cart instead of picking every dish again.

## What
- **Entry:** a clock button next to Coupons on Home, shown only when the customer has a past order.
- **My orders:** the last 20 orders from this Messenger account, app and Pillow chat orders, placed or delivered, not cancelled. Newest first. Each card shows the order number, date and time (Bangkok), Deliver or Pickup, up to 3 dishes then "+ N more", the total, and **Order again**. A dish that can't be ordered today is greyed out with a short tag.
- **Order again:** puts the order's dishes in the cart at today's prices, then opens the cart. With dishes already in the cart, it first asks: Replace / Add to it / Cancel.
- **Left out, with a toast naming them:** dishes sold out, switched off, archived, hidden for this part of the day, or a combo whose choices no longer exist. Add-ons that are gone are dropped (also named). Quantities are cut to what stock allows.
- **Grouped dishes:** the order stores the exact kind, so the same kind comes back. A sold-out kind is left out; no swap to another kind.
- Only while the app takes orders (the same rule as the + buttons); otherwise the cards can be read and the button is off.

## Approaches
1. **Rebuild from the saved order's lines** (`bot_orders.items`, the same shape as the cart, minus the dishes the shop marked sold out at the time): exact, includes add-ons, choices and notes. Chosen.
2. Rebuild from the POS order lines (`order_lines`): also covers POS orders, but combos and add-ons are stored differently and would need mapping. Not chosen: Damian picked app and Pillow orders only.

## How
- New `order_page_history(p_token)`: security definer, anon-callable like the other order page functions. Returns the last 20 orders as `{id, order_number, at, fulfilment, total, lines[]}`, never another chat's orders.
- The Order App works out what can come back using the menu it already has (`reorderLines`), so availability uses the same rules as the menu.
