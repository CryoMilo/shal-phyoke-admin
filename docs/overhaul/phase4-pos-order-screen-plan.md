# POS New Order Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the New Order tab as parts (menu, one order panel, sheet views) so that phones get a menu, a cart bar and an order sheet, desktop keeps its split, and every current function stays.

**Architecture:**
- Pure helpers in `src/components/orders/new/newOrderLogic.js` (node tests).
- `MenuPanel` and `OrderPanel` read and write `useOrderStore` as `NewOrderTab` does today.
- The sheet views `NoteForm` and `PaymentForm` are plain forms whose submit buttons live in the UI kit `Sheet` footer, linked via the `form` attribute.
- `AddonSheet` and `DraftsSheet` are ordinary sheets.
- `NewOrderTab` composes them: at `DESKTOP` a 3/5 + 2/5 grid; below, a cart bar and one `Sheet` that switches views.

**Tech Stack:** React 19, Tailwind 4 + DaisyUI 5 (`shal`), UI kit (`src/components/ui`), zustand `orderStore`, TanStack Query hooks, lucide-react, vitest + Testing Library (jsdom per file).

**Spec:** `docs/overhaul/phase4-pos-order-screen-design.md`

## Global Constraints

- **Order creation stays as it is:** `processOrder`/`isProcessing` in `src/pages/Orders.jsx`, `submitOrder`, `buildOrderPayload` and every `orderStore` action and field. No database, `print_jobs`, print-bridge or `printerService` changes.
- **Delivery is admin-only in the UI** (`useAuth().isAdmin`). Dine in, Takeaway and Delivery are one `Segmented` control. There's no Table row for Delivery.
- **Tap targets:** controls at least 40px tall; amount rows, table buttons and the cart bar at least 48px.
- **Style rules:** no emoji, no red text (`text-error` only on the Delete word in drafts, which is the rust tone), lucide icons only.
- **Safe areas:** the cart bar's bottom offset is `calc(12px + env(safe-area-inset-bottom))`. Sheet footers already pad for it.
- **Code layout:** component files export components only, and helpers go in `.js`. jsdom tests start with `// @vitest-environment jsdom`.
- **Old modals:** carry over their logic unchanged, including note parsing and formatting, extras as lines, and `requires_addon`. `common/PaymentModal` stays, because Active Orders uses it.
- **No browser tests:** Damian checks the screens by hand.

## Review Focus

1. **Editing a draft or an Active order loaded into the cart** (`editingOrderId` / `editingDraftId` in the store): the new screen must show the loaded cart, table, type, customer and notes, and Process must still update rather than create. Test in Task 5 (preloaded store state renders and Process calls `processOrder`).
2. **A staff phone whose store still holds `orderType: "delivery"`** from before (persisted): staff can't see Delivery. The screen must fall back to Dine in, as the old effect did on mount. Test in Task 5.
3. **Opening the note view for a line whose dish was later removed from the menu** (no master item): it must open with no extras and still save the note. Test in Task 4.
4. **Cash received less than the total:** show "Amount remaining" in a neutral or warning tone (never red), and still allow Confirm, as today. Test in Task 4.
5. **The cart emptied while the phone sheet is open** (Clear, or the last line removed): the sheet must not show a broken view. Close it, or show the empty cart with Process disabled. Test in Task 5.

---

### Task 1: Pure helpers

**Files:** create `src/components/orders/new/newOrderLogic.js`; test `src/components/orders/new/__tests__/newOrderLogic.test.js`

**Interfaces, produces:**
- `orderTypesFor(isAdmin: boolean) -> Array<{ value, label }>`: `[{ value: "dine_in", label: "Dine in" }, { value: "takeaway", label: "Takeaway" }]`, plus `{ value: "delivery", label: "Delivery" }` when `isAdmin`.
- `menuCategories(allMenuItems, isNightMode) -> string[]`: `"Combos"` first if any combo is visible, then the regular categories in first-seen order. The night filter is `tags.includes("night")`, and regular means `is_regular && !is_combo`. Moved from `NewOrderTab.jsx:194-218`.
- `itemsInCategory(allMenuItems, category, isNightMode) -> item[]`: combos get `isCombo: true`. Moved from `NewOrderTab.jsx:220-237`.
- `cartCount(cart) -> number`: the sum of quantities.
- `qtyByMenuItem(cart) -> Record<menuItemId, number>`.
- `changeDue(total: number, received: string) -> null | { enough: boolean, amount: number }`: `null` when `received === ""`; otherwise `amount = |received - total|`, rounded to 2 decimals.

