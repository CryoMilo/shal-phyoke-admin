# Telegram alerts: design

Status: draft for Damian's approval (2026-12-15).

## Why

Staff can't see app notifications, and admins copy each Bolt link, the customer's name and the ride cost into the LINE group by hand. Pasting the Bolt link into the delivery card should be the only step: the bot tells the staff group, and the customer's status link shows the link as it does now. Admins also want to follow deliveries (with photos) and money events without opening the app.

## Groups

**Shal Phyoke Admins** (the bot's existing group, renamed):
1. Printer down (and back)
2. A delivery order still not out 40 minutes after it was placed
3. Delivery order ready
4. Delivery order out for delivery
5. Delivery photo, as soon as staff upload it (delivered, or handed to the Bolt driver)
6. Refund done by staff (with the refund photo)
7. Payment switched (cash ↔ QR)
8. End of day report
9. The Bolt link message below

**Shal Phyoke** (admins and staff, new; LINE stays for chat):
- The Bolt link message: on add, and again on edit.

## Four bots (Damian, 2026-12-16)

Inspired by emotions-as-characters (original names and looks, not any film's characters). Each is its own BotFather bot with its own picture; Telegram picks name colours, so the picture and voice carry who is talking. A delivery without a Bolt link at that moment counts as in-house.

| Bot | Emotion | Duties | Picture |
|---|---|---|---|
| Latte | Excitement | Bolt link and cost (both groups); ready, out, handed-to-driver photo for Bolt orders | Pale cream cup-shaped body with a foam heart on top and a curl of steam, sparkly eyes, big grin (kept lighter than Cocoa so the two don't blur) |
| Cocoa | Warmth | Ready, out (with who), delivered photo for in-house orders | Round peach bun, rosy cheeks, happy closed eyes, carries a tiffin box |
| Mint | Calm | Staff refunds, payment switched, end of day | Mint pebble with round glasses and a leaf, holds a coin |
| Wobble | Worry | Printer down and back; delivery not out after 40 minutes | Pink jelly with a wavy bottom, wide eyes, sweat drop, clutching a ticket |

## Bolt link message

The delivery card gets a **ride cost** field next to the Bolt link: what the shop pays for the ride. One save sends both.
- The app shows it to everyone. The customer's status link never shows it: `get_order_status` lists its fields one by one, and the cost is not added.
- Saving a link without a cost is refused (my call: the cost is why admins post in LINE today).
- Editing the link or the cost sends an "updated" message. Removing the link sends "cancelled", so nobody waits for that ride (my call).

## Language

Damian's own lines (2026-12-16) set each bot's voice; the rest follow it. Lines are spaced with a blank line between, as he writes them. Source of truth: `supabase/functions/telegram/messages.ts` (its tests hold his exact lines).

- **Latte** (excited, quick): `Rider ခေါ်ပြီးပြီ! 🛵` / `Minzayya Latt အတွက် ဆိုင်ကယ်ခေါ်ထား` / `လိပ်စာ - …` / `฿68 ဘတ်ရှင်းပေးရန်`, with the Bolt link button. Same shape for updated, removed, ready, out and the handed-over photo.
- **Cocoa** (warm, polite, uses the customer's name): ready `Ma Thandar ရဲ့ order ပို့ဖို့ အသင့်ဖြစ်ပါပြီ နော်ခင်ဗျ ✌️` / `လိပ်စာ - … ပါနော်`; delivered photo `Ma Thandar အော်ဒါ အောက်မှာထားခဲ့ပါပြီလေနော်` / `ပို့သူ - Ko Thu ပါနော်` / `Deli ခလေးရှင်းပေးလိုက်ပါဦး နော်`. No "out" alert for in-house orders (too many for one order).
- **Mint** (steady report to the owners, "ဘော့စ်"): refund `Order နံပါတ် #005 ကိုငွေပြန်အမ်းလိုက်ရပါတယ် ဘော့စ်` …; payment switch (staff only) `#002 ကို staff ထဲက တစ်ယောက်` / `QR → Cash ပြောင်းသွားတယ် ဘော့စ်` / `ပြောင်းသွားတဲ့ ဆရာသမား` / who; the day report in the same register.
- **Wobble** (talks to itself when worried): `ဟဲ့ Printer ကအလုပ်လုပ်ရဲ့လား` / `အော်…လုပ်တယ်၊ တော်ပါသေးရဲ့`; printer down and late orders open with `ဟဲ့`.

## Approaches

- **A. The database sends (picked).** Triggers on orders, payment changes and print jobs call one Supabase server function through pg_net, the way photo clean-up already works. Nothing depends on a phone staying online, staff phones never hold the token, and every path that changes an order (sheet, card, undo) is covered once.
- B. The app calls the server function after each action. Misses events when a phone drops, and every screen that changes an order must remember to call it.
- C. Supabase dashboard webhooks. Same as A, but set up by hand outside the migrations, so the local stack and tests can't check it.

## How it works

- **Server function `telegram`** holds one token per bot (`LATTE_TOKEN`, `COCOA_TOKEN`, `MINT_TOKEN`, `WOBBLE_TOKEN`), `ADMIN_CHAT_ID`, `STAFF_CHAT_ID` as secrets, plus a shared secret the database sends (as purge-proofs does). It reads the order itself with the service role, builds the message and calls Telegram. Photos: `order-proofs` is public, so its URL goes to Telegram as is; `refund-photos` is private, so it sends a 10-minute signed URL. Telegram keeps its own copy, so photos stay in the chat after the app deletes them.
- **Send once:** a table `telegram_sent (order_id, kind)` with a unique key, so a repeated trigger or a cron run never sends twice. Edits of the Bolt link are their own kind per change.
- **Timed alerts** (pg_cron, every minute): delivery orders still pending or ready 40 minutes after `created_at`; print jobs waiting over 2 minutes (one alert per outage, "back" when the queue clears).
- **End of day:** 22:15 Bangkok every day (cron), after the shop closes, for that day.
- **Failures** never block the order: the trigger only queues the call; a failed Telegram call is logged in the function's logs.
- No webhook: the bot only sends.

## Setup Damian does

1. In BotFather, `/revoke` the bot's token (it is in the on-hold portal's public website code) and keep the new one private.
2. Rename the old group to Shal Phyoke Admins; create Shal Phyoke. Create Latte, Cocoa, Mint and Wobble in BotFather (the existing bot can become one of them), set their pictures, add all four to Admins and Latte to Shal Phyoke.
3. I fetch both chat IDs, then he sets the secrets (I never handle the token).

## Not in scope

- The customer portal (on hold).
- Replies, buttons or commands to the bot.
- Web push.
- Messages to customers.

## Production

Two migrations (`20261216100000_ride_cost.sql`, `20261216100100_telegram_alerts.sql`) and one server function (`telegram`). Shop-closed window, Damian's go. Until the secrets exist, every alert is skipped quietly, so the migrations can go first.

Setup, in order:
1. **BotFather:** `/revoke` the old bot's token (it is in the on-hold portal's public code). Make four bots, Latte, Cocoa, Mint and Wobble (the old bot can become one of them with `/setname`), and set each picture with `/setuserpic`. Keep the tokens private: never in chat or git.
2. **Groups:** rename the old group to Shal Phyoke Admins and add all four bots. Create Shal Phyoke and add Latte. Send one message in each group.
3. **Chat ids:** open `https://api.telegram.org/bot<Latte's token>/getUpdates` in a browser; each group's `chat.id` is a negative number. (If a group shows nothing, turn Latte's privacy mode off in BotFather with `/setprivacy` and send another message.)
4. **Function secrets** (Damian runs it): `supabase secrets set TELEGRAM_SECRET=<random 32+ characters> LATTE_TOKEN=… COCOA_TOKEN=… MINT_TOKEN=… WOBBLE_TOKEN=… ADMIN_CHAT_ID=… STAFF_CHAT_ID=…`
5. **Vault:** in the SQL editor, `select vault.create_secret('<the same TELEGRAM_SECRET>', 'telegram_secret');` (`project_url` is already there for photo clean-up).
6. **Deploy:** `supabase db push`, then `supabase functions deploy telegram`.
7. **Check:** mark a delivery ready in the app; Cocoa posts in the Admins group within seconds. Function logs show any Telegram error.
