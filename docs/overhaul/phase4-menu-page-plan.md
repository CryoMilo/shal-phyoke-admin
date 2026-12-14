# Menu page (Phase 4, project 4, page 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One Menu page for dishes and combos: a searchable, filterable list with a sold-out switch on each row, and the dish form as nested pages. Before it, the app changes to daisyUI's bumblebee colours in its own PR.

**Architecture:** `/regular-menu` becomes a layout route. Its index is the list; `$itemId` is a layout that holds one react-hook-form draft (`MenuItemEditor`) for the dish page and its `quick-notes`, `details` and `extras` child routes. Pure helpers (`menuFilters.js`, `menuDraft.js`) carry the search, grouping and form/payload mapping and get the unit tests. The phone top bar takes a back link from the page through a small shell-header context. Combos keep their pop-up, moved into `src/components/menu/ComboModal.jsx` with Archive/Restore/Delete added.

**Tech Stack:** React 19, TanStack Router 1.130, TanStack Query, react-hook-form 7 + zod 4, Tailwind 4 + daisyUI 5, vitest + Testing Library.

**Spec:** `docs/overhaul/phase4-menu-page-design.md` (mockup `.superpowers/brainstorm/17202-1796990647/content/menu-page-v2.html`).

## Global Constraints

- No database changes. No new dependencies.
- Only `src/api` imports supabase-js (lint rule).
- No emoji in the admin UI (menu-tag labels lose their emoji here).
- Red text is allowed when soft (Damian, 2026-12-11), e.g. the theme's `text-error`; no harsh reds.
- Keep the stored path `/regular-menu`; `/combo-manager` redirects to it.
- Dropped form fields (`taste_profile`, `sensitive_ingredients`) and `requires_stock_check` are never sent on update; their stored values stay.
- The list shows non-archived items with `is_regular || is_combo`; archived ones only under Status → Archived.
- Search matches Burmese, English and Thai names, price (number as typed), tag keys and display names, and aliases, case-insensitive.
- Tabs for indentation, print width 150 (format with `npx prettier --use-tabs --print-width 150`).
- Commit footer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PRs go into `develop`.
- Log each task in `docs/overhaul/LOG.md`, and decisions in `CONVERSATION.md`.
- Damian checks the UI by hand; no browser tests.

## Review Focus

