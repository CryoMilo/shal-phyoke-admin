# Combos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build combos as steps, from the database to POS, and show the dishes inside a combo as a tree everywhere. Also make desktop pages full width and give extras and notes their own colours.

**Architecture:**
- New tables `combo_steps` and `combo_step_options` replace `combo_members`.
- `write_order_lines` takes per-step `choices` and writes one `combo_member` line per picked dish, each with its own note and charge.
- A pure `comboLogic.js` holds the defaults, the sold-out check, prices and the check on picks. The builder page, the POS combo sheet and the cart all share it.

**Tech Stack:** Postgres/pgTAP (local stack), React 19, TanStack Router/Query, Zustand, Tailwind 4 with daisyUI 5, vitest.

**Spec:** `docs/overhaul/phase4-combos-design.md`

## Global Constraints

- The database is changed only on the local stack. Run `supabase db reset` then `supabase test db`. Nothing goes to production.
- Only `src/api` imports supabase-js.
- `print_jobs` columns stay unchanged. `items[]` keeps `name, qty, price, extra_price, final_price, note`, and gains `children` and `own_note`.
- Kit components only, no emoji, soft reds only.
- Use `grep -E` for alternation.
- The pre-commit hook runs lint and vitest. A DB-only commit may use `--no-verify`, as before. Run the full suite at the end of every task.
- Commit footer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A combo line sent without `choices` (a draft from before this change, or a reorder) must still save, using the defaults.
2. Editing an old order whose combo has since changed shows "Choices changed. Tap to pick again" and blocks sending. It must not crash.
3. A combo whose only option in a required step is sold out shows as sold out in POS, and the server refuses it.
4. On a kitchen ticket for a combo with no extra charges, `price`, `extra_price` and `note` are the same as today.
5. "2 × SET A" with a ฿10 charge comes to `2 × (99 + 10)`, and the discount shares still add up.

---

### Task 1: Database — steps, options, order lines, ticket

**Files:**
- Create: `supabase/migrations/20261212100000_combo_steps.sql`
- Create: `supabase/tests/database/combo_steps.test.sql`
- Modify: existing pgTAP tests that insert into `combo_members` (`menu.test.sql`, `order_lines.test.sql`, `create_order.test.sql`, `menu_broadcast.test.sql`, and any others that `grep -lE "combo_members" supabase/tests` finds). Switch them to steps.

**Interfaces — Produces:**
- `combo_steps(id, combo_id, label, min_pick, max_pick, position)`.
- `combo_step_options(step_id, menu_item_id, extra_price, quantity, is_default, position)`.
- `order_lines.combo_step_id`.
- `save_combo_steps(p_combo_id uuid, p_steps jsonb) returns void`, where `p_steps` is `[{id?, label, min_pick, max_pick, options:[{menu_item_id, extra_price, quantity, is_default}]}]`. Steps are kept by id, missing steps are deleted, and positions come from array order.
- Lines payload: `{menu_item_id, quantity, note, extras, choices?:[{step_id, menu_item_id, note}]}`.
- The ticket item gains `children:[{name, qty, note}]` and `own_note`.

- [ ] Write `combo_steps.test.sql`. It must check:
  - the tables exist and RLS allows shop select and menu write;
  - a step on a non-combo is refused;
  - an option that is a combo, or the combo itself, is refused;
  - the backfill turned every old `combo_members` row into a one-option step;
  - `save_combo_steps` keeps a step's id across a save, and refuses `max_pick` greater than the number of options;
  - `create_order` with no choices writes the default picks;
  - with choices, it writes the picked dish and its note, `combo_step_id`, and `unit_price = extra_price`, `line_total = extra_price × combo qty`;
  - too many picks, too few picks, an option that isn't in the step, or an unknown step id each raise "This combo changed. Pick again." or a pick-count message;
  - an inactive picked dish is refused;
  - `kitchen_ticket_items` returns `children` in step order with notes, `own_note` without the dishes, `note` = extras, then dishes joined with " + " with their notes in brackets, then the free note;
  - `price` includes the option charges.
