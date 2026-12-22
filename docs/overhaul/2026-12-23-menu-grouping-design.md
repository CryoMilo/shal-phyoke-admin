# Menu grouping (design, 2026-12-23)

## Why
Zalone and Fatty Rice are several real menu items (one per flavour or curry). The POS and the Order App list each one separately, so the menu is long and the two apps feel different. Damian's idea: list them as one entry and pick the flavour in the pop-up.

## What it is
- Real items stay as they are (own price, own add-ons, own stock). Each can have an optional **group name**, e.g. "Zalone".
- POS and Order App lists show one entry per group instead of its items. Tapping it opens the pop-up: **pick one item, then that item's add-ons**. The cart gets the real item, exactly as if it had been tapped directly.

## Rules (Damian, 2026-12-23)
- **Nothing picked when the pop-up opens**: the add button stays off until a flavour is chosen.
- **Only items of the same category can share a group**, and the group entry sits in that category.
- The pop-up **uses the same sheet as the add-on choice pop-ups**: the POS add-on/combo sheet in the POS, the dish sheet in the Order App.

## My calls (from the brainstorm, not objected to)
- The entry shows the lowest price as "from ฿40"; sold out only when every item is; a sold-out item is struck through in the pop-up.
- An item's add-ons appear only after it is picked (flavours can have different add-ons).
- One group per item. A group with one item left shows as that plain item.
- The group name is one name, shown as typed in both languages.
- Sets are untouched (their steps list real items). POS search still finds each item by its own name.

## Approaches considered
1. **Group name on menu items (chosen).** One nullable column, grouping done in the lists. Orders, order_lines, stock checks, tickets, print-bridge, reports and Pillow are unchanged.
2. A new "stepped" item type built on combo_steps: one dish with required choices. Dropped: a new type in the editor and in both apps, curries would need hidden items, and reports would change.
3. Flavours as plain text choices on one item. Dropped: no per-flavour stock or reporting.

## What changes
- Migration: `menu_items.group_name text null`, with a check that items sharing a group share a category (trigger), and the group name returned where the menu is read (order_page_menu).
- Admin menu editor: a "Group" field (type a name or pick one already used in that category).
- POS new-order menu and Order App lists: fold items by group; the pop-up gets a "pick one" row at the top.

## Left to the builder
Exact field placement in the editor, the copy for "from ฿", and tests: a grouping helper in each app, the category check in pgTAP.
