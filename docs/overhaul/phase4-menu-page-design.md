# Menu page redesign (Phase 4, project 4, page 4)

Branch `feat/phase4-menu-page`. Mockups: `.superpowers/brainstorm/17202-1796990647/content/menu-page-v2.html` (approved), `menu-forms.html` (the nested-page vs sheet comparison).

## Why

The Menu page (`/regular-menu`) is a grid of picture cards. Only 45 of 82 dishes have a photo, so half the grid is "No Image" boxes. There is no search. The add/edit form is a large tabbed pop-up (`MenuFormModal` → `MenuForm`, about 14 fields, plus an Extras tab). Combos live on a separate page (`/combo-manager`), but in the database a combo is just a menu item with `is_combo = true`. Damian wants one Menu page holding dishes and combos, a compact searchable list, and a calmer edit form.

## Goals

- One Menu page for dishes and combos. The Combos page and its sidebar entry go away.
- A compact list: grouped rows, each with a quick sold-out switch.
- Search and Filter, reusing the shared `SearchFilterBar`, `FilterGroups` and `groupChips` (as History and the Quick Note Library do).
- The dish create/edit form as nested pages (full screen on phones, the content area on desktop), not a pop-up or a sheet.
- Desktop: a clickable trail at the top, such as "Menu / Mohinga".

## Non-goals

- Redesigning combos (how they're created, shown in POS and stored). That gets its own brainstorm right after this build. Here, combos only show in the list and keep today's combo pop-up.
- Database changes. None are needed, and none are allowed without Damian's OK.
- The app-wide colour change to bumblebee. It's a separate small PR (see "Related: bumblebee colours").
- Changing what POS shows. The sold-out switch writes the same `is_active` flag as today.

## Anti-goals

- Losing data. Dropped form fields keep their stored values.
- A form that saves half its edits when the user hops between its sub-pages.

## Approaches considered

1. **Bottom sheet** for create/edit, like the order and History sheets. It's consistent with recent pages, but the dish form is long, and Extras/Quick notes would have to swap in place inside the sheet.
2. **Nested pages** (chosen by Damian). The form replaces the list, with "‹ Menu" to go back; Quick notes, Extras and More details are pages one level deeper. There's room for a long form, the browser back button works, and on desktop it fits a page trail.
3. Keep the pop-up, restyled. Rejected: it's the layout we're replacing.

## The list (approved as mocked up)

- **Top bar:** title "Menu" (the app shell's page title). Under it, the shared `SearchFilterBar` (placeholder "Name, price or tag"), then a **+** button (the bar's `action` slot) that asks "Dish or Combo".
- **Night menu switch** (`NightMenuSwitch`, per phone): stays above the list, as today. (Builder's call on exact placement; it isn't in the mockup.)
- **Which items:** non-archived items with `is_regular` or `is_combo` (today's page also keeps to `is_regular`). This hides system rows such as the "Unrecorded extra" placeholder (`is_regular = false`) from the data layer. In production every item is `is_regular` today. *(Claude's call)*
- **Groups:** one per category in `ALL_CATEGORIES` order, then any other categories found in the data, alphabetically (production also has "Discontinued", 15 items). Combos (`is_combo`) form their own "Combos" group, last, whatever their category column says (production combos use category "Combo"). Each group heading shows its count.
- **Row:** a 44px thumbnail (photo, or a plain placeholder), the Burmese name, the English name under it, the price, and the sold-out switch on the right. No tags. A sold-out row is faded and its second line reads "Sold out · English name". Tapping the row opens the item (dish → dish page; combo → today's combo pop-up). Tapping the switch only toggles (`useToggleMenuActive`); it doesn't open the item.
- **Search:** matches the Burmese, English and Thai names, the price (the number as typed, e.g. "60"), tags (keys and display names, e.g. "night" and "Night"), and aliases. Case-insensitive.
- **Filter** (`FilterGroups`, chips via `groupChips`):
  - Category: All, then each category.
  - Type: All, Dishes, Combos.
  - Status: Active (default; not archived), Available, Sold out, Archived.
- **Archived items** show only under Status → Archived. Their row has no switch; its second line reads "Archived". Tapping one opens its page, where Archive becomes Restore.
- **Empty and loading states:** list skeleton rows (`Skeleton`) while loading. When search or filter matches nothing: "No items match" with Reset.
- **Removed:** the picture-card grid (`RegularMenuCard`), the category buttons, the Unavailable pop-up (now Filter → Sold out), the "Showing n of m" line, and the floating + button.

## The dish page (nested)

Routes, under the existing path so stored staff permissions keep working:

| Route | Phone top bar | Desktop trail |
|---|---|---|
| `/regular-menu/new` | ‹ Menu · New dish | Menu / New dish |
| `/regular-menu/$itemId` | ‹ Menu · Mohinga | Menu / Mohinga |
| `/regular-menu/$itemId/quick-notes` | ‹ Mohinga · Quick notes | Menu / Mohinga / Quick notes |
| `/regular-menu/$itemId/extras` | ‹ Mohinga · Extras / toppings | Menu / Mohinga / Extras / toppings |
| `/regular-menu/$itemId/details` | ‹ Mohinga · More details | Menu / Mohinga / More details |

For a new dish the sub-pages sit under `/regular-menu/new/…`. Every part of the desktop trail except the last is a link. The trail uses the English name, falling back to Burmese.

**Dish page, top to bottom:**
- **Available switch** ("Off marks it sold out in POS"). It's part of the form and saves with Save.
- **Photo:** a large preview with a ✕ in the corner to remove it. With no photo, an "Add photo" box opens the existing upload (`ImageUploadField` logic: compression and the upload API).
- **Burmese name, English name** (both required, as in `menuSchema`), **Price** (฿, required, ≥ 0).
- **Category:** single choice from `ALL_CATEGORIES`. If the item's current category isn't in that list (e.g. "Discontinued"), it shows as an extra selected chip, so saving doesn't silently change it.
- **Tags:** multi-choice chips from `MENU_TAGS`, labelled with `MENU_TAG_DISPLAY_NAMES` without emoji (no emoji in the admin UI; the menu-tag emoji were kept "until project 4", per the shell ruling).
- **Rows that open sub-pages:** Quick notes (shows the ticked note names), Extras / toppings (shows the count), More details (shows "Thai name, description").
- **Archive / Restore** and **Delete**: quiet buttons at the bottom of the body. Delete asks to confirm, then returns to the list. Archive and Restore act at once (today's `archiveMenuItem` / `unarchiveMenuItem`) and stay on the page; unsaved edits in the draft stay unsaved, and the Available switch shows the server value afterwards. Archiving also marks the item sold out (today's API), and Restore brings it back still sold out, so it isn't sold by surprise; switch it on when ready. *(Claude's call)*
- **An archived dish's page is read-only** except Restore and Delete, so a Save can't undo the archive's sold-out flag. *(Claude's call)*
- **Footer (phone):** Save. **Desktop:** Cancel and Save at the top right, beside the trail; the form uses two columns (fields on the left; Available, Photo and Archive/Delete on the right), as mocked up.

