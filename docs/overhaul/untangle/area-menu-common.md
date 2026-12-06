# Untangle scan: menu, combos, images, common code and tests (2026-12-06)

A subagent wrote this as a read-only scan.

## Hidden links

**The category list is written out in 5 places that disagree.**
- `constants.js:1-23` has both `CATEGORY_DISPLAY_NAMES` and `ALL_CATEGORIES`.
- `menuSchema.js:9-19` keeps its own `z.enum` list.
- `waitingTimeUtils.js:16,21` uses a lowercase list that includes `"regular_drinks"`.
- `RegularMenuCard.jsx:10-22` checks for `"Regular"`, `"Regular_Extras"` and `"Regular_Drinks"`, which no longer exist, so every item gets the default badge.
- The literals `"Extra"`, `"Discontinued"` and `"Combo"` are also scattered through the code.

**The "fixed combo" filter is written three times:** `ComboManager.jsx:39`, `NewOrderTab.jsx:212-216` and `menuStore.js:105-111`.

**The extras query and the flattening of its results are written twice:** `menuStore.js:177-210` and `:378-406`.

**The "is this extra inactive?" check exists in four places:** `menuStore.js:198`, `:401`, `menuAvailabilityUtils.js:9` and `AddonSelectionModal.jsx:137,188`.
- **This hides a bug.** The store already drops inactive extras. So when every required add-on is inactive, `available_extras` is empty and `isBaseItemAvailable` reports the item as available. The `requires_addon` guard can never fire.

**Two fetches overwrite the same saved list.** `fetchRegularMenuItems` (`menuStore.js:229-245`) replaces `allMenuItems` with only the regular items, and without extras. ComboManager and MenuItemExtrasManager only fetch when the list is empty. So what those pages see depends on which page was opened first, plus whatever stale copy localStorage kept (`persist`, `:479-485`).

**MenuForm's default values are copied twice:** `MenuForm.jsx:26-63` and `:71-108`. `is_regular = true` is also forced in two places.

**Combo member names are stored as copies.** `combo_members[].name_burmese` and `combo_note_summary` don't change when a member item is renamed.

**The combo form and the menu schema conflict.** ComboManager saves `name_english: ""`, but `menuSchema.js:6` requires at least one character. Combos also show up in Regular Menu, and editing one there fails validation.

**Toasts show twice.** The store toasts on create and update, and the pages toast again (`ComboManager.jsx:168,172`, `RegularMenu.jsx:83`).

**Editing or reordering an extra never refreshes the screen.** `updateMenuItemExtra` only refetches when `updates.menu_item_id` is set (`menuStore.js:452`), and no caller sets it. Reordering also sends one write per item.

## Needless links

**`ImageUpload.jsx:63-96` calls `supabase.storage` directly** from inside a UI component.

**Pages refetch everything after each change**, even though the store already updated its state (`ComboManager.jsx:53,62,173`, `RegularMenu.jsx:80,101,116`). `updateMenuItemById` also runs a needless existence check first (`menuStore.js:280-291`).

**Components take whole lists just to look one item back up.** `MenuItemCard.jsx:4-10` receives all of `allMenuItems` only to find `available_extras` again, and NewOrderTab does the same.

**Some props have a single caller or none.**
- MenuForm's `activeTab` prop is redundant.
- ImageUpload's `placeholder` prop is never read.
- `ImageUploadField.jsx` is a 33-line wrapper with one caller.

**`removeMenuItemExtra` swallows its error** (`menuStore.js:473-476`). The page always shows "removed" and the extra stays on screen.

## Surplus

**The filter code in `menuStore.js` is dead:** `searchQuery`, `activeCategory`, `showActiveOnly`, `showRegularOnly`, `filteredMenus`, `applyFilters` and `resetFilters` (`:12-17`, `:26-102`).

**Other store functions are unused.** `setAllMenuItems` and `setLoading` have no callers. `getActiveFixedCombos` is used only by a test, and it doesn't actually check `is_active`.

**`utils/soundUtils.js` is never imported.**

**`types/database.types.ts` is unused and out of date.** Nothing imports it. Many `menu_items` columns and whole tables are missing from it. `types:gen` uses `--local`, so it was never generated from the production database.

**Three npm packages have no import in `src`:** `@google/genai`, `html2canvas` and `@tanstack/react-router-devtools`. Keep `react-is`, which recharts needs through `vite.config.js`.

**`vite.config.js` `commonjsOptions.include: [/react-is/, /node_modules/]` is redundant**; the second pattern covers the first.

**`RegularMenuCard.jsx:41-49`'s `onError` handler writes `innerHTML`** into a node that React manages.

## Special cases

**Errors are swallowed** at `menuStore.js:437-438`, `:457-460` and `:473-476`, in ImageUpload's remove (`:97-99`), and in the sw.js install step (`:10`).