- [ ] Write tests:
  - staff types are exactly Dine in and Takeaway;
  - admin adds Delivery;
  - night mode hides non-night dishes and combos;
  - Combos comes first only when visible;
  - a category lists only its items;
  - counts and quantities across two lines of the same dish;
  - `changeDue(198, "")` is null;
  - `changeDue(198, "500")` is `{ enough: true, amount: 302 }`;
  - `changeDue(198, "100")` is `{ enough: false, amount: 98 }`.
- [ ] Run `npx vitest run src/components/orders/new`. Expected: FAIL, module missing.
- [ ] Implement.
- [ ] Run again. Expected: PASS.
- [ ] Commit `feat(pos): new order helpers`

### Task 2: MenuPanel and menu cards

**Files:**
- create `src/components/orders/new/MenuPanel.jsx` and `MenuCard.jsx`; test `__tests__/MenuPanel.test.jsx`;
- delete `src/components/orders/MenuItemCard.jsx` once nothing imports it (Task 5).

**Interfaces:**
- Consumes: Task 1 helpers, `isBaseItemAvailable`, `NightMenuBadge`, `Segmented`.
- Produces:
  - `MenuPanel({ allMenuItems, isAdmin, onItem(item), onDrafts(), onSync() })`.
    - It reads `orderType`, `setOrderType`, `cart`, `drafts` and `isNightMode` from `useOrderStore`, and holds `activeCategory` itself (defaulting to the first category, as today).
    - **Top row:** Drafts with a count badge when there are drafts, and a Sync menu icon button (`aria-label="Sync menu"`, lucide `RefreshCw`).
    - **Then:** the order-type `Segmented`; the category chips (selected `bg-secondary text-secondary-content`, others bordered, 40px tall, scrolling sideways) followed by `NightMenuBadge`; then the grid (2 columns below 768px, 3 at 768px, 4 at 1280px).
  - `MenuCard({ item, qty, onClick })`: Burmese name (up to 3 lines), English name, `Money` price (`item.price`), a yellow count badge when `qty > 0`, "Combo" tag for combos. When unavailable it is dimmed with "Sold out" (muted text, not red) and `aria-disabled`, and a tap does nothing.

- [ ] Write tests (mock `useOrderStore` state via `useOrderStore.setState`):
  - staff see two order types and admin three;
  - choosing Takeaway sets `orderType`;
  - a card shows its price and a "2" badge when the cart has two;
  - tapping an available card calls `onItem` with the item;
  - a sold-out card doesn't;
  - Drafts shows the count;
  - Sync calls `onSync`.
- [ ] Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] Commit `feat(pos): menu panel and cards`

### Task 3: OrderPanel

**Files:** create `src/components/orders/new/OrderPanel.jsx`, `CartLine.jsx`, `AmountRow.jsx`, `TablePicker.jsx`, `DeliverTo.jsx`, `OrderActions.jsx`; test `__tests__/OrderPanel.test.jsx`

