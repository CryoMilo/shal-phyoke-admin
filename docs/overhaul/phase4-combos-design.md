# Phase 4 project 4, page 5: Combos (design)

Status: locked in by Damian on 2026-12-11 ("I guess this is perfect"), with four changes he asked for:
- On desktop, the Edit step card floats on the right.
- Every desktop page fills the space beside the sidebar.
- Ticket dishes print as bullets.
- Notes and extras each get their own colour in POS.

Mockup: `.superpowers/brainstorm/17566-1797006423/content/combos-v1.html` (not committed).

The build waits for Damian's go, together with the two pages still to be brainstormed. He wants the three built in one go without interruptions: Claude makes the open calls from his past decisions, and he checks them at the end.

## Why

Combos sell well (about 520 lines, all breakfast sets with tea). The way they're built gets in the way:
- **Each dish inside a combo has to count as its own sale.** Stock will be tracked later, so selling SET A must count one Mohinga, one tea and one doughnut, not just one "SET A".
- **Each dish needs its own note.** Today the dishes are squeezed into the combo's note, so staff can't write "no onion" against the Mohinga or change one dish easily.
- **Some dishes are a choice.** For example "Fried dough stick or Samosa", picked at the counter.
- **A combo has to be sold out when any dish in it is.** Today SET A can still be sold after the Mohinga runs out. Of all the gaps, this one bothers Damian most.
- **The kitchen should see a combo as a tree:** the combo, with its dishes listed under it.

## Goals

1. **Combos are made of steps.** A step offers one or more dishes, and staff pick between `min_pick` and `max_pick` of them. A fixed dish is a step with one option.
   - Each option has:
     - an extra charge (฿0 today);
     - a count (for example 2 doughnuts);
     - whether it's chosen by default.
2. **A flow builder on the Menu page**, laid out down the page like n8n.
   - The combo sits at the top, its steps are boxes below it, and a **+** between boxes adds a step.
   - Tapping a box opens its Edit step card. On phones the card is a Sheet; on desktop it floats on the right and stays in view while scrolling.
3. **A POS combo sheet** opens when staff tap a combo.
   - Fixed dishes are listed, and choice steps show chips.
   - A dish that's sold out is shown greyed out and struck through.
   - Every dish has a "+ Note".
   - The sheet has a quantity stepper, and its "Add to order · ฿total" button shows the total live.
4. **The dishes inside a combo show as a tree with notes** in the cart, Active orders, History, the status page and the kitchen ticket. The ticket prints them as bullets:
   ```
   1 x SET A                     99
    • Mohinga (small)
        -> no onion
    • Tea
    • Samosa
   ```
5. **Sold out:**
   - A combo is sold out when a step has fewer available options than its `min_pick`. For a fixed dish, that means the dish itself is out.
   - The POS card reads "Sold out · <dish> is out".
   - The server refuses a combo whose picks include an unavailable dish.
6. **Every chosen dish becomes its own order line** (`kind = 'combo_member'`), with its own note and extra charge, so dishes can be counted and later used for stock.
7. **Remove the deprecated combo columns** from `menu_items`: `combo_type`, `combo_members` (jsonb), `combo_slots` and `combo_note_summary`.
8. **Separate notes for the print bridge.** The bridge work is written up in `docs/overhaul/print-bridge-combo-notes.md` and done after the admin work.

### Damian's extra calls, applying beyond combos

- **Desktop width.** From `lg` up, every page fills the main area beside the sidebar, with no centred max-width column. That includes the Menu page.
  - Claude's call: the shell's own 16px gutter stays, so cards don't touch the sidebar's edge.
  - Phones and tablets stay as they are.
- **Colours for extras and notes in POS.** As in the old shal theme, extras are brown and notes are teal.
  - Claude's call: add two theme tokens, `--color-extra` (≈ #a4521c) and `--color-note` (≈ #2c8073), each as a soft, readable oklch value.
  - Use them wherever an extra or a note shows on an order: the cart line, the combo sheet, Active orders cards, History details and the status page.
  - Today those places use `text-secondary` and `text-accent`. Under bumblebee those are orange and black, which don't tell extras and notes apart clearly.

## Non-goals

- Stock tracking itself. This only makes it possible.
- Changing the print bridge's code now. Only the notes are written.
- Combos inside combos, or a step whose options are other combos.
- A drag-around canvas.
- Pricing by time of day.

## Anti-goals (a failure even if it works)

- **A kitchen ticket that stops printing, or prints worse, before the bridge is updated.** Today's `note` text must stay exactly as useful as it is now.
- **An old order that changes when its combo is edited later.** An order keeps the dishes it was sold with.
- **Staff needing more taps for a plain combo than today.** Tapping a combo opens the sheet with the defaults already picked, so a plain SET A is tap, then Add.