1. **Leaving a dirty dish** by the sidebar, the browser back button or the trail must ask "Discard changes?". Hopping between the dish and its own sub-pages must not ask. (Task 6 tests the blocker's condition function.)
2. **An unknown or deleted `$itemId`** (bad URL, item deleted on another phone) must show "This item isn't on the menu" with a link back, not a blank page or a crash. (Task 6 test.)
3. **Removing the photo and then discarding** must not delete the stored file; the old file goes only after a successful Save. (Task 7 test.)
4. **Price search:** "60" finds a ฿60 item, whether the price comes back as `60` or `"60.00"`. (Task 1 test.)
5. **A combo or archived item never opens the dish page from the list:** combo → pop-up; archived dish → its page, read-only. (Task 5 and Task 7 tests.)

---

### Task 0: Bumblebee colours (its own branch and PR, before the Menu build)

**Files:**
- Modify: `src/index.css` (the `@plugin "daisyui/theme"` block and the `:root` tokens)
- Modify: any file under `src/` (not `src/track/`) that hard-codes the old palette

- [ ] **Step 1: Branch from develop**

```bash
git switch -c feat/bumblebee-theme origin/develop
```

- [ ] **Step 2: Swap the colour values**

In the `shal` theme block, replace every `--color-*` value with daisyUI's bumblebee values (from `node_modules/daisyui/theme/bumblebee.css`): base-100 `oklch(100% 0 0)`, base-200 `oklch(97% 0 0)`, base-300 `oklch(92% 0 0)`, base-content `oklch(20% 0 0)`, primary `oklch(85% 0.199 91.936)`, primary-content `oklch(42% 0.095 57.708)`, secondary `oklch(75% 0.183 55.934)`, secondary-content `oklch(40% 0.123 38.172)`, accent `oklch(0% 0 0)`, accent-content `oklch(100% 0 0)`, neutral `oklch(37% 0.01 67.558)`, neutral-content `oklch(92% 0.003 48.717)`, info `oklch(74% 0.16 232.661)`, info-content `oklch(39% 0.09 240.876)`, success `oklch(76% 0.177 163.223)`, success-content `oklch(37% 0.077 168.94)`, warning `oklch(82% 0.189 84.429)`, warning-content `oklch(41% 0.112 45.904)`, error `oklch(70% 0.191 22.216)`, error-content `oklch(39% 0.141 25.723)`. Keep the theme name `shal`, its radii, sizes and `--depth: 0`. Update the comment above the block. In `:root`: `--color-muted: oklch(55% 0 0)`; the shadow tokens use `rgb(0 0 0 / …)` with the same alphas.

- [ ] **Step 3: Find hard-coded old colours**

Run: `grep -rnE "fffdf9|f3eee6|e8e0d4|2b2118|8b7f71|f2c12e|a4521c|2c8073|3b2a05|60 40 10" src --include=*.jsx --include=*.js --include=*.css | grep -v "^src/track/"`
Expected: a short list. Change each to the matching theme token class (`bg-base-100`, `text-muted`, `text-primary`, …). Leave `PaidStamp`'s red stamp colour as is (a stamp, not theme).

- [ ] **Step 4: Update the tests that pin the old palette and the old no-red rule**

`src/__tests__/theme.test.js` pins the old hex values: pin the bumblebee primary (`--color-primary: oklch(85% 0.199 91.936)`) and base-100 (`oklch(100% 0 0)`) instead. `src/components/ui/__tests__/kitStyle.test.js` forbids `text-error` in the kit: Damian (2026-12-11) now allows soft red text, so drop that check and keep the harsh-red one (`text-[#c4291c|e5484d|ff453a]`) and the rounding checks. Update the comment above the theme block and the codebase map's Theme line (no longer "no red text": soft red is fine).

- [ ] **Step 5: Check**

Run: `npm run lint && npm test && npm run build`
Expected: all pass.

- [ ] **Step 6: Commit, push, PR into develop**

```bash
git commit -am "style: bumblebee colours across the app

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin feat/bumblebee-theme
gh pr create --base develop --title "Bumblebee colours" --body "Swaps the shal theme's colours for daisyUI bumblebee; shapes unchanged; the customer status page keeps its own colours.

🤖 Generated with [Claude Code](https://claude.com/claude-code)"
```

Then switch back to `feat/phase4-menu-page` for Tasks 1–9.

---

### Task 1: Menu search, filter and grouping (pure)

**Files:**
- Create: `src/components/menu/menuFilters.js`
- Test: `src/components/menu/__tests__/menuFilters.test.js`

**Interfaces:**
- Produces:
  - `MENU_FILTER_GROUPS`: `[{ key: "category", label: "Category", wrap: true, options }, { key: "type", label: "Type", options: All/Dishes/Combos }, { key: "status", label: "Status", options: Active/Available/Sold out/Archived }]`. Category options are `all` plus `ALL_CATEGORIES` (labels without emoji).
  - `defaultMenuFilters(): { category: "all", type: "all", status: "active" }`
  - `menuChips(filters)`: chips via `groupChips`, but `status: "active"` counts as default (no chip).
  - `menuGroups(items, archived, search, filters): Array<{ key: string, label: string, items: MenuItem[] }>`

- [ ] **Step 1: Write the failing tests**

```js
const dish = (o) => ({ id: o.id, name_burmese: "", name_english: "", name_thai: "", price: 0, category: "Rice", tags: [], aliases: [], is_regular: true, is_combo: false, is_active: true, ...o });
test("groups by ALL_CATEGORIES order, then other categories alphabetically, combos last", () => {
	const items = [dish({ id: "c", is_combo: true, category: "Combo" }), dish({ id: "d", category: "Discontinued" }), dish({ id: "n", category: "Noodles" }), dish({ id: "s", category: "Salad" })];
	expect(menuGroups(items, [], "", defaultMenuFilters()).map((g) => g.key)).toEqual(["Salad", "Noodles", "Discontinued", "combos"]);
});
test("hides items that are neither regular nor combo", () => {
	expect(menuGroups([dish({ id: "x", is_regular: false })], [], "", defaultMenuFilters())).toEqual([]);
});
test("search matches burmese, english, thai, price, tag key and label, alias", () => {
	const items = [dish({ id: "a", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", name_thai: "โมฮิงกา", price: "60.00", tags: ["night"], aliases: ["fish soup"] })];
	for (const q of ["မုန့်", "mohinga", "โมฮิง", "60", "night", "Night", "fish"]) expect(menuGroups(items, [], q, defaultMenuFilters()).length).toBe(1);
	expect(menuGroups(items, [], "61", defaultMenuFilters())).toEqual([]);
});
test("status filters: sold out, available, archived", () => {
	const items = [dish({ id: "on" }), dish({ id: "off", is_active: false })];
	const ids = (status, archived = []) => menuGroups(items, archived, "", { ...defaultMenuFilters(), status }).flatMap((g) => g.items.map((i) => i.id));
	expect(ids("sold_out")).toEqual(["off"]);
	expect(ids("available")).toEqual(["on"]);
	expect(ids("archived", [dish({ id: "old", archived_at: "2026-12-01" })])).toEqual(["old"]);
});
test("type filter and category filter", () => {
	const items = [dish({ id: "r" }), dish({ id: "c", is_combo: true, category: "Combo" })];
	expect(menuGroups(items, [], "", { ...defaultMenuFilters(), type: "combos" }).map((g) => g.key)).toEqual(["combos"]);
	expect(menuGroups(items, [], "", { ...defaultMenuFilters(), category: "Rice" }).flatMap((g) => g.items.map((i) => i.id))).toEqual(["r"]);
});
test("no chip for the default status", () => {
	expect(menuChips(defaultMenuFilters())).toEqual([]);
	expect(menuChips({ ...defaultMenuFilters(), status: "sold_out" })).toEqual([{ key: "status", label: "Sold out" }]);
});
```

- [ ] **Step 2: Run, expect FAIL** — `npx vitest run src/components/menu/__tests__/menuFilters.test.js` → module not found.
- [ ] **Step 3: Implement** in `menuFilters.js`. Group labels: the category's display name without emoji (a local map, e.g. "Rice dishes"), "Combos" for the combo group; within a group keep the API's order. Price matches when `String(Number(price))` contains the query. Tags match by key or `MENU_TAG_DISPLAY_NAMES` label (emoji stripped).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): search, filter and grouping for the Menu list`.

---

### Task 2: Wrapping filter rows

**Files:**
- Modify: `src/components/ui/Segmented.jsx`, `src/components/ui/FilterGroups.jsx`
- Test: `src/components/ui/__tests__/FilterGroups.test.jsx` (create if absent)

**Interfaces:**
- Produces: `Segmented` takes `wrap?: boolean` (container `flex-wrap gap-1`, buttons `flex-none px-3`); `FilterGroups` passes `wrap={g.wrap}`.

- [ ] **Step 1: Test** `"a group with wrap renders a wrapping radiogroup"`: render `FilterGroups` with one `{ key: "category", label: "Category", wrap: true, options: [...8 options] }`; `expect(screen.getByRole("radiogroup").className).toMatch(/flex-wrap/)`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Without `wrap`, the markup stays as today.
- [ ] **Step 4: Run, expect PASS** (History's tests still pass).
- [ ] **Step 5: Commit** `feat(ui): Segmented can wrap for long filter groups`.

---

### Task 3: Paths, permissions and the shell header

**Files:**
- Modify: `src/utils/roles.js`, `src/components/ProtectedRoute.jsx`, `src/components/shell/nav.js`, `src/components/shell/AppShell.jsx`, `src/api/settings.js`, `src/pages/StaffAccessSettings.jsx`
- Create: `src/components/shell/ShellHeader.jsx`
- Test: `src/utils/__tests__/roles.test.js`, `src/components/shell/__tests__/nav.test.js`, `src/api/__tests__/settings.test.js`, `src/components/shell/__tests__/ShellHeader.test.jsx`

**Interfaces:**
- Produces:
  - `canOpenPath(allowedPaths: string[], pathname: string): boolean`: true when `pathname` equals an allowed path or starts with it plus `/`.
  - `pageTitle("/regular-menu/…")` returns `"Menu"`; the nav item is renamed "Menu".
  - `ShellHeaderProvider` (wraps AppShell's content), `useShellHeader({ backTo: string, backLabel: string, title: string } | null)`: sets the phone top bar while mounted, cleared on unmount.

- [ ] **Step 1: Tests**
  - `canOpenPath(["/regular-menu"], "/regular-menu/abc/extras") === true`; `canOpenPath(["/regular-menu"], "/regular-menu-x") === false`.
  - `MODULE_PATHS.menu` equals `["/regular-menu"]`.
  - `pageTitle("/regular-menu/abc")` is `"Menu"`; no nav item has path `/combo-manager`.
  - `DEFAULT_PERMISSIONS.admin` and `.staff` don't contain `/combo-manager`.
  - ShellHeader: a child calling `useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title: "Mohinga" })` makes the phone header render a link "Menu" and the title "Mohinga"; after unmounting the child the title reverts to `pageTitle`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `ProtectedRoute`'s device check uses `canOpenPath`. In `AppShell`'s phone header, a set header shows a `‹ {backLabel}` link (TanStack `Link`) on the left and the title centred; the hamburger stays. Drop `/combo-manager` from `StaffAccessSettings`' page list and the "Combos" nav item.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(shell): nested Menu paths, phone back header; Combos page out of nav and permissions`.

