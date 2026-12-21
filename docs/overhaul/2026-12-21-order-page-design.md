# Order page in Messenger: design

Date: 2026-12-21. Status: written after Damian approved the mockup (`docs/overhaul/mockups/2026-12-21-order-page.html`). Not built.

## Why

Pillow reads free-text orders with Gemini. It works, but customers type dishes a hundred ways (only 40% match the menu wording), photos and pointing need admins, and Gemini costs money and makes mistakes on reading. Damian wants customers to order from a page instead: they pick dishes from the real menu, so nothing needs reading. Pillow becomes plain code: it greets the customer and hands them a button. Admins still answer stock, fee and slip questions with one tap in Telegram, as they do today.

Success: about half of Messenger orders go through the page. Messenger only for now.

## Goals

- A mobile-first order page opened from Pillow's button inside Messenger, in Burmese and English.
- The customer picks dishes (with the add-on pop-up), says where it goes, waits for the shop's checks, pays, uploads the slip and adds a special request, all in the page.
- Telegram gets the same questions and buttons admins already know. The POS order, the ticket, the tracking link and the Delivered message work exactly as they do for Pillow orders now.
- A stamp card (1 stamp per ฿100, page orders only) to pull customers to the page.

## Non-goals

- No change to the tracking page (`/track`), the POS, print-bridge or the ticket layout.
- No online payment gateway or automatic slip checking (paid Thai slip-check services are a later idea).
- No other channels (LINE, website) yet.
- No dish photos in the menu or the pop-up. Only Damian's collection images on Home (Popular plus one per category).
- KPay is not paid in the page.

## Anti-goals (a failure even if it works)

- A customer pays and the shop can't make the food: stock is always checked before the Pay screen.
- A wrong amount: the page and the AI never compute money on their own. The total comes from the server, from the menu prices and the fee.
- Customers feel watched or chased: Pillow sends the button at most twice, then stays quiet for 12 hours.
- A second, different look for the shop: the page uses the day palette and Montserrat + Noto Sans Myanmar, like the mockup.

## Constraints

- Production changes only after 22:00 Mon–Sat or any time Sunday (Bangkok), with Damian's explicit go. Migrations are tested on the local stack first. No paid Supabase branches.
- Never trust `user_metadata`. The customer is never signed in.
- Do not touch `print_jobs` columns or the printer service: orders go into the POS through the existing `bot_place_order` path, which already prints.
- Bot copy rules: never address the customer as အမ/ညီမ/အကို/ကို or by name, no ။, lines end with ရှင့်.
- The page must work in Messenger's in-app browser (iOS and Android), on slow mobile data.
- Supabase egress: menu reads are small JSON; the only images are the collection images (resized, cached for a year, lazy-loaded).

## Approaches

| | How | Trade-off |
|---|---|---|
| A. Inside the admin app | A public route in the existing app, like `/track`. | One deploy, but the customer page ships the admin bundle's weight and shares its release timing. |
| **B. Same repo, its own small site (chosen)** | A second Vite entry (like `track.html`) built into its own Netlify site with its own domain. Reads through token-locked database functions, actions through a new edge function that reuses Pillow's code. | A second Netlify site to set up, but a tiny bundle, its own domain, and the shared code (menu, prices, Telegram, order placing) stays in one place. |
| C. A separate repo | A fresh project. | Duplicates menu, price and Telegram code; drifts from the POS. |

Damian picked B.

## Parts