## Approaches considered

- **A. Every part is a step (picked).** One rule covers fixed dishes and choices. Extra charges, counts and "pick several" all fit without special cases.
- **B. Keep the dish list and add choice groups beside it.** Smaller at first, but there are two rules everywhere (builder, sheet, order save, ticket), and charges and counts would be built twice.
- **C. The whole combo as JSON on the dish.** Dropped: nothing checks that the dishes exist, and stock counting gets harder.
- **Builder:** a vertical flow (picked) or a free canvas. The canvas was dropped: it needs a new library, it's awkward on phones, and a combo is never more than two levels deep.

## Data

New tables. Combos are written only through `src/api`, and the security model is the same as `combo_members`: shop staff can read, menu staff can write.

```
combo_steps         id uuid pk, combo_id → menu_items (cascade, must be is_combo),
                    label text not null, min_pick smallint ≥ 0, max_pick smallint ≥ 1,
                    check (min_pick ≤ max_pick), position smallint, unique (combo_id, position)
combo_step_options  step_id → combo_steps (cascade), menu_item_id → menu_items (restrict),
                    extra_price numeric(10,2) ≥ 0 default 0, quantity smallint ≥ 1 default 1,
                    is_default boolean default false, position smallint,
                    pk (step_id, menu_item_id)
```