---

### Task 4: Combo pop-up moved, with Archive / Restore / Delete

**Files:**
- Create: `src/components/menu/ComboModal.jsx` (from `FixedComboModal` and the save logic in `src/pages/ComboManager.jsx`)
- Delete: `src/pages/ComboManager.jsx`
- Test: `src/components/menu/__tests__/ComboModal.test.jsx`

**Interfaces:**
- Produces: `<ComboModal combo={MenuItem | null} onClose={() => void} />`. It owns its save (`useCreateMenuItem` / `useUpdateMenuItem` + `useSaveComboMembers`), archive (`useArchiveMenuItem`), delete (`useDeleteMenuItem`) and toasts, as `ComboManager` does today.

- [ ] **Step 1: Tests** (mock `queries/menu` and `queries/quickNotes` like other component tests):
  - new combo (`combo={null}`): no Archive or Delete buttons.
  - existing combo: "Archive" calls archive with `{ id, archive: true }`; "Delete" then "Confirm delete" calls delete with the id and closes.
  - archived combo (`archived_at` set): shows "Restore" instead of Archive.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Fields, member picking and saving stay as today; the footer adds the quiet Archive/Restore and Delete (with an inline confirm row) for an existing combo.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): combo pop-up moves into Menu with archive, restore and delete`.

---

### Task 5: Routes and the Menu list

**Files:**
- Modify: `src/router.jsx`, `src/pages/RegularMenu.jsx` (rewritten as the list)
- Create: `src/components/menu/MenuRow.jsx`, `src/components/menu/NewItemSheet.jsx`
- Test: `src/pages/__tests__/RegularMenu.test.jsx`

**Interfaces:**
- Consumes: `menuGroups`, `MENU_FILTER_GROUPS`, `defaultMenuFilters`, `menuChips` (Task 1); `ComboModal` (Task 4).
- Produces:
  - Routes: `menuRoute` (`/regular-menu`, `ProtectedRoute` + `Outlet`) → `menuIndexRoute` (`/`, the list) and `menuItemRoute` (`$itemId`, Task 6's layout) → `menuItemIndexRoute` (`/`), `menuQuickNotesRoute` (`quick-notes`), `menuDetailsRoute` (`details`), `menuExtrasRoute` (`extras`). `comboManagerRoute` (`/combo-manager`) renders `<Navigate to="/regular-menu" />`. `$itemId` is `"new"` for a new dish.
  - `<MenuRow item onOpen onToggle />`: thumbnail, names, price, `role="switch"` with `aria-label="Available: {name}"` (no switch when `archived_at`).

- [ ] **Step 1: Tests** (mock the hooks):
  - renders group headings with counts and a row per item.
  - clicking a row's switch calls the toggle with `{ id, isActive: false }` and does not navigate.
  - clicking a dish row navigates to `/regular-menu/{id}`; clicking a combo row opens the combo pop-up (heading "Edit Combo").
  - typing "60" in the search narrows the rows; no match shows "No items match" with a Reset button.
  - + then "Dish" navigates to `/regular-menu/new`; + then "Combo" opens the pop-up empty.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Page order: `SearchFilterBar` (placeholder "Name, price or tag", `action` = the + button, children = `FilterGroups`), chips, `NightMenuSwitch`, the groups (`MenuRow` list in a `rounded-box bg-base-100 shadow-card` card), skeleton rows while loading, `ErrorState` on error. Sold-out rows: `opacity` on names/price, second line "Sold out · {english}". `NewItemSheet` is a kit `Sheet` titled "New" with two `ChoiceTile`s, Dish and Combo.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): the new Menu list with search, filter and sold-out switches`.

