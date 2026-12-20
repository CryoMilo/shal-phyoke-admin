# Shared items: one switch takes every dish that uses it off the menu

Approved by Damian, 2026-12-20 ("Let's go with your plan"). Short design.

## Why
Several dishes use the same thing the kitchen can run out of. When the fried dough sticks run out, three dishes have to be switched off one by one today (and back on later). The same goes for drumsticks and the giant fried chicken.

- Dough stick (အီကြာကွေး): Burmese fried dough, Doughstick with Chickpea, Fried dough (Topping).
- Drumsticks (ကြက်ပေါင်): Fried drumsticks, Peanut Oil Rice + fried drumstick, Phat Tee (2 x Fried Drumsticks).

## Goals
- A **shared item** has one In stock / Out switch. While it is out, every dish that uses it can't be ordered: in the POS, in topping choices, in sets, and on Messenger (Pillow).
- A dish's own Available switch keeps working. A dish can be ordered only if its own switch is on **and** every shared item it uses is in stock. Turning a shared item back on never turns on a dish someone switched off by hand.
- Staff and admins (whoever can use the Menu page today) can switch shared items.

## Non-goals
- No counts. "12 drumsticks left" that goes down with each sale was option B; Damian chose on/off (A). Counts can come later.
- No automatic switching (by time or by sales).

## Approaches
- **A. On/off shared items (chosen).** One switch, dishes follow. Nothing to keep accurate.
- B. A remaining count per shared item, taken off by each sale (Phat Tee takes 2), dishes off at 0, back on refund. Accurate only if every sale goes through the POS and someone counts each morning. Not now.
- (Rejected) A trigger that flips each dish's own switch. Turning the shared item back on would also turn on dishes that were off for another reason.

## Design
- **Menu page:** a "Shared items" card under the Night menu card. Each row: Burmese name, English name, how many dishes use it, and its switch. An out row says "Out" and lists the dishes it takes off. "+ Add shared item".
- **Shared item sheet** (tap a row): Burmese and English name, the switch, "Used by" (the dishes, add or remove), Delete.
- **Dish page:** a "Uses" row opens a picker of shared items. The Available card says when the dish is held off by a shared item.
- **Menu list and POS:** a dish held off shows "Out: <shared item>" where "Sold out" shows today, dimmed, and can't be added. A topping held off leaves the topping choices. A set option held off leaves that set step; a set with a step that has nothing left reads out, as it does today.
- **Pillow:** a dish held off by a shared item gets Damian's line, one per shared item:
  `{item}လေးမရတော့ပါဘူးရှင့်`
  `{shared_item}လေးကုန်သွားလို့ပါ`
  ({item}: the dishes asked for, joined with ၊). If the order has other dishes, the usual "change it or keep the rest?" question follows. English draft: "Sorry, {item} isn't available / We've run out of {shared_item}".

## Builder's calls (Claude's, Damian can change)
- Data: `shared_items` (names, in_stock, updated_at, updated_by) and `menu_item_shared_items` (menu item ↔ shared item). Same policies as menu_items: shop accounts read, menu managers write.
- "Held off" is worked out when the menu is read (the app's menu query and Pillow's `dishes()`), not stored on the dish.
- Mockup first (impeccable), then a plan, then the build on a branch off `develop`; production with Damian's go in closed hours.
