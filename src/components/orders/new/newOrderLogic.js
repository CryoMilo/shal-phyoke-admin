// Pure helpers for the New Order screen (moved out of NewOrderTab so they can be tested).

const ORDER_TYPES = [
	{ value: "dine_in", label: "Dine in" },
	{ value: "takeaway", label: "Takeaway" },
	{ value: "pickup", label: "Pickup" },
	{ value: "delivery", label: "Delivery" },
];

// Delivery is handled by admins; staff take dine-in, takeaway and pickup orders.
export const orderTypesFor = (isAdmin) => (isAdmin ? ORDER_TYPES : ORDER_TYPES.slice(0, 3));

const isNight = (item) => Array.isArray(item.tags) && item.tags.includes("night");
const regulars = (all) => all.filter((i) => i.is_regular && !i.is_combo);
const combos = (all) => all.filter((i) => i.is_combo === true);
const night = (list, on) => (on ? list.filter(isNight) : list);

export const menuCategories = (allMenuItems, isNightMode) => {
	const cats = [...new Set(night(regulars(allMenuItems), isNightMode).map((i) => i.category))];
	return night(combos(allMenuItems), isNightMode).length > 0 ? ["Combos", ...cats] : cats;
};

export const itemsInCategory = (allMenuItems, category, isNightMode) => {
	const list =
		category === "Combos"
			? combos(allMenuItems).map((c) => ({ ...c, isCombo: true }))
			: regulars(allMenuItems).filter((i) => i.category === category);
	return night(list, isNightMode);
};

// Quick search over every dish and combo: Burmese, English and Thai names, and the search words.
export const searchMenu = (allMenuItems, query, isNightMode) => {
	const q = query.trim().toLowerCase();
	if (!q) return [];
	const hit = (i) => [i.name_burmese, i.name_english, i.name_thai, ...(i.aliases ?? [])].some((w) => w && String(w).toLowerCase().includes(q));
	const list = [...regulars(allMenuItems), ...combos(allMenuItems).map((c) => ({ ...c, isCombo: true }))].filter(hit);
	return night(list, isNightMode);
};

export const cartCount = (cart) => cart.reduce((n, l) => n + l.quantity, 0);

export const qtyByMenuItem = (cart) =>
	cart.reduce((acc, l) => ({ ...acc, [l.menu_item_id]: (acc[l.menu_item_id] ?? 0) + l.quantity }), {});

// How many of each dish the cart takes, with the ones inside sets and add-ons.
export const usedByMenuItem = (cart) => {
	const used = qtyByMenuItem(cart);
	for (const l of cart)
		for (const x of [...(l.extras ?? []), ...(l.choices ?? [])]) used[x.menu_item_id] = (used[x.menu_item_id] ?? 0) + l.quantity * (x.quantity ?? 1);
	return used;
};

export const changeDue = (total, received) => {
	if (received === "") return null;
	const diff = (parseFloat(received) || 0) - total;
	return { enough: diff >= 0, amount: Math.round(Math.abs(diff) * 100) / 100 };
};

// Counted dishes: no adding past what is left. One that is cooking has no limit.
export const canAdd = (item, cartQty) => (item.left == null || cartQty < item.left);

