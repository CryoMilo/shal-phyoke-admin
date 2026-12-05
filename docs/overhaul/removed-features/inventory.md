# Inventory management (DRAFT, not removed yet)

## 1. Purpose

Stock items with units and default vendors, plus recipes, bill-of-materials explosion, stock audits and kitchen prep logs.

**Live data:**
- `inventory_items` has 88 rows. The newest was added 265 days ago.
- `recipes`, `recipe_components`, `inventory_stock_audits`, `kitchen_prep_logs` and `item_unit_conversions` are all empty (0 rows).
- `measurement_units` has 18 rows.

## 2. Screens and routes

- **Route:** `/inventory-items` (or similar), plus its sidebar and staff-access entries.

## 3. Code

- **Page:** `src/pages/InventoryItems.jsx`, which also imports the procurement store.
- **Store:** `src/stores/inventoryStore.js`.
- **Components:** `src/components/inventory/*`.
- **Shared images:** `ImageUpload.jsx`'s default bucket is `inventory-images`. When this feature goes, make the menu form pass its bucket explicitly.

## 4. Database

**Tables to drop, with their foreign keys:**
- **`inventory_items`:**
  - `default_vendor_id` → `vendors`
  - The RLS policies include public SELECT/INSERT/UPDATE/DELETE.
- **`inventory_stock_audits`:**
  - `inventory_item_id` → `inventory_items` (cascade)
  - `audited_by` → `auth.users`
- **`item_unit_conversions`:**
  - `inventory_item_id` → `inventory_items` (cascade)
  - `unit_code` → `measurement_units`
- **`kitchen_prep_logs`:**
  - `recipe_id` → `recipes` (cascade)
  - `recorded_by` → `auth.users`
- **`recipes`:**
  - **`menu_item_id` → `menu_items`.** This is the only foreign key into a table that stays. The table is empty, so dropping `recipes` is safe.
  - `yield_unit` → `measurement_units`
- **`recipe_components`:**
  - links to `recipes` (parent cascade, sub restrict)
  - links to `inventory_items` (restrict)
  - links to `measurement_units`
- **`measurement_units`:** a lookup table.
- **`vendors`:** shared with procurement. Drop it last.

**Functions and triggers to drop:**
- `explode_recipe_bom(uuid)`: SECURITY DEFINER, callable by any signed-in user.
- `check_recipe_cycle()`, with its trigger `trg_prevent_recipe_cycle` on `recipe_components`.

**Enum:** `ingredient_category`, if no other table uses it.

**Cron jobs and realtime:** none.

## 5. Links to features that stay

- **`recipes.menu_item_id` → `menu_items`:** the table is empty, so this is safe.
- **`menu_items.requires_stock_check`:** NOT part of inventory. It belongs to the QR order stock check (`order_requests.stock_status`), so keep it.

## 6. Data export

To do: export `inventory_items` (88 rows) and `measurement_units`.

## 7. Removal steps

To do. Remove this after procurement.
