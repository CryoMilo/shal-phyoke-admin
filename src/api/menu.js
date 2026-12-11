import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";

// Fields screens add to an item; not menu_items columns (combo members are saved with saveComboMembers).
const withoutUiFields = (menuData) => {
	const clean = { ...menuData };
	delete clean.available_extras;
	delete clean.extras;
	delete clean.combo_members;
	return clean;
};

// The whole menu with structured extras and combo members. Archived items are kept apart: every
// screen that sells or edits the menu uses `active`; RegularMenu's Archived filter uses `archived`.
export const listMenuItems = async () => {
	const [items, links, members] = await Promise.all([
		run(
			supabase
				.from("menu_items")
				.select("*")
				.order("is_regular", { ascending: false })
				.order("category")
				.order("name_burmese")
		),
		run(
			supabase
				.from("menu_item_extras")
				.select("*, extra_item:extra_item_id(id, name_burmese, name_english, is_active, archived_at)")
				.eq("is_active", true)
				.order("sort_order")
		),
		run(supabase.from("combo_members").select("combo_id, member_item_id, quantity, position").order("position")),
	]);

	const byId = Object.fromEntries((items || []).map((i) => [i.id, i]));
	const extrasOf = {};
	for (const l of links || []) {
		const x = l.extra_item;
		if (!x || !x.is_active || x.archived_at) continue;
		(extrasOf[l.menu_item_id] ||= []).push({
			id: x.id,
			name_burmese: x.name_burmese,
			name_english: x.name_english,
			unit_price: Number(l.additional_price || 0),
			max_quantity: l.max_quantity,
			is_active: x.is_active,
		});
	}
	const membersOf = {};
	for (const m of members || []) {
		(membersOf[m.combo_id] ||= []).push({
			menu_item_id: m.member_item_id,
			name_burmese: byId[m.member_item_id]?.name_burmese,
			quantity: m.quantity,
			position: m.position,
		});
	}
	const all = (items || []).map((item) => ({
		...item,
		extras: extrasOf[item.id] || [],
		combo_members: membersOf[item.id] || [],
	}));
	return { active: all.filter((i) => !i.archived_at), archived: all.filter((i) => i.archived_at) };
};

export const createMenuItem = (menuData) =>
	run(supabase.from("menu_items").insert([withoutUiFields(menuData)]).select().maybeSingle());

export const updateMenuItem = async (id, menuData) => {
	const rows = await run(supabase.from("menu_items").update(withoutUiFields(menuData)).eq("id", id).select());
	if (!rows?.length) throw new ApiError("Menu item not found");
	return rows[0];
};

export const deleteMenuItem = async (id) => {
	try {
		await run(supabase.from("menu_items").delete().eq("id", id));
	} catch (e) {
		// 23503: order lines point at it (order_lines.menu_item_id is on delete restrict).
		if (e.code === "23503") throw new ApiError("This item has sales history. Archive it instead.", { cause: e, code: e.code });
		throw e;
	}
};

export const archiveMenuItem = (id) =>
	run(supabase.from("menu_items").update({ archived_at: new Date().toISOString(), is_active: false }).eq("id", id));

export const unarchiveMenuItem = (id) => run(supabase.from("menu_items").update({ archived_at: null }).eq("id", id));

export const setMenuItemActive = (id, isActive) =>
	run(supabase.from("menu_items").update({ is_active: isActive }).eq("id", id));

// Replaces a combo's members: [{ menu_item_id, quantity? }] in order.
export const saveComboMembers = async (comboId, members) => {
	await run(supabase.from("combo_members").delete().eq("combo_id", comboId));
	if (members.length === 0) return;
	await run(
		supabase.from("combo_members").insert(
			members.map((m, i) => ({ combo_id: comboId, member_item_id: m.menu_item_id, quantity: m.quantity || 1, position: i + 1 }))
		)
	);
};

// The extras linked to one item (the dish page's ExtrasSheet), active links to active items only.
export const listExtras = async (menuItemId) => {
	const data = await run(
		supabase
			.from("menu_item_extras")
			.select("*, extra_item:extra_item_id (id, name_burmese, name_english, price, category, is_active)")
			.eq("menu_item_id", menuItemId)
			.eq("is_active", true)
			.order("sort_order")
	);
	return (data || [])
		.filter((extra) => extra.extra_item && extra.extra_item.is_active)
		.map((extra) => ({ ...extra, name_burmese: extra.extra_item.name_burmese, name_english: extra.extra_item.name_english }));
};

export const addExtra = (extraData) => run(supabase.from("menu_item_extras").insert([extraData]).select().single());

export const updateExtra = (id, updates) => run(supabase.from("menu_item_extras").update(updates).eq("id", id));

export const removeExtra = (id) => run(supabase.from("menu_item_extras").update({ is_active: false }).eq("id", id));
