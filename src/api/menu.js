import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";
import { countedShared } from "../utils/menuAvailabilityUtils";

// Fields screens add to an item; not menu_items columns (combo steps are saved with saveComboSteps).
const withoutUiFields = (menuData) => {
	const clean = { ...menuData };
	delete clean.available_extras;
	delete clean.extras;
	delete clean.combo_steps;
	return clean;
};

// The whole menu with structured extras and combo steps. Archived items are kept apart: every
// screen that sells or edits the menu uses `active`; RegularMenu's Archived filter uses `archived`.
// Shared items: each item gets `shared_ids` and `out_by` (Burmese names of its shared items that are
// out); `shared` lists the shared items with the dishes that use them.
export const listMenuItems = async () => {
	const [items, links, steps, sharedRows, uses] = await Promise.all([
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
		run(
			supabase
				.from("combo_steps")
				.select("id, combo_id, label, min_pick, max_pick, position, combo_step_options(menu_item_id, extra_price, quantity, is_default, position)")
				.order("position")
		),
		run(supabase.from("shared_items").select("*").order("name_burmese")),
		run(supabase.from("menu_item_shared_items").select("menu_item_id, shared_item_id, uses")),
	]);

	const sharedById = Object.fromEntries((sharedRows || []).map((s) => [s.id, s]));
	const sharedOf = {};
	const dishesOf = {};
	for (const u of uses || []) {
		(sharedOf[u.menu_item_id] ||= []).push(u.shared_item_id);
		(dishesOf[u.shared_item_id] ||= []).push(u.menu_item_id);
	}
	const usesOf = {};
	for (const u of uses || []) (usesOf[u.shared_item_id] ||= {})[u.menu_item_id] = u.uses ?? 1;
	const outBy = (id) => (sharedOf[id] || []).filter((s) => sharedById[s] && !sharedById[s].in_stock).map((s) => sharedById[s].name_burmese);

	const byId = Object.fromEntries((items || []).map((i) => [i.id, i]));
	const extrasOf = {};
	for (const l of links || []) {
		const x = l.extra_item;
		if (!x || !x.is_active || x.archived_at || outBy(x.id).length) continue;
		(extrasOf[l.menu_item_id] ||= []).push({
			id: x.id,
			name_burmese: x.name_burmese,
			name_english: x.name_english,
			unit_price: Number(l.additional_price || 0),
			max_quantity: l.max_quantity,
			is_active: x.is_active,
		});
	}
	const stepsOf = {};
	for (const st of steps || []) {
		(stepsOf[st.combo_id] ||= []).push({
			id: st.id,
			label: st.label,
			min_pick: st.min_pick,
			max_pick: st.max_pick,
			position: st.position,
			options: [...(st.combo_step_options || [])]
				.sort((a, b) => a.position - b.position)
				.map((o) => ({
					menu_item_id: o.menu_item_id,
					name_burmese: byId[o.menu_item_id]?.name_burmese,
					name_english: byId[o.menu_item_id]?.name_english,
					extra_price: Number(o.extra_price || 0),
					quantity: o.quantity,
					is_default: o.is_default,
				})),
		});
	}
	const all = (items || []).map((item) => ({
		...item,
		extras: extrasOf[item.id] || [],
		combo_steps: stepsOf[item.id] || [],
		shared_ids: sharedOf[item.id] || [],
		out_by: outBy(item.id),
	}));
	const shared = (sharedRows || []).map((s) => ({ ...s, dish_ids: dishesOf[s.id] || [], uses: usesOf[s.id] || {} }));
	return { active: all.filter((i) => !i.archived_at), archived: all.filter((i) => i.archived_at), shared };
};

// Puts stock_left() on the menu. A dish: `left` (null: not counted, or cooking), `kept` for app orders,
// `cook_until` while something in it cooks, `out`: "today" or "soon" (ran out, nobody has answered yet).
// It has what its scarcest counted item has: its counted shared items, else itself (as stock_sources does).
// `safe_sold`: sold of its safe number so far (stock_safe), null when it has none or is counted.
export const withStock = (menu, rows, safeRows) => {
	const sold = Object.fromEntries((safeRows ?? []).map((r) => [`${r.kind}:${r.source_id}`, r.sold]));
	const by = Object.fromEntries((rows ?? []).map((r) => [`${r.kind}:${r.source_id}`, r]));
	const usesOf = Object.fromEntries((menu.shared ?? []).map((s) => [s.id, s.uses ?? {}]));
	const dish = (item) => {
		const via = countedShared(item, menu.shared);
		const sources = via.length
			? via.map((s) => [by[`shared:${s.id}`], usesOf[s.id]?.[item.id] ?? 1])
			: [[by[`dish:${item.id}`], 1]];
		const counted = sources.filter(([r]) => r).map(([r, uses]) => ({ r, left: Math.floor(r.left / uses), kept: Math.floor(r.kept / uses) }));
		const cooking = counted.filter((c) => c.r.state === "cooking").map((c) => c.r.cook_until);
		const least = counted.filter((c) => c.r.state !== "cooking").sort((a, b) => a.left - b.left)[0];
		return {
			...item,
			safe_sold: sold[`dish:${item.id}`] ?? null,
			left: least?.left ?? null,
			kept: least?.kept ?? 0,
			cook_until: cooking.sort().at(-1) ?? null,
			out: least?.left === 0 ? (least.r.state === "out" ? "soon" : "today") : null,
		};
	};
	return {
		...menu,
		active: menu.active.map(dish),
		archived: menu.archived.map(dish),
		shared: (menu.shared ?? []).map((s) => {
			const r = by[`shared:${s.id}`];
			return { ...s, safe_sold: sold[`shared:${s.id}`] ?? null, left: r?.left ?? null, state: r?.state ?? null, cook_until: r?.cook_until ?? null };
		}),
	};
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

// Saves a combo's steps in one call (steps keep their ids): [{ id?, label, min_pick, max_pick,
// options: [{ menu_item_id, extra_price, quantity, is_default }] }] in order.
export const saveComboSteps = (comboId, steps) =>
	run(
		supabase.rpc("save_combo_steps", {
			p_combo_id: comboId,
			p_steps: steps.map((s) => ({
				id: s.id || null,
				label: s.label,
				min_pick: s.min_pick,
				max_pick: s.max_pick,
				options: s.options.map((o) => ({
					menu_item_id: o.menu_item_id,
					extra_price: Number(o.extra_price || 0),
					quantity: o.quantity || 1,
					is_default: Boolean(o.is_default),
				})),
			})),
		})
	);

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