- [ ] Run `supabase db reset && supabase test db`. Expected: the new file fails because the tables are missing.
- [ ] Write the migration:
  - create the tables, indexes and RLS, copying the `combo_members` policies;
  - a constraint trigger that the combo is `is_combo`, and a trigger that the option isn't a combo and isn't the combo;
  - menu broadcast triggers on both tables;
  - the backfill (label = the dish's Burmese name, pick 1 of 1, `is_default` true);
  - drop `combo_members`;
  - add `order_lines.combo_step_id` (`on delete set null`);
  - drop `order_lines_combo_member_free`;
  - replace `order_lines_parent_check` (a combo_member must be an option of a step of the parent combo);
  - `create or replace` `write_order_lines`, `kitchen_ticket_items` and `save_combo_steps` (security invoker, menu write);
  - grants as for the functions they replace.
- [ ] Run the DB tests again. Expected: all files pass, apart from the known `order_numbers` test 7 failure already on develop.
- [ ] Commit: `feat(db): combos as steps; per-dish choices and notes on order lines; ticket children`.

### Task 2: comboLogic and the menu API

**Files:**
- Create: `src/utils/comboLogic.js`, `src/utils/__tests__/comboLogic.test.js`
- Modify: `src/api/menu.js`, `src/queries/menu.js`, `src/validations/menuSchema.js` (comment), `src/utils/menuSelectors.js`

**Interfaces — Produces:**
- `listMenuItems()`: each item gains `combo_steps: [{id, label, min_pick, max_pick, position, options:[{menu_item_id, name_burmese, name_english, extra_price, quantity, is_default, position}]}]`. `combo_members` is removed.
- `saveComboSteps(comboId, steps)` calls the RPC, and the query hook is `useSaveComboSteps()`.
- `defaultPicks(combo, byId) → {[stepId]: [menu_item_id]}`: available defaults first, capped at `max_pick`. When there are no defaults, a step with a single option picks it.
- `comboAvailability(combo, byId) → {available: boolean, reason: string|null}`. `reason` is `"<name> is out"` for the first step with fewer available options than `min_pick`. Available means `is_active` and not archived.
- `comboUnitPrice(combo, picks) → number` = price + the extra charges of the picks.
- `picksValid(combo, picks) → boolean`: every step's count is within min..max, and every pick is an option of its step.
- `dishesTotal(combo, byId)`: the sum of the default picks' prices × quantity.
- `stepSummary(step) → "Fixed dish" | "Pick 1 of 3" | "Pick 1–2 of 4"`.

- [ ] Write the tests for each function with the SET A shape from the spec (Mohinga fixed, Tea fixed, Snack: dough stick (default) | Samosa | Pe kyaw +฿10 ×2 sold out).
- [ ] Run `npx vitest run src/utils/__tests__/comboLogic.test.js`. Expected: FAIL.
- [ ] Implement them. Then the API: load `combo_steps` with `combo_step_options` in one select (`combo_steps(*, combo_step_options(*))`, ordered); drop `saveComboMembers`; add `saveComboSteps`.
- [ ] Run the tests. Expected: PASS. Fix every user of `combo_members` (grep).
- [ ] Commit.

### Task 3: Combo builder page

**Files:**
- Create: `src/components/menu/combo/ComboPage.jsx`, `StepNode.jsx`, `StepEditor.jsx` (a Sheet on phones, a sticky right column on desktop), `DishPicker.jsx` (searchable), and `src/components/menu/combo/__tests__/ComboPage.test.jsx`
- Modify: `MenuItemEditor.jsx` (combo → ComboPage, `new?kind=combo`), `menuDraft.js` (a combo draft: name_burmese, name_english, price, is_active, quick_note_ids, steps), `NewItemSheet.jsx` and `RegularMenu.jsx` (combos navigate like dishes), `router.jsx` (`validateSearch kind`)
- Delete: `ComboModal.jsx` and its test

**Behaviour:**
- **Root node:** names, price, the Available switch, a Quick notes row, and "Dishes ฿X · saves ฿Y".
- **Step nodes:** connected by a vertical wire with a **+** between nodes that inserts a step there.
- **Step editor:**
  - fields: label, min, max;
  - option rows: dish, extra ฿ (MoneyInput), count, default toggle, remove;
  - up/down, "+ Add a dish", Remove step, Done.
- **Save** writes the item, then `saveComboSteps`, in one action. It goes through the existing editor `save` and the unsaved-changes guard. Errors:
  - Save is disabled with "Add at least one step" when there are none;
  - Save shows "<step> picks more than it offers" when `max_pick` is greater than the options.
- **Archive/Restore/Delete** works as on DishPage.

- [ ] Write the tests:
  - it renders SET A's steps and the "Pick 1 of 3" summary;
  - + inserts a step and opens the editor;
  - Save calls the item save, then `saveComboSteps` with the ordered steps and their ids;
  - an empty step list disables Save;
  - `new?kind=combo` shows the builder.
- [ ] Run. Expected: FAIL.
- [ ] Implement it. Run. Expected: PASS.
- [ ] Commit.

### Task 4: POS combo sheet, cart tree, colours

**Files:**
- Create: `src/components/orders/new/ComboSheet.jsx` and its test
- Modify:
  - `MenuPanel.jsx` and `MenuCard.jsx` (sold out with reason via `comboAvailability`; a combo tap opens ComboSheet);
  - `orderStore.js` (cart line `choices:[{step_id, menu_item_id, name_burmese, quantity, extra_price, note}]`; `choicesStale` flag; payload sends `choices`; `loadOrder` rebuilds the choices from the `combo_member` lines with their `combo_step_id` and flags missing steps);
  - `orderMath.lineTotal` (adds the choice charges);
  - `CartLine.jsx` (tree under a combo; tap reopens the sheet; stale message);
  - `OrderPanel.jsx` (blocks Send while a line is stale);
  - `ORDER_SELECT` (adds `combo_step_id`);
  - `src/index.css` (`--color-extra`, `--color-note`);
  - the extras/notes text in CartLine, ActiveOrdersTab, OrderDetailsSheet and TrackPage → `text-extra` / `text-note`.

**Behaviour:**
- The sheet shows each step. A fixed step shows the dish name. A choice step shows ChoiceTiles, where sold-out tiles are disabled and struck through.
- Each dish has a "+ Note" button. It opens that dish's quick-note chips and a free field, reusing NoteForm's quick-note part with its own state.
- The sheet has a quantity stepper. Its "Add to order · ฿total" button is disabled until `picksValid`.

- [ ] Write the tests:
  - defaults are picked on open;
  - picking Samosa swaps the snack;
  - a sold-out tile is disabled;
  - Add puts a cart line with choices and notes;
  - the payload carries `choices`;
  - `loadOrder` rebuilds the choices, and a missing step sets `choicesStale`;
  - `lineTotal` includes the charges;
  - the card reads "Sold out · Mohinga (small) is out".
- [ ] Run. Expected: FAIL.
- [ ] Implement it. Run. Expected: PASS.
- [ ] Commit.

### Task 5: Trees on Active orders, History, the status page and the Dashboard

**Files:**
- Modify:
  - `src/utils/orderLines.js` (`itemLines` returns `members:[{name_burmese, quantity, note}]` and no longer folds members into `notes`);
  - its test;
  - the order cards in ActiveOrdersTab and OrderSheet, plus OrderDetailsSheet and HistoryRow (where they list notes): render members as an indented list with notes;
  - `src/track/TrackPage.jsx`;
  - `src/components/dashboard/ItemDetailsModal.jsx` (check that "in combo" still reads `combo_member` lines).

- [ ] Tests: `itemLines` returns members with notes. A combo renders its members under it in the Active orders card test.
- [ ] Implement, run, commit.

### Task 6: Desktop full width

**Files:**
- Modify every page or editor wrapper that caps its width, so the cap applies below `lg` only (`lg:max-w-none`, and drop `mx-auto` at `lg`):
  - `RegularMenu.jsx`, `DishPage.jsx`, `SubPage.jsx`, the MenuItemEditor skeleton;
  - `Customers.jsx`, `Dashboard.jsx`, `QuickNoteSettings.jsx`, `OrderHistoryTab.jsx`;
  - anything else `grep -rnE "max-w-(3xl|4xl|5xl|6xl|7xl)"` finds on page wrappers (not modals).
- Test: in `AppShell.test`, or a small `pageWidth.test.js` that greps page wrappers for an uncapped `max-w-* mx-auto` without `lg:max-w-none`.
- [ ] Implement, run, commit.

### Task 7: Docs

- [ ] Update:
  - the codebase map (combos as steps, ComboPage, ComboSheet, comboLogic, the migration);
  - `legacy-ui.md` (ComboModal replaced);
  - LOG.md and CONVERSATION.md.
- [ ] Run the full suite, lint and build. Push. Open a PR into develop, based on `feat/phase4-menu-page` until #23 merges.
