# Pillow's messages (after the cleanup, 2026-12-24)

Pillow is the Shal Phyoke Page's **Automated Order Taking Assistant**, not an AI. Customers order in the Order App;
Pillow greets, keeps them posted, and pings the admins in Telegram. Source: `supabase/functions/messenger/lines.ts`
(customer lines) and `index.ts` (Telegram). Design: `2026-12-24-pillow-cleanup-design.md`.

## Messenger: to the customer

| When | What Pillow sends |
|---|---|
| First message in 12 h (Pillow on, inside its hours) | `မင်္ဂလာပါရှင့် ဒီမှာ မီနူးကြည့်ပြီး မှာလို့ရပါတယ်ရှင့်` with the **မီနူးကြည့်ပြီး မှာမယ်** button (or the greeting picture card) |
| Right after that first greeting | the follow-up messages that are on, in order (Settings › Pillow › Follow-up messages; none unless you add some) |
| A message 3 min or more after the first greeting | `မီနူးကနေ မှာရင် ပိုမြန်ပါတယ်ရှင့် နှိပ်ပြီး မှာပေးပါရှင့်` with the button (once; nothing else until 12 h pass) |
| A message sooner than 3 min, or after the second greeting | nothing |
| A message in Thai | nothing (admins get a Telegram ping) |
| Outside Pillow's hours, or Pillow switched off | nothing (status messages below still go) |
| Request approved | `Order အတည်ပြုပြီးပါပြီ၊ App မှာ ငွေလွှဲ slip လေးတင်ပေးပါ` |
| Remind on a paying request | `Order လေး ငွေလွှဲဖို့ စောင့်နေပါတယ်၊ App မှာ slip လေးတင်ပေးပါ` |
| KPay chosen | `KPay နဲ့ ဆက်လုပ်ပေးပါမယ်ရှင့် admin က ဒီမှာ ပြန်ဖြေပေးပါမယ်ရှင့်` (then an admin takes over in Messenger) |
| Paid (order placed) | `Order လေးတင်ထားပါပြီ / မိနစ် ၃၀ အတွင်းအမြန်ဆုံးပို့ပေးပါတယ် 🙏🏼 /  / အော်ဒါအခြေအနေလေးကို အောက်က link မှာစောင့်ကြည့်လို့ရပါတယ်`, then the tracking link |
| Shop cancels, with a reason | `ဆောရီးပါ ဒီ order ကို ဖျက်လိုက်ရပါတယ်ရှင့်` + the reason |
| Shop cancels, no reason | `ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူးရှင့်` |
| No answer in time (auto-cancel) | `အခု order လက်မခံနိုင်လို့ တောင်းပန်ပါတယ်` |
| Not paid in 30 min | `မိနစ် ၃၀ အတွင်း ငွေမရောက်လို့ order ပျက်သွားပါပြီ` |
| **Ready** (takeaway and pickup only) | `လာယူလို့ရပါပြီ` |
| **Out for delivery** | `လာပို့နေပါပြီရှင့်`, plus the ride link on the next line when there is one |
| **Proof photo** saved (or replaced) | the photo alone, no text |
| Delivered | `ပို့ခဲ့ပါပြီရှင့်`, then `ကျေးဇူးပါရှင့် အရသာအဆင်မပြေတာ လိုအပ်တာရှိရင် ပြောပေးပါအုံးရှင့် 🙏🏼` |
| Delivered, hands-free order, the customer's first order ever (since 2026-12-26) | then `ကျွန်မက Shal Phyoke ရဲ့ Automated Order Taking Assistant Pillow ပါ ဒီနေ့ order လေး အဆင်ပြေရဲ့လား` with **👍 အဆင်ပြေတယ်** / **👎 အဆင်မပြေဘူး** |
| 👍 | `ကျေးဇူးပါရှင့် 🙏🏼` |
| 👎 | `ကျေးဇူးပါရှင့် 🙏🏼 အဆင်ပြေရင် အကြံပြုချက်လေး ရေးပေးသွားပါဦးရှင့်` (no Telegram note: admins read it in Messenger) |

Ready, Out for delivery, the photo and Delivered go to any order whose customer is on Messenger (Pillow's orders or
not), even when Pillow is switched off. Delivered exists only for delivery orders.

## Telegram: to the shop (notifications only)

| When | Group | Message | Button |
|---|---|---|---|
| New request, stock needs no count and the fee is known | Admins | `🆕 New request · <name>` / `<dish> ×<qty>` lines / `Delivery · <place> · ฿<fee>` or `Pickup` / `Total ฿<total>` | **Approve** |
| New request, otherwise | Admins | `🆕 New request · <name>` | none |
| New request with a possible old customer (2026-12-24) | Admins | `🆕 New request · <name>` / `🔗 Possible match · <name> (<address>)` | none; the details and **Approve** come once an admin picks Link or New customer in the POS |
| Stock count needed | Staff | `🔢 Stock count needed · <dish> (<n>), … · <name>` | none (count in the POS) |
| Count not done in time | Admins | `🔢 Stock count not done · <name>` | none |
| Waiting long | Admins | `⏰ Waiting <n> min to approve · <name>` / `⏰ Waiting <n> min to check the slip · <name>` | none |
| Customer tapped remind | Admins | `⏰ Customer is waiting · <name>` | none |
| Slip uploaded | Admins | the slip photo, caption `🧾 Slip to check · <name> · ฿<total>` | **✅ Paid** |
| KPay chosen | Admins | `💬 KPay: send the kyat amount in Messenger · <name>` | none |
| Customer wrote in Thai | Admins | `💬 Wrote in Thai · <name>` | none |
| The POS order could not be made | Admins | `⚠️ Could not create order: <error>` | none |

Buttons count only from the Admins group and do exactly what the POS Approve / Confirm payment does (Paid places the
order and prints). After a tap the button goes and the message gains `👍 Approved by <name>` / `✅ Paid by <name>`, or
`Already handled` when the request had already moved on. `Decide the match in the POS` when a possible match is still open.

Gone: every chat-ordering line (Gemini, add-ons, voice, sticker, hand-overs, menu links), and the Telegram approved,
paid, cancelled, expired, wait-5-more, add-on, 👎 and over-stock notices, `/stock` and the count buttons.
