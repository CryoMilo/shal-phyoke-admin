# POS New Order screen redesign (Phase 4, project 4, page 1)

Status: agreed with Damian in the brainstorm on 2026-12-08 (mockups `pos-phone-v2`, `pos-popups`); he chose approach A and said to start building. Branch `feat/phase4-pos-order-screen` from `develop`. The old screen is described in `docs/overhaul/legacy-ui.md` and kept at tag `legacy-ui-2026-12-08`.

## Why

On desktop the current layout works well. On phones it's poor: the order panel sits under the whole menu, so staff scroll past every dish to check out. The discount and delivery-fee boxes are too small to tap, order type shows twice, and the pop-ups are old centred modals. Delivery is mostly done by admins but its customer fields crowd the menu for everyone.

## Goals

- **Desktop (1024px and up):** keep the layout Damian approved in his reference screenshot. Menu on the left, "Current order" panel on the right, restyled with the UI kit.
- **Phones and tablets (below 1024px):**
  - the menu fills the screen, with a yellow cart bar fixed at the bottom ("[count] View order · ฿total"), clear of the home bar;
  - tapping the bar opens the order sheet: the same order panel, in a full-height bottom sheet (a centred panel at 768px and up, as the UI kit `Sheet` does);
  - Process order, Save to draft and Clear are fixed at the bottom of the sheet.
- **Order type:** one control, above the categories. Dine in and Takeaway for everyone; Delivery only for admins (`isAdmin`). Dine in is a visible choice, not a hidden default.
- **Delivery fields:** the "Deliver to" block (saved-customer search, then Name (required), Phone, Building, Address as separate fields) moves from the menu into the order panel, shown only for Delivery.
- **Takeaway:** the optional customer name moves into the order panel too.
- **Discount and Delivery fee:** full-width rows (at least 48px) showing the amount. Tapping one opens a large amount box in place (numeric keyboard). There are no quick-amount buttons (Claude's call: no guessed amounts). Delivery fee shows only for Delivery.
- **Table:** a full-width "Table" row. Tapping opens a 5-column grid of tables 1–20 in place (48px buttons); picking one closes it and shows "Table N". There's no Table row for Delivery.
- **Payment:** Unpaid / Cash / QR as a segmented control. Cash or QR opens the payment view, as today's `PaymentModal` does.
- **Order notes and kitchen clock:** order notes as a field, and the kitchen waiting-time clock as today.
- **Menu cards:** show the Burmese name, English name and price, plus a count badge when that dish is in the cart. Sold-out dishes are dimmed with "Sold out", not a red stamp. Category chips have no coloured dots, and the selected one is brown (secondary). The night-menu badge stays (read-only).
- **No pop-up on top of a pop-up.** On phones, the item note and payment views replace the order sheet's content, with "‹ Back to order" at the top. Saving or going back returns to the cart in the same sheet. On desktop the order panel is not a pop-up, so note and payment open as the UI kit's centred panels.
- **Other pop-ups:**
  - the add-on picker opens over the menu as a normal sheet: No add-on or extras with prices, a large quantity stepper, "Add · ฿price";
  - Drafts opens as a normal sheet: each row shows table or customer, item count, time, note, amount and Delete; tapping a row loads it.
- **Kept as is:** every existing function on this screen. Copy order, Split (on a line with quantity over 1), item notes with toppings, taste levels, quick notes, the per-item Takeaway toggle and a custom note, Sync menu, Drafts, the version-check guard on Process, and Clear.

## Non-goals

- **Pre-orders:** dropped for now. Damian may add them later as the no-database "first line of the notes in Burmese" version.
- **Other tabs:** Active Orders and History keep their current look until their own sessions. The shared `common/PaymentModal` stays for Active Orders.
- **No backend changes:** no database, `print_jobs`, print-bridge or `printerService` changes. Order creation (`processOrder` in `src/pages/Orders.jsx`, `submitOrder`, `buildOrderPayload`) and `orderStore` stay as they are.
- **Desktop layout:** no change beyond restyling.

## Anti-goals

- Staff losing any current function on this screen.
- An order going out differently than before (the same payload, the same ticket).
- Tiny tap targets: every control is at least 40px tall, and amount and table rows at least 48px.

## Approaches

- **A. Split the screen into parts and rebuild (chosen).** A menu part, one order panel used both in the desktop column and in the phone sheet, and the note, payment, add-on and drafts views as their own parts on the UI kit. More work now, but each part is testable, there's one panel instead of two, and pre-orders or delivery changes can slot in later.
- **B. Restyle in place.** Keep the 973-line `NewOrderTab.jsx` and wrap its panel in a sheet. Faster, but switching views inside one sheet gets awkward in one file, and the phone and desktop panels drift apart.

## The parts (left to the builder within these lines)

- **Files:** everything under `src/components/orders/new/` (menu, order panel, views, pure helpers). `NewOrderTab.jsx` becomes the composer.
- **Pure logic in `.js` files, with node tests:**
  - categories and filtered items, including the night filter and Combos;
  - which order types a role sees;
  - the cart count;
  - the change due.
- **Sheet views:** the sheet's footer buttons submit the view's form via the `form` attribute, so the UI kit `Sheet` is used as it is.
- **Breakpoint:** the split at 1024px uses `DESKTOP` from `src/hooks/useMediaQuery.js`.
- **Old modals:** `ItemNoteModal`, `AddonSelectionModal` and `TableSelectionModal` are removed once nothing imports them. Their logic (extras, taste profiles, quick notes, per-item takeaway) is carried over unchanged.
- **Page wrapper:** `src/pages/Orders.jsx` keeps its tabs and `processOrder`. Its tab row uses the UI kit `Segmented`, and its extra page padding goes (the app shell already pads).

## Constraints

- No emoji, no red text, lucide icons. Use the theme tokens and UI kit parts (`Button`, `Segmented`, `ChoiceTile`, `Field`/`MoneyInput`, `Sheet`, `Money`).
- Safe areas: the cart bar and sheet footers sit above `env(safe-area-inset-bottom)`.
- Delivery is admin-only in the UI. The server rules are unchanged.
- Damian checks the screens by hand. No Playwright or screenshot tests.