1. **Part 1 (this design's build):** menu, dish pop-up, cart, nearby places + saved places + pickup, waiting checks, pay + slip, special request, placed, closed. New places by typing only. Pillow keeps Gemini until part 1 is live.
2. **Part 2:** Mapbox search, GPS location and multiple saved places per customer.
3. **Part 3:** stamp card (counting, the card on Home and Placed, the reward). Reward details are Damian's to decide later. Until then the mockup's card (10 stamps, ฿69 OFF, the real paper card) is the target.

Part 1 should still draw the stamp strip and the Placed card from real numbers if part 3 lands first; otherwise they are hidden until part 3.

## The screens (as approved in the mockup)

1. **Home:** navbar with the logo centred on the line, open status, stamp strip, Popular picture, a card per category (title left, collection image right, the category colour fading toward the text). Night shows the night categories in the same look and day colours.
2. **Category list:** dishes line by line (Burmese name, small English name, price, round + button). A dish with choices says "Add-ons ›" and opens the pop-up; the button shows the count. "3 left" and "Sold out today" tags.
3. **Dish pop-up (no images):** pinned name, English and base price, and a close button. Groups with STEP tags and status chips (Required / Done / 3 of 4). Free sides come ticked and can be unticked (struck through). Add-ons +฿. A Note group with this customer's usual dish notes as chips. Quantity stepper. The add button is disabled and says what is missing ("Pick a curry") until required steps are chosen; then it shows the full price × quantity.
4. **Cart:** lines with their choices and notes, food total, delivery "next step". **Continue quietly starts the stock check.** After a sold-out answer the customer comes back here with that dish greyed and struck through and a short line why.
5. **Delivery or pickup:** Deliver / Pick up. Saved places (with fee or "Admin sets fee"), then **Nearby · we deliver** preset buttons with their set fee, then New place (part 1: type it; part 2: Mapbox search and GPS).
6. **Waiting for the shop:** a bag icon with ripple rings, no countdown, no dish names. One line per check with a spinner: "Checking stock" and, only for places off the nearby list, "Working out the delivery fee". Both lines show together here even though stock was asked at the cart.
7. **Pay:** PromptPay / TrueMoney tabs, QR, the exact amount, Upload slip, "Paying with KPay? Continue in chat". Under them the order details drawn as the real kitchen ticket (the print-bridge layout: header, Order No "after payment", Table: Delivery, phone, address, `Qty Item Total`, `1x` column, `+ extras`, `> note`, Subtotal, Delivery fee, TOTAL, Payment, footer) lying on the page with torn edges and a shadow. Pickup also gets "Pay at the shop", which skips this screen.
8. **Special request:** fixed ticks from Settings (Add cutlery, No soup), this customer's recent general notes as chips, free text. All of it goes into the POS order's General notes. Send puts the order in.
9. **Placed:** check seal, "Order တင်ပြီးပါပြီ / about 30 minutes", the stamp card (the real paper card redrawn, tilted, with a deep shadow; this order's new stamps press in one after another), the order line, Track.
10. **Closed:** outside Pillow's hours. The menu stays readable; ordering is off.

## The workflows

**Same start**
1. The customer messages the Page during Pillow's hours. Pillow greets them and sends the menu button (a Messenger button that opens the page with a private link). Outside hours Pillow stays silent and the page shows Closed.
2. If they type instead of using the page: the first message gets the button; one more message gets the button with stamp-card wording; after that no button for 12 hours and their messages go to an admin (handover). Typed orders are handed to an admin.
3. In the page: categories → dishes → pop-ups → cart.
4. **Continue on the cart:** the server saves the draft and sends the existing Telegram stock question (✅ Yes / ❌ No per dish that needs a check). The customer sees nothing.
5. Deliver or Pick up.

**In-house delivery (a saved or nearby place with a set fee)**
6. No fee question. The waiting screen shows the stock line only. If stock is already answered, the waiting screen is skipped.
7. Pay: scan the QR, upload the slip. KPay → "continue in chat": the page closes the flow, Pillow tells the chat an admin will help, admins are notified (handover).
8. Special request → Send.
9. Telegram gets the slip with ✅ Paid / 🙋 Take over / ❗ Wrong amount (the after-slip flow already live). **Paid:** `bot_place_order` creates the POS order with General notes, the ticket prints, stamps are added, the page shows Placed, Pillow sends the about-30-minutes line and the tracking link.
10. Any employee takes the trip. Pillow sends Delivered when it is marked delivered. No handed-over message.

**Bolt delivery (any place off the nearby list)**
6. The existing fee question goes to Telegram (฿20 / ฿29 buttons, or reply with a price). The waiting screen shows both lines.
7–9. Same as in-house, with that fee in the total.
10. Staff book Bolt; Pillow sends the handed-over status message, then Delivered.

**Pickup**
6. Fee is 0. The waiting screen shows the stock line only (skipped if already answered).
7. **Pay first:** same as in-house from Pay onward. No trip, no Delivered message; the order closes when collected.
8. **Pay at the shop:** Pay is skipped. Special request → Send. Admins get the existing ✅ Place (COD) button; it creates the order, prints, and Pillow confirms. Payment at the counter.

**Off the normal path**
- Sold out on the waiting screen → back to the cart with that dish greyed; the customer removes or swaps it, goes through place again; only a newly added dish that needs a check is asked again.
- No answer to a check within 2 minutes of the waiting screen showing → the page says an admin will continue in Messenger, and the chat is handed over.
- Sold out after paying → an admin takes over (existing Take over).
- Day dishes already in a cart after 18:00 still go through.
- The customer closes the page and comes back with the same link: the page reopens at the draft's step.

## Stock counts (Damian, 2026-12-21)

Today a stock-check dish (`menu_items.requires_stock_check`) is only yes/no, and ❌ No switches it off for everyone. Part 1 adds a remaining count.

- **Where the count lives:** on the shared item if the dish has one (`shared_items`, e.g. Ei Kyar Kway feeds Pal Ei Kyar and the Ei Kyar Kway topping), otherwise on the menu item itself. Each dish–shared-item link gets a **uses** number (default 1; some dishes use 2), set on the shared item's page in Settings. A dish linked to several shared items is limited by the tightest one.
- **Blank = unknown** (the default, and every morning: the count clears at closing, like the daily cleanups reset `in_stock`). Unknown → the stock question goes to Telegram as today.
- **The Telegram stock question** asks about the shared item (or dish) with the total needed, e.g. "Ei Kyar Kway: 4 needed (2 Pal Ei Kyar, 1 topping ×2)". Buttons: ✅ Yes (enough; count stays blank) / ❌ No (count 0) / a number button for each amount below what was asked, up to about 6; above that staff reply to the message with a number, like the fee reply.
- **A known count:** no question. The page shows "3 left", caps the + button and the pop-up's quantity, and shows "Sold out today" at 0. The POS menu shows the count too.
- **Every order lowers it:** POS and page alike, by quantity × uses, when the order is created; a cancelled order puts it back.
- **The hold:** when staff type a number for a customer, that count is held for that customer for **5 minutes**: no one else can order dishes that draw on it, on the page or the POS (POS shows "On hold"). The Pay screen tells the customer: "… ကို 14:35 အထိ ချန်ထားပေးပါတယ်ရှင့် · Kept for you until 14:35" (a clock time, no countdown). Paying ends the hold (the count drops by what they bought; the rest is free again). Removing the dish, cancelling or a handover ends it too. After 5 minutes it lapses; if they then pay and it's gone, an admin takes over as today.
- **Back in the cart:** a line asking for more than the count is capped to it with a short note; the customer keeps it or removes it.
- **Changing a count any time:** `/stock` in the Admins group lists every counted item with its count (`Ei Kyar Kway · 3`, `ဖက်တီးထမင်း · ?`); tap one, Pillow asks "How many left?", staff reply with a number (`0` = sold out, `-` = back to unknown). Staff can also type it on the POS menu / shared item page.
- **Accepted gap:** two customers can see the same last one at once; whoever pays second gets an admin.

## How it fits the existing code

- **The draft is Pillow's `bot_orders` row.** Its statuses already match the page: `collecting` (cart), `stock_wait`, `fee_wait`, `pay_wait`, `slip_wait`, `placed`, `handover`. The page creates and moves the same draft, so the Telegram callbacks in `supabase/functions/messenger/index.ts` (`s:` stock, `f:` fee, `p:` Paid, `t:` Take over, `w:` Wrong amount, `c:` COD) keep working unchanged. A new column says where the draft came from (`source = 'page'`) so stamps and the "typed vs page" count can tell them apart.
- **Two checks at once.** Today Pillow runs stock, then fee. For page drafts both questions go out independently (stock at cart Continue, fee when the place is chosen), and the draft reaches `pay_wait` when both are answered.
- **Nearby places** are the `FEES` list in `supabase/functions/messenger/shop.ts`. The page shows them as preset buttons with exact names, so no fuzzy matching is needed for page orders. Moving the list into Settings is a later change.
- **Prices** come from the menu (`menu_items`, combo steps, extras) on the server; the page shows them but the server recomputes the total when saving each step. The ticket drawing on Pay uses the server's lines.
- **Reads:** token-locked `security definer` functions for the anon client, like `get_order_status` for `/track`: the menu for now (day/night, stock tags), the draft by link token, this customer's recent notes (a locked copy of `note_suggestions`), saved places.
- **Actions:** a new edge function (or new routes on `messenger`) that checks the link token and runs the step: save cart, set place, upload slip, set notes, KPay handover. It reuses the Telegram and placing code from `messenger`.
- **Link:** a private random token per chat (32 chars like the tracking token), tied to the Messenger PSID, expiring. The customer's identity is the PSID, through `customers.messenger_psid` when linked.
- **Waiting:** the page polls the draft every few seconds while on the waiting and placed-pending screens. No Realtime.
- **Site:** a second Vite entry (like `track.html` and the `trackPage` plugin in `vite.config.js`) built to its own Netlify site and domain. The order page has its own small i18n file (my/en) like `src/track/i18n.js`.
- **Photos:** resize collection images in the browser on upload (~600 px WebP), one-year cache, lazy loading. Re-shrink existing menu photos while there.

## Calls I made (Damian to check)

1. Stamps are added when the admin taps Paid; for pay-at-shop pickup, when the order is completed.
2. Pay-at-shop pickup still needs the one-tap ✅ Place (COD) before printing, since no money is held.
3. After Send, the page waits on the slip check and shows Placed when the admin taps Paid (it shows "checking your payment" meanwhile).
4. If the stock answer comes in while the customer is still choosing a place, its line shows done; with a nearby place or pickup and stock already confirmed, the waiting screen is skipped.
5. The 2-minute limit starts when the waiting screen shows, for both checks together.
6. Nearby preset buttons use Pillow's current `FEES` list in part 1.
7. **A typed draft and a page draft:** opening the page takes over an open typed draft that is still `collecting` (its items are dropped; the page starts clean). A draft past `collecting` keeps going in chat and the page shows "your order is already in progress in chat". A page order while an earlier order is still open is a new, separate order (no add-on combining in part 1).
8. **Both checks at once:** page drafts get two flags, stock done and fee done, and reach `pay_wait` when both are set. The `s:` and `f:` callbacks (and the typed fee reply) accept a page draft that is waiting on that check whatever its status. Typed drafts keep today's guards, so Pillow's live flow does not change for them. Tests cover both kinds.
9. **A "No" stock answer:** the count goes to 0, so every dish drawing on it shows sold out. The draft keeps the line marked sold out (instead of deleting it) so the cart can show it greyed; the customer removes or swaps it.
10. **The 2-minute handover runs on the server** (a pg_cron job every minute looks for page drafts waiting on a check for over 2 minutes since the waiting screen showed), so a closed page still hands over.
11. **The link:** Pillow mints a random 32-character token each time it sends the button, stored with the PSID. It lasts 12 hours and reopens the current draft. A forwarded link works for whoever holds it, the same risk as the tracking link; no names or full phone numbers are shown before the customer enters them.
12. **QR:** the same static PromptPay / TrueMoney images Pillow sends now (`payment_ways`, storage bucket `pillow`), with the exact amount as text. Slips go where Pillow's slips go, so the Telegram slip step is unchanged.
13. **Stamps in part 1:** no stamp schema; the strip and the Placed card are hidden until part 3.
14. **Going live:** the migration is its own production step (after 22:00 or Sunday, Damian's go). A new Pillow setting picks "Gemini reads orders" or "send the order page button"; it stays on Gemini until Damian flips it.

## Left to the builder

- Table and function names, the token format details, the exact polling interval.
- Component structure of the page, CSS organisation, the i18n keys.
- Telegram message wording for page drafts (it may reuse the existing texts with "📱 page" added).
- How the page tells a draft expired (reuse Pillow's 1-hour expiry of half orders).