---

### Task 6: The dish draft (layout route)

**Files:**
- Create: `src/components/menu/menuDraft.js`, `src/components/menu/MenuItemEditor.jsx`
- Modify: `src/validations/menuSchema.js` (category enum widened)
- Test: `src/components/menu/__tests__/menuDraft.test.js`, `src/components/menu/__tests__/MenuItemEditor.test.jsx`

**Interfaces:**
- Produces:
  - `toFormValues(item: MenuItem | null)`: form defaults. A new dish gets `category: "Rice"`, `is_active: true`, empty strings and arrays; aliases joined with ", ".
  - `toPayload(values, original)`: `is_regular: true`, `is_combo: false`, aliases split on commas, tags and `quick_note_ids` as arrays; never includes `taste_profile`, `sensitive_ingredients`, `requires_stock_check`, `extras`, `available_extras` or `combo_members`.
  - `shouldBlock({ dirty, from, to, itemId }): boolean`: true when dirty and `to` isn't `/regular-menu/{itemId}` or one of its children.
  - `<MenuItemEditor>`: route component for `$itemId`. It finds the item in `useMenuItems().items` or `.archived`, holds `useForm({ resolver: zodResolver(menuSchema), defaultValues: toFormValues(item) })` in a `FormProvider`, renders `<Outlet />`, and gives children `useMenuItemEditor(): { item, isNew, archived, save(): Promise<void>, saving: boolean }` through context. `save` writes `toPayload`, removes the old photo from storage when `image_url` changed from a non-empty value (`removeImageByUrl("menu_items", old)`, errors only logged), then navigates to `/regular-menu`. It blocks navigation with TanStack `useBlocker` + `shouldBlock`, asking "Discard changes?" (`window.confirm` is fine).
  - `menuSchema.category`: `z.enum(["Salad","Rice","Noodles","Drink","Extra","Snack","Other","Combo","Discontinued"])`.