**ImageUpload deletes the old file before the form is saved** (`:86-96`). If the user cancels, the database still points at a file that's gone. Replacing an image never deletes the old file.

## ComboManager

**What it does.** It is a create/edit/delete page for "fixed" combos. Each combo is stored as a `menu_items` row with:
- `is_combo` and `combo_type='fixed'`
- `combo_members` (JSON with copied names)
- `combo_note_summary`
- `quick_note_ids`

It is reachable at `/combo-manager`, from the sidebar, and through staff access.

**Combos are in use.** The live database has 4 active combos, and they sold 223 units in the last 90 days.

**How combos work at order time.**
- NewOrderTab shows a "Combos" pseudo-category.
- A combo becomes one cart line, and `combo_note_summary` becomes the item note.
- The kitchen ticket prints the combo name plus that note. The note can be overwritten in ItemNoteModal.
- printerService and ActiveOrdersTab have no combo logic.

**Bugs found:**
- **Member availability is never checked.** A combo can still be sold when one of its member items is inactive or out of stock.
- **The editor grid only lists active items.** A member that has gone inactive can't be seen or removed, and it counts as ฿0 in the item total.
- **A price of 0 can't be saved.**
- **Every save wipes four fields:** `image_url`, `description`, `name_thai` and `sensitive_ingredients` (`:244-252`).
- **Deleting a regular item leaves dangling `combo_members`.**
- **Delete uses `window.confirm`** instead of the shared confirmation modal.

## Images and egress

**Upload.** ImageUpload sends the original file: up to 5 MB, with no resize, compression or WebP conversion. It passes no `cacheControl`, so Supabase's default of 1 hour applies.

**Display.**
- The app stores plain public URLs and never uses image transforms.
- **Most images are blocked.** `getSafeImageUrl` (`utils/imageUtils.js:7-13`) returns null for every Supabase storage URL, which is Damian's current block.
- **Three places skip that filter:**
  - `procurement/MarketListItem.jsx:74-75` shows the full-size original.
  - `OrderRequestDetailModal.jsx:352,390` shows the payment slip at full size, twice.
  - ImageUpload's preview loads the image whenever a form opens.

**Service worker.** It caches only same-origin requests, so Supabase images are never cached by it. Its cache also has no size limit.

**Live database (checked read-only).**
- The `menu_items` bucket holds only one file of 0 bytes, yet 44 rows still point at Supabase storage URLs.
- **The menu image files were deleted, but the URLs were left behind.**
- In the last 24 hours the edge logs show no storage requests. Today's traffic is mostly `GET /rest/v1/orders` (about 1,100 a day), `menu_items` and `monthly_sales`.

## Tests

**Weak or can't fail:**
- The "initializes with defaults" tests (customer, bonus, deliveryTrip and waitingTime stores).
- `customerStore.test.js:39`, which sets values and reads them back.
- `menuStore.test.js`, which covers only trivial or dead getters.

**Tied to internals:**
- Chained supabase mocks that copy the exact builder order (waitingTime, deliveryTrip and orderRequest store tests).
- `toHaveBeenCalledWith(payload)` checks that repeat the code's own payload.

**Locks in old data:** `waitingTimeUtils.test.js:14` still uses the old `"Regular_Drinks"` category.

**Real and worth keeping:** `processData.test.js` and the cart math in `orderStore.test.js`.

**Missing tests:** `menuAvailabilityUtils`, `getSafeImageUrl` and combo pricing.

## Proposed structural fixes

**1. One menu module that owns the menu's data shape.**
- A single `fetchMenu()` that always includes extras, with selectors such as `selectFixedCombos`, `selectRegular` and `selectExtrasFor`.
- Delete `fetchRegularMenuItems` and the dead filter code.
- Stop refetching after each change, and show toasts from the pages only.

**2. One category module.** It exports `CATEGORIES`, `isDrinkCategory`, `EXTRA`, `COMBO` and `DISCONTINUED`, and the schema uses `z.enum(CATEGORIES)`.

**3. Compute availability in one place.** Keep inactive extras in the store and mark them. Combos should check their member items.

**4. One image service.**
- On upload, resize client-side to about 800 px and convert to WebP (around 100 KB), with `cacheControl: 31536000`.
- A single `imageUrl(url, {width})` helper for every `<img>`.
- Delete the old file only after a successful save.
- Then drop the blanket block in `getSafeImageUrl`.

**5. Treat combos as data, not copied strings.** Store only the member IDs and work out names and the summary when displaying or printing. Make `name_english` optional for combos.

**6. Delete the surplus.**
- `database.types.ts` (or regenerate it from production and actually use it).
- `soundUtils.js` and `ImageUploadField.jsx`.
- The three unused npm packages.
- Rewrite `menuStore.test` to cover what the fetches return and the availability rules.
