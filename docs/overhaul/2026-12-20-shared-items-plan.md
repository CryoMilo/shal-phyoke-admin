# Shared items: implementation plan

Spec: `docs/overhaul/2026-12-20-shared-items-design.md` (approved). Mockup: `docs/overhaul/mockups/2026-12-20-shared-items.html` (approved 2026-12-20). Branch `feat/shared-items` off `develop`; the Pillow line goes on `feat/messenger-bot`. Executed inline.

## Global constraints
- Local stack only; production with Damian's go in closed hours. Migration tested with `supabase test db`.
- A dish is orderable only if its own `is_active` is on, it isn't archived, and every shared item it uses is in stock. The dish's own switch is never written by a shared item.
- Build matches the mockup.

## Task 1: Migration `20261222100300_shared_items.sql` + `supabase/tests/database/shared_items.test.sql`
- `shared_items (id, name_burmese, name_english, in_stock bool default true, updated_at)`; `menu_item_shared_items (menu_item_id → menu_items on delete cascade, shared_item_id → shared_items on delete cascade, pk both)`.
- RLS like menu_items: shop accounts read; `can_use('menu')` writes. Anon nothing.
- Test: staff with menu access can switch one; a link cascades away when the shared item is deleted; anon reads nothing.

## Task 2: Availability in the app
- `listMenuItems` also reads shared items and links; each item gets `out_by: string[]` (Burmese names of its shared items that are out) and `shared_ids`. Also returns `shared` (items with their dish ids).
- `isBaseItemAvailable`, `comboLogic` `isAvailable`, ComboSheet/ComboPage `sellable` and the extras list treat `out_by.length` as out. POS card reason "Out: <name>". MenuRow shows "Out: <name>" dimmed; the Sold out filter includes held-off dishes.
- Tests: menuAvailabilityUtils, comboLogic, MenuPanel, api extras.

## Task 3: Screens
- Menu page: Shared items card under Night menu (rows: names, "N dishes use it" / Out tag "N dishes off", switch), "+ Add shared item", help line. Shared item sheet: names, In stock switch, Used by (remove ×, + Add a dish via the dish picker), Delete, Save.
- Dish page: "Uses" row (New tag) opening a picker of shared items; the Available card says "On, but out while <name> is out".
- Tests: switching a shared item saves in_stock false; the sheet saves names and dishes; the dish page row lists its shared items.

## Task 4: Pillow (`feat/messenger-bot`)
- `dishes()` reads shared items; a dish held off goes in a new `heldBy` bucket of `matchItems` with its shared item name.
- Line: `{items}လေးမရတော့ပါဘူးရှင့်\n{shared}လေးကုန်သွားလို့ပါ`, one per shared item, items joined with ၊; English draft "Sorry, {items} isn't available\nWe've run out of {shared}". Other dishes in the order: the usual follow-up line after it.
- Tests in flow/lines tests.

## Closing checks
`npx vitest run`, `npm run lint`, `supabase test db`, `npx vite build`.