- [ ] **Step 1: Tests**
  - `toPayload` never has `taste_profile`, `sensitive_ingredients` or `requires_stock_check` keys, even when present in values.
  - `toPayload({ aliases: "khao pad, fried rice", ... }).aliases` equals `["khao pad", "fried rice"]`.
  - `toFormValues({ category: "Discontinued", ... }).category === "Discontinued"`, and `menuSchema` accepts it.
  - `shouldBlock`: `false` for `/regular-menu/abc` → `/regular-menu/abc/quick-notes`; `true` for `→ /regular-menu` and `→ /orders`; `false` when not dirty.
  - `MenuItemEditor` with an unknown id shows "This item isn't on the menu" and a link "Back to Menu".
  - `MenuItemEditor`: typing a name in one child, then rerendering with another child, then the first again, keeps the typed name (the draft lives in the layout).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): dish draft shared across the dish's pages`.

---

### Task 7: The dish page

**Files:**
- Create: `src/components/menu/DishPage.jsx`, `src/components/menu/MenuTrail.jsx`
- Modify: `src/components/common/ImageUpload.jsx` (prop `removeFromStorage = true`; when false, ✕ only clears the value), restyle its ✕ to a neutral round button
- Test: `src/components/menu/__tests__/DishPage.test.jsx`, `src/components/common/__tests__/ImageUpload.test.jsx`

**Interfaces:**
- Consumes: `useMenuItemEditor`, `useFormContext` (Task 6); `useShellHeader` (Task 3).
- Produces: `<MenuTrail parts={[{ label, to? }]} actions={ReactNode} />`: desktop only (`useMediaQuery(DESKTOP)`), links for all parts but the last, `actions` on the right. The phone uses `useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title })`. The title is the English name, else Burmese, else "New dish".