**Interfaces:**
- Consumes: `useOrderStore` (the same fields and actions as `NewOrderTab` today), `useCustomerSearch`, `generateOrderDetailsText`, `lineTotal`, `WaitingTimeClock`, `Segmented`, `MoneyInput`, `Field`, `Button`, `Money`.
- Produces:
  - `OrderPanel({ onEditNote(line), onPay(method) })`, top to bottom:
    - **Header:** "Current order" and Copy, copying the same text as today, with the "Copied" state.
    - **Cart lines (`CartLine`):** name, `฿unit × qty = ฿line`, the extras names, the note in teal with "Edit note" (or "+ Add note") calling `onEditNote(line)`, Split (`aria-label="Split"`, only when qty > 1), and a stepper (40px, `aria-label`s "Less" and "More"). An empty cart shows "No items yet".
    - **Totals:** Subtotal, then `AmountRow label="Discount"`, then `AmountRow label="Delivery fee"` (delivery only), then Total (large, secondary colour).
    - **`AmountRow({ label, value, onChange })`:** a 48px row showing `฿value`. A tap reveals `MoneyInput` (autofocus) with a Done button. An empty input means 0.
    - **For dine in or takeaway:** `TablePicker` is a 48px "Table" row showing "Table N" or "Choose". A tap reveals a 5-column grid of 1–20 (48px), and picking one sets `tableNumber` and closes it. Picking the selected table again clears it, as the old modal allowed via `selectedTable`.
    - **Takeaway:** a "Customer name (optional)" `Field`.
    - **Delivery: `DeliverTo`.** The old autocomplete logic moves here unchanged (`NewOrderTab.jsx:94-151`), with Name (required), Phone, Building and Address (a textarea) as separate `Field`s and the suggestions list under Name.
    - **Payment** `Segmented`: Unpaid / Cash / QR. Unpaid sets it directly; Cash or QR calls `onPay(method)`.
    - **Order notes** (a textarea `Field`), then `WaitingTimeClock`.
  - `OrderActions({ processOrder, isProcessing, newVersion })`: the Process button ("Process order · ฿total", "Reload to place orders" when `newVersion`, a spinner while processing, disabled by the same rules as today, including the delivery name), then Save to draft and Clear side by side.

- [ ] Write tests:
  - dine-in shows the Table row and no Delivery fee;
  - picking 4 sets `tableNumber` 4;
  - delivery shows Name, Phone, Building and Address and the Delivery fee row, with no Table row;
  - opening Discount and typing 20 sets `discountAmount` 20 and shows ฿20 after Done;
  - Cash calls `onPay("cash")` and Unpaid sets `paymentMethod` "unpaid";
  - "Edit note" calls `onEditNote` with the line;
  - Split shows only at qty 2;
  - Process is disabled for a delivery with no name.
- [ ] Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] Commit `feat(pos): order panel`

### Task 4: Note, payment, add-on and drafts views

**Files:** create `src/components/orders/new/NoteForm.jsx`, `PaymentForm.jsx`, `AddonSheet.jsx`, `DraftsSheet.jsx`; tests `__tests__/views.test.jsx`

**Interfaces:**
- Produces:
  - `NoteForm({ id, item, onSave({ note, extras }) })`: a `<form id={id}>`.
    - **Logic:** the same as `ItemNoteModal.jsx:5-159`. It parses the existing note on mount, and the takeaway, taste, quick-note and custom note round-trip.
    - **Layout:** the name in Burmese with English below; a Takeaway toggle button (`aria-pressed`, lucide `Package`); "Toppings / sides" chips with `+฿price` (`ChoiceTile`); "Taste" rows, each a `Segmented` that can be cleared by tapping the selected level again; "Quick notes" chips; "Other note" `Field`; and a "Clear all" text button.
  - `PaymentForm({ id, amount, method, onMethod, onConfirm })`: a `<form id>` with a Cash/QR `Segmented` and the total in large text.
    - **Cash:** a cash-received `MoneyInput` with Exact, ฿50, ฿100, ฿500 and ฿1000 buttons, and `changeDue` shown as "Change ฿x" (success tone) or "Amount remaining ฿x" (warning tone).
    - **QR:** the `/payment.jpg` image, with "QR image not found" muted text on error.
    - Submit calls `onConfirm()`.
  - `AddonSheet({ item, open, onClose, onConfirm({ note: null, extras, quantity }) })`: a `Sheet` with the same rules as `AddonSelectionModal.jsx:4-64`.
    - "No add-on" only when `!item.requires_addon`, and then it's preselected.
    - Rows are 52px with `+฿price`, and the quantity stepper is 48px.
    - The footer button reads "Add · ฿(price+extras)×qty", disabled when an add-on is required and none is picked.
  - `DraftsSheet({ open, onClose })`: a `Sheet` listing `useOrderStore().drafts`.
    - Each row shows "Table N" or "Takeaway/Delivery · name", the item count, the time, the note and the amount. A tap calls `loadDraft(id)` and closes.
    - Delete asks "Delete this draft?" inline (a second tap on "Confirm"), then calls `deleteDraft`.
    - The empty state reads "No drafts".

