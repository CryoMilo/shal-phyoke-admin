# Pillow after the slip: design (approved by Damian, 2026-12-21)

## Why

First live evening (2026-12-20): after the slip, Pillow answered every message with "One moment please" and nobody was told. A change of order went nowhere. Replies stuck in English after a "Hello". Gemini's free model was overloaded twice and every chat was handed over.

## What Damian decided

1. **Burmese only.** Every reply is in Burmese, greetings included. Thai is still handed over at once.
2. **After the slip, until the order is delivered**, each customer message is one of:
   - **More items:** Pillow takes it as a normal new order (summary, AI line, QR, slip).
   - **A note for the food** ("no greens, no chilli") or **delivery instructions** ("call me downstairs"): Pillow replies `ဟုတ်ကဲ့ရှင့်`, and the Admins group gets the customer's name, the order number (or "waiting for Paid") and their words.
   - **Anything else** (swap a dish, cancel, complaint, where is it): handed to a person, as handovers work today.
3. **Take over button** next to Paid on the slip message in Telegram. Pillow goes quiet on that chat until that order is delivered (not the 30 minutes a typed reply gives). The slip message shows who took over.
4. **AI line before paying**, at the end of the summary, before the QR, word for word:

   ```
   အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်

   Pillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်
   ငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်
   ```

   This replaces the earlier rule "only reveal it's AI at the end".

5. **Delivered for everyone bound to Messenger** (added 2026-12-21): when a delivery order is marked Delivered and its customer has a Messenger ID, send the Delivered message (and photo, thanks) even if Pillow is switched off and even if Pillow didn't take the order. Delivery orders only. Meta allows this only within 24 hours of the customer's last message; outside it the message is skipped.

## Interview, 2026-12-21 (Damian's answers)

6. **Cancel after paying** and **a slip that doesn't match the amount** are handovers, each with its own note to Admins.
7. **Sold out after paying** is not Pillow's: the kitchen tells Admins, who take over.
8. **A half order expires** after 1 hour of customer silence: the next message starts a new conversation. *(My calls: only drafts still being built or waiting for payment expire; a paid one, or one waiting on an admin's stock or fee answer, never does.)*
9. **No hand-back button** for now. **No pausing orders** when the kitchen is busy.
10. **"How long?"** is always `မိနစ် 30 လောက်ကြာပါမယ်ရှင့်`. *(My call: after Paid, the tracking link goes with it.)*
11. **A different address** from a Messenger-bound customer (not word for word: the same building or known place counts as a match): Pillow asks `လိပ်စာပြောင်းထားတာလားရှင့်` with quick replies `ဟုတ်ကဲ့ ပြောင်းပြီ` / `ဒီတစ်ခါပဲ`. Changed → the customer's saved address is updated; this time only → only this order. Typed answers are read too.
12. **Two slips for one order** are fine: the second goes to Admins on the same order with its own buttons.
13. **❗ Wrong amount** button on the slip message: Pillow sends a set line (no amount) and goes quiet on the chat like Take over. Draft copy: `Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်` / `ဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်`.
14. **Wrong or missing item after delivery** is a complaint: hand over at once, with the order number in the Admins note.

## My calls (Damian agreed: "Solid take")

- More items while the first order still waits for Paid ride with it like add-ons do today: same address, no second fee. Today that only works once the first order is placed.
- The note goes to Admins (the Pillow bot is not in the Staff group yet; `PILLOW_STAFF_CHAT_ID` stays the switch for that).
- "One moment please" (`waiting`) is said once per wait, never repeated.
- Gemini busy (503) or timed out: retry once after a short pause; still failing, ask the lighter model (`gemini-3.5-flash-lite`) once; only then hand over. Timeout cut from 30 s so a customer never waits over a minute.
- A paid Gemini key lifts the free limits and stops Google training on chats, but overload can still happen, so the retry is needed either way.

## Approaches

- **Chosen: a new Gemini intent "note"** (food note or delivery instruction) next to "order". The code routes it: note → `ဟုတ်ကဲ့ရှင့်` + Telegram; order → order path; other intents after the slip → handover. One reading per message, as today.
- Keyword rules for notes (no chilli, call me): rejected, misses free wording and Burmese spellings.
- Holding notes inside the draft to print on the ticket: rejected for now; Damian wants them in the Admins group, a person adds them in the POS.

## Constraints

- Gemini never handles amounts (unchanged). Bot copy rules: no ။, no addressing the customer, lines end with ရှင့် (Damian's own AI line above is kept as he wrote it).
- Take over needs to be remembered per order until delivery: one column on `bot_orders` (migration, local stack first; production only with Damian's go, after 22:00 Mon–Sat or Sunday).
- Telegram taps are accepted only from the Admins group (unchanged).