**Quick notes page:** a search box at the top ("Search notes", matching the label and its options), then every active note template (`useQuickNotes`, `activeNotes`) as a row with a checkbox, its label, and its type ("Single choice" / "Multi-select") plus its options. A footer Done returns to the dish page. The ticks are part of the dish form; they save with the dish's Save.

**More details page:** Thai name, Description, Search words (`aliases`), Vegan, and "Must have an add-on" (`requires_addon`). Done returns to the dish page. Saved with the dish's Save.

**Extras / toppings page:** today's `MenuItemExtrasManager`, restyled into the page. Its changes save at once (as today), so it needs a saved dish: on a new, unsaved dish the Extras row reads "Save the dish first" and doesn't open.

**Form state across sub-pages:** the dish page and its Quick notes / More details sub-pages share one draft. Hopping between them keeps edits, and Save writes everything in one update (`useCreateMenuItem` / `useUpdateMenuItem`). Leaving the dish (‹ Menu, the trail, the browser back past the dish page, or the sidebar) with unsaved changes asks "Discard changes?". After a successful Save, go back to the list. On a failed Save, stay on the page; the shared handler shows the error.

**Dropped from the form:** taste profile and sensitive ingredients (allergens). Their columns and stored values stay: an update must not send or blank them. `requires_stock_check` (set on 11 items, unused in the UI) is likewise left untouched.

## Combos in this build

- Combo rows sit in the "Combos" group with their switch.
- Tapping a combo row, or choosing **+ → Combo**, opens today's combo pop-up (`FixedComboModal`, moved out of `ComboManager.jsx`). Its fields and saving stay as they are. It gains Archive / Restore and Delete (with a confirm) in its footer for an existing combo, because the Combos page held the only Delete for combos and nothing archived them. *(Claude's call)*
- `/combo-manager` redirects to `/regular-menu`; the "Combos" sidebar entry is removed; `MODULE_PATHS.menu` keeps `/regular-menu` and drops `/combo-manager`. `/combo-manager` also leaves the Staff Access settings page (`StaffAccessSettings.jsx`) and `DEFAULT_PERMISSIONS` (`src/api/settings.js`). The stored `sidebar_permissions` row may still list `/combo-manager`; that's harmless and needs no database change. *(Claude's call)*

## Permissions

Device accounts are checked by exact path (`ProtectedRoute`: `allowedPathsFor(...).includes(pathname)`). The nested routes must pass, so the check becomes "the path is an allowed path or starts with one followed by `/`". Admin/staff behaviour is unchanged.

## Reuse

`SearchFilterBar`, `FilterGroups`, `groupChips` (`filterChips.js`), `Button`, `Field` / `fieldStyles`, `Skeleton`, `ErrorState`, `ListRow` (sub-page rows), `ChoiceTile` or the `pick` chip style used elsewhere, `NightMenuSwitch`, `ImageUploadField`'s upload logic, `MenuItemExtrasManager`, the `queries/menu` hooks and `menuSchema`. Don't add a new dependency.

`menuSchema`'s `category` widens to the database's category values (it allows only the six `ALL_CATEGORIES` today, while the database also has Other, Combo and Discontinued), so an item in another category saves unchanged. The picker still offers only `ALL_CATEGORIES` plus the item's own current category. *(Claude's call)*

## Related: bumblebee colours (separate PR, before this build)

Damian wants the app in daisyUI's bumblebee colours instead of the warm tea palette. The palette is one theme block (`@plugin "daisyui/theme"`, `data-theme="shal"`) in `src/index.css`. Swap its colour values to bumblebee's and keep the custom tokens (`--color-muted`, the shadows), retuned to neutral greys. Check for hard-coded colours (e.g. `PaidStamp`, legacy pop-ups). The customer status page (`src/track/track.css`) keeps its own colours. Its own small PR, so Damian can check every page.

## Left to the builder

- Component and file split (follow the History page's pattern: a page component plus `src/components/menu/` pieces and a pure `menuFilters.js`).
- How the shared draft is held (a parent layout route with state, or a small store), as long as the behaviour above holds.
- Exact skeleton count, copy for toasts, and icon choices (lucide).

## Testing

Unit tests for the pure filter/search/grouping function (including price, tag and Thai-name search, archived, unknown categories, combos last), the row switch not opening the item, the dish form draft surviving sub-page hops, the dropped fields not being sent on update, and the device path prefix check. Damian checks the UI by hand (no browser tests).
