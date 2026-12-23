# Pillow's messages: Messenger and Telegram

Every line Pillow sends, as of 2026-12-24. Production runs Pillow in **page mode** (customers order in the Order App), so the list is split into **Live** (sent now) and **Dormant** (only sent if Pillow goes back to chat ordering).

The customer lines live in `supabase/functions/messenger/lines.ts`. "draft" marks lines waiting for your OK; "real" lines are the admins' own words. Customer lines are always sent in Burmese.

---

## 1. Messenger, live

### Greeting (a customer messages the Page)
| When | Line |
|---|---|
| First message | `မင်္ဂလာပါရှင့် ဒီမှာ မီနူးကြည့်ပြီး မှာလို့ရပါတယ်ရှင့်` (draft) + button `မီနူးကြည့်ပြီး မှာမယ်` → opens the Order App. With a greeting picture switched on, the same line and button come as one card with the picture. |
| Second greeting | `မီနူးကနေ မှာရင် ပိုမြန်ပါတယ်ရှင့် နှိပ်ပြီး မှာပေးပါရှင့်` (draft) + the same button |
| After that | Nothing (Pillow stays quiet) |

### Before anything else
| When | What happens |
|---|---|
| Pillow switched off, an admin replied recently, the shop has taken the chat over, or outside Pillow's hours with no order going | Silent |
| Customer writes in Thai | Customer: `ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်` (real) · Telegram: `Needs a person (thai)` |
| Voice message | `မင်္ဂလာပါရှင့် ကျွန်မက Shal Phyoke မှာ order လက်ခံပေးနေတဲ့ AI Pillow ပါ အသံကို လူတွေလို နားမထောင်နိုင်လို့ တောင်းပန်ပါတယ်ရှင့် စာလေးနဲ့ ရိုက်ပေးပါနော်` (draft) |
| Only a sticker, no order going | Customer: `ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်` · Telegram: `Needs a person (media)` |
| A note after paying | `ဟုတ်ကဲ့ရှင့်` (the note goes to the admins) |

### An Order App request (driven from Order requests in the POS)
| When | Line |
|---|---|
| Shop taps Approve | `Order အတည်ပြုပြီးပါပြီ၊ App မှာ ငွေလွှဲ slip လေးတင်ပေးပါ` |
| Shop taps Remind | `Order လေး ငွေလွှဲဖို့ စောင့်နေပါတယ်၊ App မှာ slip လေးတင်ပေးပါ` (draft) |
| Customer picks KPay | `KPay နဲ့ ဆက်လုပ်ပေးပါမယ်ရှင့် admin က ဒီမှာ ပြန်ဖြေပေးပါမယ်ရှင့်` (draft) |
| Shop cancels with a reason | `ဆောရီးပါ ဒီ order ကို ဖျက်လိုက်ရပါတယ်ရှင့်` (draft) + the reason on the next line |
| Shop cancels, no reason | `ဆောရီးပါ ဒီ order ကို အခုလက်ခံပေးလို့ မရသေးပါဘူးရှင့်` (draft) |
| Nobody answered the request in time | `အခု order လက်မခံနိုင်လို့ တောင်းပန်ပါတယ်` (draft) |
| No payment within 30 minutes | `မိနစ် ၃၀ အတွင်း ငွေမရောက်လို့ order ပျက်သွားပါပြီ` (draft) |
| Shop taps Paid (order placed) | `Order လေးတင်ထားပါပြီ` / `မိနစ် ၃၀ အတွင်းအမြန်ဆုံးပို့ပေးပါတယ် 🙏🏼` / `အော်ဒါအခြေအနေလေးကို အောက်က link မှာစောင့်ကြည့်လို့ရပါတယ်` (real, last line draft), then the tracking link as its own message |

