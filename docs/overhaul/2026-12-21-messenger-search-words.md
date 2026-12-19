# Messenger bot: search words from real chats (proposal)

From 100 real orders (29 Nov – 19 Dec 2026, `exports/messenger-100-orders.json`). Each order's right answer is the shop's "📦 ORDER DETAILS" receipt.

**Today:** only 111 of 277 ordered dishes (40%) were typed the way the menu names them. 71 of 72 dishes have no search words (aliases).

## Proposed search words (needs Damian's OK before they go into `menu_items.aliases`)

| Menu dish | Times missed | What customers typed |
|---|---|---|
| ဖက်တီး (ကြက်) | 22 | ဖက်တီးထမင်း ကြက်ကြော်, ဖက်တီထမင်း, Faty rice chicken |
| မုန့်ဟင်းခါး (ပွဲသေး) | 18 | မုန့်ဟင်းခါး, မုန့်ဟင်းခါးအလွတ်, မုန့ဟင်းခါး, မုန့်ဟင်းခါ |
| ရှမ်းခေါက်ဆွဲ (အသုပ်) | 16 | ရှမ်း, ရှမ်းသုပ်, ရှမ်းခေါက်, ရှမ်းခေါက်ဆွဲ အသုပ် |
| ဖက်တီး (ကြက်ပေါင် 2တုံး) | 14 | ဖက်တီးထမင်း ကြက်ပေါင်, ကြက်ပေါင်နဲ့, giant ကြက်ပေါင်, ကြက်ပေါက်လုံး |
| အရမ်းစပ် ထမင်း | 10 | အရမ်းစပ်ထမင်း, အရမ်းစပ် |
| ဖက်တီး (ဝက်ကြော်) | 8 | ဖက်တီးထမင်း ဝက်သားကြော်, ဝက်ကြော်နဲ့ |
| ဇလုံ(ခရမ်းချဉ်သီး) | 7 | ဇလုံထမင်း ခရမ်းချဉ်, ဇလုံထမင်းခရမ်းချဉ်သီး |
| တို့ဖူးနွေး | 6 | တိုဖူးနွေး, တို့ဟူးနွေး, တိုးဖူးနွေး |
| Shal Phyoke မုန့်ဟင်းခါး | 4 | ရှယ်ဖြုတ်မုန့်ဟင်းခါး, Shal pyoke moke hinn gar |
| ဆီစမ်း ကြက်ပေါင် | 4 | ထမင်းဆီဆမ်း ကြက်ပေါင်, ထမင်းဆီဆမ်းကြက်ပေါင်ကြော် |
| နန်းကြီးသုပ် | 3 | နန်းကြီး, နန်းကြီးသုတ် |
| စမူဆာကြော် | 3 | စမူစာ |
| ဘူသီးကြော် | 3 | ဘူးသီးကြော်, ဘူးသီး |
| ထမင်းသုပ် (အစပ်) | 3 | ထမင်းသုပ် အစပ်, ထမင်းသုတ် ချဉ်ငံစပ် |
| ဇလုံ(ချဉ်ပေါင်) | 3 | ဇလုံထမင်း ချဉ်ပေါင်အနှစ်နဲ့ |
| အီကြာကွေး | – | အီကြာ |

## Things search words can't fix

1. **"ဖက်တီးထမင်း" on its own** is used for all three versions (chicken, 2 drumsticks, pork). Chicken is the most common. Should the bot assume chicken, or always ask?
2. **Pointing at a photo** (13 of 100): "ဒီ set", "ဒါလေး 2 set", "အာ့လေး". Customers reply to a menu picture. The bot needs to see photos, and the sets need their contents in the menu text (customers also say "၉၉ တစ်ဆက်" or list what's in the set).
3. **Mohinga with add-ons** (4 of 100): "မုန့်ဟင်းခါး ပဲကြော် ငါးဖယ် အိုးဘဲဥ ၂ ပွဲ". The add-ons are separate lines on the receipt, so the bot has to split them out.
4. **"The usual" / same address as before** (rare: 1). This needs the customer's past orders.
5. **Menu typos found:** `ဘူသီးကြော်` should probably be `ဘူးသီးကြော်`, and its English name is "Ground". `ထမင်းဆီဆမ်း` has the English name "Peanut oil ric".

## Files (all in gitignored `exports/`)

- `messenger-examples.json`: 13 orders for the prompt. Links and payer names are masked; addresses still need masking by hand.
- `messenger-test-set.json`: 87 hold-out orders. The prompt never sees them; each prompt change gets scored on them (paid Gemini key only).
