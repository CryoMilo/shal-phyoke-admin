# Buying System Design

Approved by Damian 2026-12-29. Mockup: `mockups/2026-12-29-buying-system.html` (picture `.png`, source `.source.jsx.txt`). Where this file and the mockup differ on looks or copy, the mockup wins.

## Why
Staff count four papers one item at a time, every day. The papers are hard to read, so things are not bought, and missed leftovers mean too much is bought. Goal: short lists, only when a vendor's order is coming up, and the app works out what to buy.

## Goals
- Each person counts only their own items, only for the vendor coming up.
- Admins order only after every count is in, from amounts the app worked out.
- What arrives is checked by one person, in turn; what is missing is reported.
- The payment lands in Monthly overheads without typing it twice.
- Something running out can be bought at once (Emergency), and one phone can answer for everyone.

## Non-goals
Recipes, stock value, price history, linking to Makro's app, sending to vendors automatically, any change to Closing stock or the dish stock check. Check-out is never blocked.

## Approaches considered
1. **Bring back the old inventory tables.** They were dropped, never used, and have no rounds or people. No.
2. **Keep the logic in the app, tables open to staff.** Less SQL, but the minute job, volunteering and "ordering is locked" could be got round or run twice. No.
3. **Rounds in the database, the app only draws them (chosen).** Same shape as Closing stock and the stock check: SQL functions decide, one minute job opens rounds, the telegram function speaks.

## Words
- **Vendor**: who we buy from. **Emergency** is a built-in vendor: cannot be deleted, no order days.
- **Round**: one order to one vendor, from counting to paid. States: `counting` → `ready` → `ordered` → `arrived` → `done`.
- **Team**: active employees who are assigned at least one item. **Off today**: an approved whole-day absence or day off for today (`points = 1`). A half day still counts.

## Rules

### Items
- Three names, all required: Burmese, English, Thai. Staff see Burmese, with small English while counting. Search matches all three.
- One vendor and one person per item. Raw and prepared forms of one meat are two **parts** of one item, counted apart and added up.
- Counting kinds: `words` (ကုန် / နည်း / ရှိ), `steps` (ကုန်, 1/2, 1 … target+), `num` (kg or pieces, plus ကုန်).
- **To buy** = keep − left − already on the way, divided by the pack size, rounded up, never below 0. For `words`: the item's usual amount when ကုန် or နည်း, 0 when ရှိ. "target+" counts as the full target.
- On the way = ordered and not checked in yet, until 24 hours after its arrival time. After that it no longer counts, so a forgotten arrival cannot stop buying for ever.

### Counting
- Vendor settings: order days, order time, finish counting by, counting done 0 to 3 days before.
- The count day is the order day minus those days. If the shop is closed that day (opening days in Settings), it moves back to the last open day. So Packaging, ordered on Monday with 1 day before, is counted on Saturday.
- A round opens at 07:00 on the count day, or 2 hours before the finish time if that is earlier.
- The shop speaker plays the stock check sound 2 hours before the finish time and again 30 minutes before, only while someone has not counted.
- Nobody has items for that vendor yet: no round opens. This keeps the system silent until it is set up.
- Admins can start a vendor's count at any time. One round per vendor can be counting or ready.
- After the last count the round is `ready` and Mint tells admins. Until then ordering is locked, also after the deadline. The way out is a count, by a volunteer or an admin.
- Counts can be corrected until the order is placed.

### Volunteering (replaces handover, 2026-12-29)
- Nothing moves by itself. Each line keeps its person; a volunteer is only for this order, never the assignment.
- Volunteering is only for counting. Staff can take someone's uncounted items and give back what they have not done yet. Nobody can take them from a volunteer, unless that volunteer is off or has left.
- Someone off, someone who left, or items nobody has: every staff phone shows a card asking for a volunteer.
- Nobody volunteers: an admin counts it (Count it).

### Buy and Low
- Buy while counting: at least one is on the order, with the name of who asked.
- Low: counted below "Always keep" (or ကုန် / နည်း). It is compared with today's amount to keep, and ends when more of it arrives. Shown on Buying, the waiting page, the order list and Items.