### After delivery (any Pillow order, or any delivery order from a Messenger customer)
| Step | Line |
|---|---|
| 1 | `ပို့ခဲ့ပါပြီရှင့်` (real) |
| 2 | The delivery photo, if one was taken |
| 3 | `ကျေးဇူးပါရှင့် အရသာအဆင်မပြေတာ လိုအပ်တာရှိရင် ပြောပေးပါအုံးရှင့် 🙏🏼` (real) |
| 4, only if Pillow handled it with no person | `ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် ဒီနေ့ order လေး အဆင်ပြေရဲ့လားရှင့်` (draft) with buttons `👍 အဆင်ပြေတယ်` / `👎 အဆင်မပြေဘူး` |
| They tap 👍 | `ကျေးဇူးပါရှင့် 🙏🏼` (real) |
| They tap 👎 | `ခဏလေးနော် ပြန်ဖြေပေးပါမယ်ရှင့်` · Telegram: `👎 <name> order #<no> အဆင်မပြေဘူးလို့ ပြောပါတယ်` |

---

## 2. Telegram, live

Each note goes to the group its kind is set to (Admins or Staff). `<name>` is the customer's Messenger name, or "A Messenger customer".

| When | Message |
|---|---|
| New Order App request | `🆕 New order request · <name> · ฿<total> · <what it needs>` / `Open Order requests in the POS.` |
| The request needs a stock count | `Stock check: <dish> (<needed>), …` |
| Customer chose to wait longer | `⏳ Customer chose to wait 5 more minutes · <name> · <stage>` |
| Customer tapped "waiting" in the App | `⏰ Customer is waiting · <stage> · <name>` |
| Request waiting too long | `Order request waiting to approve · <n> min · <name>` or `Payment waiting to check · <n> min · <name>` |
| Stock count not answered | `Stock check passed to admins · <name>: count it in Order requests` |
| Approved | `👍 Approved (<who>) · <name> · ฿<total>` |
| Slip uploaded (photo) | `🧾 Slip to check · <name> · ฿<total> (stamp coupon −฿<n>)` / `⚠️ Over stock: <dishes>. Check before tapping Paid.` (only if over) / `Confirm payment in the POS (Order requests).` |
| Customer chose KPay | `[KPay] <name> is paying by KPay: send the MMK amount in the chat (Order page)` + the order summary |
| Paid, order placed | `✅ Paid, order <no> (<who>) · <name>` |
| Order joins an earlier one | `[add-on] combine into #<no>` |
| Cancelled | `❌ Cancelled (<who>) · <name>: <reason>` |
| No payment in 30 min | `Expired: no payment in 30 minutes · <name>` |
| The order couldn't be created | `Could not create the order: <error>` (Admins) |
| Pillow needs a person | `Needs a person (<reason>) · order <no>` / `<name> wrote: <text>`. A cancel after paying reads `💸 Refund needed: cancel after paying` instead. |
| Customer 👎 after delivery | `👎 <name> order #<no> အဆင်မပြေဘူးလို့ ပြောပါတယ်` |
| `/stock` in a group | `Stock counts (? = not counted). Tap one to set it.` (or `Nothing is set up for stock checks.`) |
| Tap a dish | `How many <dish> left? (0 = sold out, - = not counted)` |
| Reply with a number | `Set: <n> left` or `Not counted now` |

---

## 3. Messenger, dormant (chat ordering)

These are only sent if Pillow's mode goes back to chat ordering, or for a chat order that was already paid before the switch.