- [ ] Write tests:
  - NoteForm parses `"Takeaway, Less Spicy, No MSG, extra hot"` and saves the same string back unchanged;
  - NoteForm with no master extras saves the note with `extras: []`;
  - PaymentForm with 100 received on ฿198 shows "Amount remaining ฿98", without `text-error`, and Confirm still calls `onConfirm`;
  - Exact fills the total;
  - AddonSheet with `requires_addon` disables Add until an extra is picked;
  - without `requires_addon` it adds with no extras;
  - DraftsSheet loads a draft on tap and deletes only after Confirm.
- [ ] Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] Commit `feat(pos): note, payment, add-on and drafts views`

### Task 5: Compose NewOrderTab and the phone sheet

**Files:**
- modify `src/components/orders/NewOrderTab.jsx` (rewrite as the composer) and `src/pages/Orders.jsx` (tab row as `Segmented` with New / Active / History, the Sound alerts button kept, extra page padding removed);
- delete `ItemNoteModal.jsx`, `AddonSelectionModal.jsx`, `TableSelectionModal.jsx` and `MenuItemCard.jsx` when unused;
- test `src/components/orders/__tests__/NewOrderTab.test.jsx`.

**Interfaces:**
- Consumes everything above, `DESKTOP`, `useMenuItems`, `useAuth().isAdmin` and `useVersionCheck`.
- Produces `NewOrderTab({ processOrder, isProcessing })`, the same props as today.
  - **Shared:** on mount, and whenever `orderType` is not in `orderTypesFor(isAdmin)`, it sets `"dine_in"`.
  - **At DESKTOP:**
    - the grid has `MenuPanel` (3/5) and a sticky white card (2/5) with `OrderPanel` and `OrderActions`;
    - the note and payment views open in a `Sheet` (a centred panel there), titled with the dish name or "Cash payment"/"QR payment";
    - the footer holds Cancel and the submit (`form` attribute): "Save note" / "Confirm paid".
  - **Below DESKTOP:**
    - `MenuPanel`, with bottom padding so the grid clears the bar;
    - a fixed cart bar (shown when the cart has items) reading "{count} View order · ฿total", 54px, yellow;
    - one `Sheet` for the order, with `view` in `"cart" | "note" | "payment"`:
      - **cart:** title "Current order", body `OrderPanel`, footer `OrderActions`;
      - **note and payment:** body the form, with a "‹ Back to order" button at the top of the body; footer Cancel (back to cart) and the submit, which applies and returns to cart.
    - Closing the sheet resets `view` to cart. If the cart becomes empty while the cart view is open, the sheet closes.
  - **Pop-ups over the menu:** `AddonSheet` and `DraftsSheet`, in both modes.
  - **Payment confirm:** `setPaymentMethod(pending)`, as today.

- [ ] Write tests (mock `useMenuItems`, `useAuth`, `useVersionCheck`, `useCustomerSearch`, `useQuickNotes`; set `matchMedia`):
  - phone: the cart bar shows "3" and "฿198", and tapping it opens the sheet with "Current order";
  - phone: "Edit note" swaps to the note view with "Back to order", and Save returns to the cart in the same sheet (only one `[data-vaul-drawer]`);
  - desktop: the order panel is inline, with no cart bar;
  - a staff store holding `orderType: "delivery"` falls back to `dine_in`;
  - a preloaded edit (cart plus `editingOrderId`) renders, and Process calls `processOrder`;
  - Clear with the sheet open closes the sheet.
- [ ] Run. Expected: FAIL. Implement. Delete the old modals.
- [ ] Run `npm run lint && npx vitest run`. Expected: all green, and `grep -rnE "ItemNoteModal|AddonSelectionModal|TableSelectionModal|MenuItemCard" src` prints nothing.
- [ ] Commit `feat(pos): new order screen with phone cart bar and order sheet`

### Task 6: Docs

- [ ] Add the build entries to LOG.md and CONVERSATION.md. In the codebase map, add the `src/components/orders/new/` parts and remove the old modals.
- [ ] Run `npm run lint && npx vitest run`. Expected: green.
- [ ] Commit `docs: POS new order screen build`