- [ ] **Step 1: Tests**
  - `ImageUpload` with `removeFromStorage={false}`: clicking "Remove photo" calls `onChange("")` and not `removeImageByUrl`.
  - An item with category "Discontinued" shows a selected "Discontinued" chip beside the six categories.
  - A new dish: the Extras row reads "Save the dish first" and isn't a link.
  - An archived dish: inputs are disabled, no Save button, "Restore" and "Delete" shown.
  - "Delete", then "Confirm delete", calls delete with the id and navigates to `/regular-menu`.
  - Tags show without emoji ("Night", not "Night 🌙").
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** per the design's dish-page section and the v2 mockup: Available switch, photo (`ImageUploadField` with `removeFromStorage={false}`), names, price (`Field` with ฿ prefix), category chips, tag chips, the three sub-page rows (`ListRow` with `onClick` navigating to `quick-notes`, `extras`, `details`; values: ticked note labels, extras count from `useMenuExtras`, "Thai name, description"), Archive/Restore and Delete (inline confirm). Phone: sticky footer Save. Desktop: `MenuTrail` with Cancel and Save, two-column grid (fields left; Available, Photo, Archive/Delete right). Validation errors show under their fields.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): the dish page`.

---

### Task 8: Quick notes, More details and Extras pages

**Files:**
- Create: `src/components/menu/QuickNotesPage.jsx`, `src/components/menu/DetailsPage.jsx`, `src/components/menu/ExtrasPage.jsx`
- Modify: `src/components/orders/MenuItemExtrasManager.jsx` (classes only, to sit in a page)
- Test: `src/components/menu/__tests__/QuickNotesPage.test.jsx`, `src/components/menu/__tests__/DetailsPage.test.jsx`

**Interfaces:**
- Consumes: `useMenuItemEditor`, `useFormContext` (Task 6); `MenuTrail`, `useShellHeader` (Tasks 3, 7).
- Produces: the Quick notes page has a search box at the top (the same look as `SearchFilterBar`'s input, no Filter button), placeholder "Search notes". Each page sets the phone header `{ backTo: "/regular-menu/{itemId}", backLabel: <dish title>, title: "Quick notes" | "More details" | "Extras / toppings" }` and the desktop trail `Menu / <dish> / <page>`; Quick notes and More details have a Done button back to the dish.

- [ ] **Step 1: Tests**
  - Quick notes: lists the active notes with their type ("Single choice" / "Multi-select"); ticking one adds its id to the form's `quick_note_ids`; un-ticking removes it.
  - Quick notes search: typing "egg" leaves only notes whose label (or option text) contains it, case-insensitive; ticked notes outside the search stay ticked; no match shows "No notes match".
  - More details: has Thai name, Description, Search words, Vegan and "Must have an add-on"; no taste or allergen fields.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `ExtrasPage` renders `MenuItemExtrasManager menuItemId={itemId}` (its changes save at once, as today); for `new` it redirects to the dish page.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(menu): quick notes, more details and extras pages`.

---

### Task 9: Cleanup and docs

**Files:**
- Delete: `src/components/menu/MenuFormModal.jsx`, `src/components/common/MenuForm.jsx`, `src/components/menu/RegularMenuCard.jsx` (check with grep that nothing else imports them)
- Modify: `docs/overhaul/2026-12-05-codebase-map.md` (Menu section), `docs/overhaul/legacy-ui.md` (note the Menu and Combos pages were replaced on this branch), `docs/overhaul/LOG.md`, `docs/overhaul/CONVERSATION.md`

- [ ] **Step 1:** `grep -rnE "MenuFormModal|common/MenuForm|RegularMenuCard|ComboManager" src` → only expected hits; delete the files.
- [ ] **Step 2:** `npm run lint && npm test && npm run build` → all pass.
- [ ] **Step 3: Commit** `chore(menu): remove the old Menu form, cards and Combo page; docs`.
- [ ] **Step 4:** Push and open the PR into develop (body ends with the Claude Code line). Damian checks on a phone and a computer.