| Purpose | Line |
|---|---|
| Asking what to order | `ဟုတ်ကဲ့ပါရှင့်၊ ဘာသုံးဆောင်မလဲရှင့်` (real) |
| Delivery or pickup? | `ပို့ပေးရမလား ဆိုင်မှာ လာယူမလားရှင့်` |
| Where to? | `ဘယ်ကိုပို့ပေးရမလဲရှင့်` (real) |
| Checking stock | `ခဏလေးနော် ရှိမရှိ စစ်ပေးပါမယ်ရှင့်` (real) |
| Checking the fee | `ခဏလေးနော် ပို့ခ ကြည့်ပေးပါမယ်ရှင့်` (real) |
| Price | `<dish> <price> ပါရှင့်` |
| Fee | `<place> ကို ပို့ခ <fee> ပါရှင့်` (draft) |
| Add-ons | `<dish>မှာ ဘာထည့်ဦးမလဲရှင့်` + list + `ဘာမှမထည့်ပါဘူး` (draft) |
| Not served now | `<dish>က ညနေ ၆ အထိပဲ ရတာပါရှင့်` (real) / `<dish>က ညနေ ၆ နာရီကစပြီး ရတာပါရှင့်` (draft) |
| Menu link | `မနက် 9:30 ကနေ ညနေ ၆:၀၀ နာရီအထိရတဲ့ Menu လေးပါ` (real) / the night version (draft) + link |
| Address changed? | `လိပ်စာပြောင်းထားတာလားရှင့်` with `ဟုတ်ကဲ့ ပြောင်းပြီ` / `ဒီတစ်ခါပဲ` |
| AI note before paying | `အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်` / `Pillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်` / `ငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်` |
| Pay | `ဟုတ်ကဲ့ Order လေးစစ်ကြည့်ပြီးမှန်ရင်လွှဲလို့ရပါပြီ` / `လွှဲပြီးရင် slip လေးပို့ပေးပါရှင့်🙏🏼` / `Payment Slip လေး confirm ဖြစ်မှ order တင်ပေးတာမို့လို့ပါရှင့်🙏🏼` (real) |
| Where to pay | `<bank> <number> (<name>) ကို လွှဲပေးပါရှင့်`; KPay adds `ကျပ်ငွေ ပမာဏကို admin က ပြောပေးပါမယ်ရှင့်` |
| Slip received | `Slip လေး ရပါပြီရှင့် ခဏလေး စစ်ပေးပါမယ်` (real) |
| Wrong amount | `Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်` / `ဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်` (draft) |
| Waiting | `ခဏလေးနော်ရှင့်` (real) |
| Cash on delivery asked | `Deli ကို bolt နဲ့ ပို့ပေးပါတယ်ရှင့် COD မရသေးပါဘူးရှင့်` (real) / `ဟုတ်ကဲ့ COD နဲ့ တင်ပေးပါမယ်ရှင့်` (draft) |
| Customer cancels | `ဟုတ်ကဲ့ order လေး ဖျက်လိုက်ပါပြီရှင့်` |
| How long? | `မိနစ် 30 လောက်ကြာပါမယ်ရှင့်` + tracking link |
| Order status asked | `ချက်ပေးနေပါပြီရှင့် ခဏလေးစောင့်ပေးပါနော်` / `ပြင်ဆင်ပြီးပါပြီ ပို့ပေးပါတော့မယ်ရှင့်` / `လာပို့နေပါပြီရှင့်` (drafts) + link |
| Opening hours | `ဆိုင်ဖွင့်ချိန် မနက် 9:30AM မှ ည 10:00PM အထိပါရှင့်` / `အော်ဒါကို ည 9:30PM အထိ လက်ခံပါတယ်ရှင့်` / `Sunday တိုင်း ဆိုင်ပိတ်ပါတယ်` |
| Who are you? | `ကျွန်မက Shal Phyoke ရဲ့ AI assistant Pillow ပါရှင့် လိုအပ်တာ ပြောပေးပါနော်` (draft) |
| Customer is exchanging an item (Telegram) | `<name> ဘတ်လာလဲနေပါတယ်` |

Never sent anywhere: `ခဏစောင့်ပေးပါရှင့် admin က ဒီမှာ ဆက်ကူညီပေးပါမယ်ရှင့်` (`pageTimeout`). It can be deleted.

## 4. Telegram, dormant (chat ordering)

| When | Message and buttons |
|---|---|
| Stock check | `Stock check` / `<dish>` / `For <name>. Do we still have it?` · ✅ Yes / ❌ No |
| Delivery fee | `Delivery fee?` / `<address>` / `<name>: <dishes>` / `Tap a fee, or reply to this message with the price.` · ฿20 / ฿29 |
| Cash on delivery | `[COD] <name>` + summary + `Tap Place to put it on the POS.` · ✅ Place (COD) / ❌ Cancel |
| Slip | `Payment slip from <name>` + summary + `Tap Paid once the money is in.` |
| Slip while changing the order | `A payment slip came in while <name> was changing the order. Please check the chat.` |
| KPay | `[KPay] <name> is paying by KPay: send the MMK amount in the chat` + summary |
| No QR picture | `Pillow has no QR picture (<path>) to send. Please send this customer a way to pay by hand.` |
| Cancel reason | `Why is this order cancelled? Reply here, <who>.` → `Is this the cancellation reason? "<text>"` · Yes / No / No Reason |
| Stock count result | `✅ Enough (<who>)` / `❌ None left, set to 0 (<who>)` / `<n> left (<who>)` |