### Ordering
- Vendors you message: see the message, Copy, "I sent it". The message is the vendor's preset text, a blank line, then `name - amount` in the vendor's language, units included.
- Vendors with their own app or shop (Makro, Emergency): a tick list. Unticked items are not ordered and show under "Missed on the last trip" next time.
- Then the arrival day and time.

### Arrivals
- One person checks a whole delivery (Damian, 2026-12-29; replaces everyone checking their own items). Admins choose who takes turns: Buying > Vendors > Who checks arrivals. Nobody else is asked.
- The arrival time only tells staff what is due and what was ordered (My items > Coming deliveries, read only). Nothing starts by itself (Damian, 2026-12-29).
- An admin taps "It's here" on the vendor (`buy_here`). That picks the checker, whoever's last turn was longest ago, and plays the vendor's sound on the shop speaker. A delivery past its time shows as "Due, not here yet" on Buying.
- Each vendor has a sound (Buying > Vendors): a recording in print-bridge, `sounds/<key>_voiceline.mp3`. The keys are `SOUNDS` in `buyingLogic.js` and the list in `delivery-pager-bridge.js`.
- Someone off is passed over, so they come first next time. Off, gone or taken off the list after being picked: the delivery moves to the next person, and that turn was not used.
- Nobody chosen, or none of them here: an admin checks it. Admins always can.
- The checker sees every item in one list, in sections by whose item it is. They tick what came and correct short amounts.
- When every item is checked the round is `arrived`. If anything is missing or short, Mint sends one report. Nothing missing: silent.

### Paying
- Paid or Pay later goes into Overheads › Groceries, in the month of payment (or of the due date), under the vendor's category; the category is made if that month has none. From drawer adds nothing, since it is already in Daily expenses.
- Categories: Makro → Makro, Veg → Vegetables, Myanmar Zayy → Local dry goods, Packaging → Packaging, Emergency → Emergency, Rice noodles → Rice noodles (new). A new vendor uses its own name.

### Emergency
- Only items marked "Can buy in an emergency". Anyone starts it by picking what ran out. The team members who are here must each add or pass.
- Anyone, admins too, may add any item or pass for anyone. Adding someone's item answers for them, and for the person who added it.
- Everyone answered: `ready`, and Mint sends the list. Items can still be added until it is ordered; each later addition sends the new list again. One open emergency order at a time.

### Deleting a vendor
Its items stay, without a vendor, and a red notice on the Vendors page asks for a new one. Not allowed while it has a round that is not done.

## Alerts
| Bot, group | When |
|---|---|
| Mint, Admins | the emergency list is settled |
| Mint, Admins | everyone has counted for a vendor |
| Mint, Admins | something was missing or short on arrival |
| Wobble, Staff | a count is due today; an emergency order opened |

All are templates with their own switch in Settings › Bot alerts. A phone cannot ring while the app is closed, so the Wobble message is what reaches people; it is Claude's addition.

## Access
- Staff read and write only through the functions. They may count only the lines that are theirs in that round, and check only a delivery that is their turn. Emergency answers are open to all staff, by design.
- Vendors, items, assignments, orders and payments: admins only. Roles from `jwt_role()`. Device accounts: no access.

## Differences from the mockup (needed to work)
1. **Pay later** shows a due date, because Overheads needs one.
2. **Share evenly** first asks who counts, with everyone who already counts ticked, because it replaces every assignment shown.
3. **An ordered vendor's page** says who checks the arrival.
4. The notices stay out of the page they open.

## Language
Staff screens are in English and Burmese (`src/i18n/`): `words.js` holds `[English, Burmese]` for each text, `useT()` gives the chosen one. The switch is in the phone's top bar and beside the logo on computers, and is kept on that device. Until someone chooses, staff get Burmese and everyone else English. Other pages get their words later. Item names stay as typed. Browsers often have no Burmese dates, so day and month names are written out.