**Moving the existing combos over.** One migration:
- turns each `combo_members` row into a one-option step (label = the dish's Burmese name, pick 1 of 1, default on);
- drops the `combo_members` table and its trigger;
- drops the four legacy columns.

`combo_members` only exists on develop and hasn't reached production, so nothing in production reads it. On production the steps are filled from the legacy jsonb, the same way the stage 2 backfill does it. Claude's call: the migration backfills from whichever source exists, so it works on both.

**Rules the database enforces:**
- The combo must be `is_combo` (a constraint trigger, like today's `combo_members_combo_check`).
- An option can't be a combo, and can't be the combo itself.
- `max_pick` can't be more than the step's number of options. This is checked when the combo is saved; Claude's call is to check it in the API rather than with a deferred trigger.

**Order lines.**
- Drop `order_lines_combo_member_free`. A chosen option's `unit_price` is its `extra_price`.
- **Claude's call:** the extra charge is per pick, per combo.
  - So "2× Pe kyaw +฿10" adds ฿10 to each combo, and `quantity` is the count (2).
  - Its `line_total` is `extra_price × the combo's quantity`.
  - This matches how a reader sees the chip.
- The parent check changes from "is a member of the combo" to "is an option of a step of the combo".
- `note` holds the dish's own note.

**Order RPC (`create_order` / `update_order` via `write_order_lines`).**
- A combo cart line may send `choices: [{ step_id, menu_item_id, note }]`.
- The server checks every step:
  - the number of picks is within min..max;
  - every pick is an option of that step;
  - the dish is active and not archived.
- If a combo line arrives without `choices` (for example from an older screen), the server uses the defaults.
- Lines are written in step order, then option order.
- The combo's own price, plus the extra charges, goes into the subtotal.

**Kitchen ticket (`kitchen_ticket_items`).**
- `note` stays exactly as the bridge prints it today. For a combo it becomes `Mohinga (no onion) + Tea + Samosa`, extras first as now.
- Each item also gets a new `children: [{ name, qty, note }]` array, plus `own_note`: the item's note without the dishes. The bridge ignores unknown fields, so nothing changes until the bridge is updated; then it prints bullets from `children`.
- See the print-bridge notes.

## Screens

**Menu page.**
- A combo row and "New item → Combo" both open `/regular-menu/$itemId` (new: `/regular-menu/new?kind=combo`), and the page shows the **combo builder** instead of DishPage. ComboModal is deleted.
- The builder reuses the editor shell: the unsaved-changes guard, the desktop trail, the phone header, and Save in the footer on phones.
- **Top box:** Burmese name, English name, price, Available switch and Quick notes.
  - Under it is a line comparing the price with the dishes' total: "Dishes ฿X · saves ฿Y". It's worked out from each step's default picks.
- **Step boxes:**
  - The kind ("Dish" or "Choice") and the label.
  - "Fixed dish", or "Pick n of m" / "Pick a–b of m".
  - Option chips with count, extra charge and "default"; a sold-out dish is struck through.
- **Edit step card:**
  - Fields: step name, pick at least, pick at most.
  - Option rows: dish, extra ฿, count, default, and remove.
  - "+ Add a dish to this step" opens a searchable picker of dishes that aren't combos and aren't archived.
  - Buttons: up/down to reorder, Remove step, and Done.
- **When it saves:** the steps are saved with the combo, in one Save. Claude's call: this matches the dish page's single Save rather than ExtrasSheet's save-at-once.
- The saved steps are written replace-style (delete, then insert) in one RPC, `save_combo_steps(combo_id, steps jsonb)`, so a half-saved combo is impossible.

**POS.**
- The Combos tab stays first.
- A sold-out combo is greyed out and names the dish that's out.
- Tapping a combo opens the **combo sheet** (goal 3).
- Per-dish notes use the same note form the cart uses for a normal dish: that dish's quick notes as chips, plus free text.
- In the cart, a combo line shows its dishes as a tree with notes, and tapping it reopens the sheet to edit. Extras are brown; notes are teal.
- **Editing an order (`loadOrder`):**
  - The picks and notes come back from the stored lines, not from the combo as it is now.
  - If a pick is no longer valid, the line is marked "Choices changed. Tap to pick again" and can't be sent until fixed.

**Active orders, History, status page.**
- `itemLines` returns `members: [{ name_burmese, quantity, note }]` separately instead of folding them into `notes`.
- Each screen shows them as an indented list under the combo.

**Reports.**
- A combo still counts as one dish for waiting time.
- The dashboard's "in combo" counts now come from the chosen dishes.

## Constraints

- **The database is tested only on the local stack** (`supabase start`, `supabase db reset`). Nothing goes to production without Damian's go, and only in the closed-shop window (after 22:00 Mon–Sat, or any time Sunday, Asia/Bangkok). It ships with the rest of the overhaul at release.
- **No print-bridge change.** `print_jobs` columns stay the same; only the contents of `items` grow by one field.
- **Only `src/api` imports supabase-js.**
- **UI rules:** no emoji in the UI, soft reds only, and kit components (Sheet, ListRow, Field, MoneyInput, Segmented, ChoiceTile, SearchFilterBar).
- **Tests:** every new piece of logic gets a vitest test. There are no browser tests; Damian checks by hand.

## Left to the builder

- File layout, under `src/components/menu/combo/` and `src/components/orders/new/`.
- The exact oklch values for the two new colour tokens, within "soft and readable on white".
- How the floating Edit step card sticks on desktop (sticky column or fixed panel).
- The empty-step state, and the error copy for a step that picks more than it offers.

## Calls made after the builder check (Claude, from Damian's past decisions)

1. **Release night.** The combos migration goes out on stage 2 night together with the other phase 4 migrations, and its legacy-column drop stays with stage 3:
   - It's `supabase/migrations/20261212100000_combo_steps.sql`. It has to sort after `20261207100000_phase4_menu_broadcast`, which puts a broadcast trigger on `combo_members`; dated earlier, that migration would fail once the table is gone. The menu broadcast and status link migrations have the same ordering problem: the stage 2 frontend needs them, but they sort after stage 3.
   - It creates `combo_steps` and `combo_step_options` (with the menu broadcast trigger), fills them from `combo_members`, and reworks `write_order_lines` and `kitchen_ticket_items`.
   - It drops the develop-only `combo_members` table and its triggers. No old page reads that table; they read the jsonb.
   - It does **not** drop the legacy columns. `stage3_lockdown` already drops them after its 24-hour gate, so goal 7 is met by stage 3 as written.
   - **Release item for Damian:** the runbook needs one step that applies the phase 4 migrations (menu broadcast, status link, combos, customers, expenses) on stage 2 night, out of timestamp order (`supabase db push --include-all`), before the frontend deploy. Rehearse it locally from production's migration state first.
2. **Step ids stay the same across saves.**
   - `save_combo_steps` updates steps that already exist by id, inserts new ones, and deletes the ones that were removed. It never deletes and re-inserts everything.
   - `order_lines` gains `combo_step_id uuid null references combo_steps on delete set null`.
   - `choices` carry `step_id`.
   - The server refuses an unknown or foreign step id with the message "This combo changed. Pick again." The POS then marks that cart line "Choices changed. Tap to pick again". The same happens in `loadOrder` when a stored line's step is gone.
   - The same dish may appear in two steps; the step id tells them apart.
3. **The ticket's price includes the extra charges.**
   - In `kitchen_ticket_items`, a combo option's extra charge counts in `price`, `extra_price` and `final_price`, exactly like an extra's, so the ticket's total matches what the order charges.
   - Options aren't extras, so they don't join the "extras first" part of `note`. They appear among the dishes.
   - `print_jobs` columns are unchanged; only the numbers inside `items` grow by the charge, which is ฿0 for every combo today.
