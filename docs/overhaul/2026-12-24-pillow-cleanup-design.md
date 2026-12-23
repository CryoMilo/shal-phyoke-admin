# Pillow cleanup and Telegram pings: design

Agreed with Damian on 2026-12-24. Pillow is no longer an AI: customers order in the Order App (page mode, live since 2026-12-21). This change removes everything left over from chat ordering, adds order-status messages in Messenger, and cuts Telegram down to short notifications.

## Why
- The chat-ordering (Gemini) code, its settings and its lines are dead weight: production runs page mode only.
- Pillow should keep customers updated about their order the way a person would, and describe itself as an automated assistant, not an AI.
- Telegram exists only because the POS, a web app, can't buzz a phone. Today one Order App order posts up to 7 messages with summaries and photos; admins only need a ping when someone has to act.

## Goals
1. Delete chat ordering: the code, the Messenger and Telegram lines, and the AI-era settings.
2. Messenger: a delayed second greeting, no reply in Thai, and new Ready / Out for delivery / proof photo messages.
3. Telegram: one short line per event that needs action; Approve and ✅ Paid buttons in the two places Damian chose.

## Non-goals and anti-goals
- No new channel for notifications (no web push from the POS). Telegram stays.
- No picture cards in Telegram (considered and dropped: Burmese text rendering risk, and details aren't wanted).
- No "Open" buttons on Telegram pings.
- The Order App flow and its Messenger lines (approved, remind, KPay, cancelled, timed out, expired, placed + tracking link) are unchanged apart from what this doc says.
- Never mute a status message because an admin is chatting: Pillow isn't an AI any more, so it doesn't need to keep out of the way.

## Messenger, after the change

| When | Message |
|---|---|
| First message (within Pillow's hours) | Greeting and menu button, or the greeting picture card. Unchanged. |
| A message **3 minutes or more** after the first greeting | The second greeting and button. Messages sooner than that get nothing (customers often send two or three at once). |
| Any later message (within 12 h) | Nothing. Unchanged. |
| Message in Thai | Nothing to the customer. Telegram Admins: `💬 Wrote in Thai · <name>`. |
| Outside Pillow's hours | No greeting (my call: the Order App can't take orders then). Status messages still go. |
| Order App request steps | Unchanged. |
| Order marked **Ready** | Takeaway or pickup: `လာယူလို့ရပါပြီ`. Delivery or dine-in: nothing. |
| Order marked **Out for delivery** | `လာပို့နေပါပြီရှင့်`, plus the Bolt ride link on the next line when there is one. |
| Proof photo uploaded | The photo alone, no text, as soon as it is uploaded (no longer tied to delivered). |
| Delivered | `ပို့ခဲ့ပါပြီရှင့်`, then the thanks line, then (hands-free orders only) the feedback question. The photo step leaves this sequence. |
| Feedback question | `ကျွန်မက Shal Phyoke ရဲ့ Automated Order Taking Assistant Pillow ပါ ဒီနေ့ order လေး အဆင်ပြေရဲ့လား` (draft: no ရှင့်, per the copy rule) with the same 👍 / 👎 buttons. |
| 👍 | `ကျေးဇူးပါရှင့် 🙏🏼` (unchanged) |
| 👎 | `ကျေးဇူးပါရှင့် 🙏🏼 အဆင်ပြေရင် အကြံပြုချက်လေး ရေးပေးသွားပါဦးရှင့်` (Damian's words). **No Telegram note.** |

**Who gets the status messages (Ready, Out for delivery, photo, delivered):** an order Pillow placed, or any order (every type, not only delivery) whose customer has a Messenger id. This widens today's rule in `messenger_should_notify`, which covers delivery orders only.

**Silence:** the "admin replied recently" and "shop took the chat over" silences are removed. The only deliberate hand-over left is KPay: after it, Pillow still sends status messages, and nothing else changes. "Pillow switched off" keeps muting greetings; status messages already go when Pillow is off (as delivered does today).

**Removed from Messenger:** the voice-message, sticker and note-after-paying replies; the hand-over reply line; every chat-ordering line (prices, fees, add-ons, menu links, hours, who-am-I, pay, slip, wrong amount, COD, cancel, ETA, order status replies, address check); the unused `pageTimeout` line.

## Telegram, after the change

One line each; no summaries; no "Open" buttons.

| Event | Group | Message | Button |
|---|---|---|---|
| New request, stock needs no count **and** delivery fee is known (pickup, or one of our places) | Admins | `🆕 New request · <name>`, then each dish `<name> ×<qty>`, then `Delivery · <place> · ฿<fee>` or `Pickup`, then `Total ฿<total>` | **Approve** |
| New request that needs a count or a fee | Admins | `🆕 New request · <name>` | – |
| Stock count needed | **Staff** | `🔢 Stock count needed · <dish> (<n>), … · <name>` | – |
| Stock count not done in time (the clock passes it to admins) | Admins | `🔢 Stock count not done · <name>` | – |
| Waiting too long to approve or to check the slip | Admins | `⏰ Waiting <n> min to approve · <name>` / `⏰ Waiting <n> min to check the slip · <name>` | – |
| Customer tapped "waiting" in the App | Admins | `⏰ Customer is waiting · <name>` | – |
| Slip uploaded | Admins | The slip photo, caption `🧾 Slip to check · <name> · ฿<total>` | **✅ Paid** |
| KPay chosen | Admins | `💬 KPay: send the kyat amount in Messenger · <name>` | – |
| Wrote in Thai | Admins | `💬 Wrote in Thai · <name>` | – |
| Order could not be created | Admins | `⚠️ Could not create order: <error>` | – |

**Removed:** approved, paid, cancelled, expired, "waiting 5 more minutes", add-on, the 👎 note, the over-stock line on the slip, the `/stock` command and its replies, and every chat-ordering message (stock and fee questions, COD, slip caption, cancel-reason flow, no-QR, KPay summary).

**Buttons (Damian approved these calls):**
- Only taps from the Admins group count; taps from anywhere else are ignored.
- A tap does exactly what the POS button does (Order requests › Approve, or Paid): same checks, same Messenger line to the customer, Paid places the order and prints the ticket. The name recorded is the Telegram user's first name.
- After a tap the button is removed and a line is added: `👍 Approved by <name>` or `✅ Paid by <name>`.
- If the request has already moved on (handled in the POS, cancelled, expired), the tap changes nothing and the line reads `Already handled`.

## Settings removed (Settings › Pillow)
Gemini key, Personality, Shop notes, Menu links, Gemini use (tokens and cost), and the chat numbers: Chats answered, Replies sent, Handed to you and Handed to you by reason. The stored values in `app_settings.pillow` are left in place (harmless) unless the builder finds a reason to clear them.

## Constraints
- Print-bridge: Paid from Telegram creates the order through the same path as the POS, so print jobs are unchanged. Check the bridge only if `print_jobs` is touched (it should not be).
- Production: one migration (status and photo events to Pillow, the wider notify rule), deploy `messenger`, and a POS deploy for the settings page. After 22:00 Mon–Sat or Sunday, with Damian's go.
- New Burmese lines are drafts; Damian's own lines (👎, Out for delivery, Ready) are used exactly as given.

## Approaches considered
- **Telegram A, short pings only when someone must act (chosen).** Smallest change; every buzz means "go do something".
- B, A plus one self-updating message per order: a log in the group, but more code and confusing scroll order. Not chosen.
- C, a rendered picture card per order: works and costs almost nothing in load, but Burmese text rendering is a risk, it's slower, can't be searched, and Damian doesn't need the details. Not chosen.
- Messenger: changing the existing page-mode code and the delivered trigger was the only sensible way; nothing else was considered.

## Left to the builder
- How status and photo events reach Pillow (extend the existing delivered trigger and `/event` route is the expected path), where the ride link and proof photo live, and sending a Messenger photo by URL.
- The exact Telegram callback format for Approve and Paid, and reusing the POS route logic rather than copying it.
- Which files and tests disappear with chat ordering (`bot.ts`, `decide`, `cases.json`, the Gemini calls, chat steps in `index.ts` and `flow.ts`) and cleaning `lines.ts` to the lines above.
