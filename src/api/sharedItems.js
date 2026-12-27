import { supabase } from "../services/supabase";
import { run } from "./client";
import { posAct } from "./requests";

// Shared items (dough stick, drumsticks): one switch for something several dishes use.
// Read with the menu (api/menu listMenuItems); these only write.

export const setSharedInStock = (id, inStock) =>
	run(supabase.from("shared_items").update({ in_stock: inStock, updated_at: new Date().toISOString() }).eq("id", id));

// Replaces one side's links: every dish of a shared item, or every shared item of a dish.
// shortcut: delete then insert is two calls, so a failed insert leaves no links; an RPC would make it one.
const relink = async (column, id, rows) => {
	await run(supabase.from("menu_item_shared_items").delete().eq(column, id));
	if (rows.length) await run(supabase.from("menu_item_shared_items").insert(rows));
};

// Left today of a dish that counts itself (null clears it). set_stock starts counting from now.
export const setDishStock = (id, count) => run(supabase.rpc("set_stock", { p_kind: "dish", p_id: id, p_count: count }));

// The staff Menu page's count. ask: the app order question waiting for this dish ({ draft, index }), answered by the same number.
export const setLeft = ({ kind, id, n, ask }) =>
	kind === "shared" ? posAct("stock", { item: id, action: "set", n }) : ask ? posAct("count", { ...ask, n }) : setDishStock(id, n);

export const saveSharedItem = async ({ id, name_burmese, name_english, in_stock, counted, refill, safe_count, dish_ids, uses = {}, stock_count }) => {
	const fields = { name_burmese: name_burmese.trim(), name_english: name_english.trim() || null, in_stock, counted, refill, safe_count: safe_count ?? null, updated_at: new Date().toISOString() };
	const row = id
		? await run(supabase.from("shared_items").update(fields).eq("id", id).select().single())
		: await run(supabase.from("shared_items").insert(fields).select().single());
	await relink("shared_item_id", row.id, dish_ids.map((d) => ({ menu_item_id: d, shared_item_id: row.id, uses: uses[d] ?? 1 })));
	// Only when staff changed Left today: undefined leaves the count running. Through Pillow, as app orders may wait for it.
	if (counted && stock_count !== undefined) await posAct("stock", { item: row.id, action: "set", n: stock_count });
	return row;
};

export const deleteSharedItem = (id) => run(supabase.from("shared_items").delete().eq("id", id));

export const setDishShared = (menuItemId, sharedIds) =>
	relink("menu_item_id", menuItemId, sharedIds.map((s) => ({ menu_item_id: menuItemId, shared_item_id: s })));
