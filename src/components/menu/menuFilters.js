import { ALL_CATEGORIES, CATEGORY_DISPLAY_NAMES, MENU_TAG_DISPLAY_NAMES } from "../../constants";

// The admin UI shows no emoji; the shared display names still carry them for POS.
export const plainLabel = (s) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, "").trim();
export const categoryLabel = (c) => plainLabel(CATEGORY_DISPLAY_NAMES[c] ?? c);
export const tagLabel = (t) => plainLabel(MENU_TAG_DISPLAY_NAMES[t] ?? t);

export const MENU_FILTER_GROUPS = [
	{
		key: "category",
		label: "Category",
		wrap: true,
		options: [{ value: "all", label: "All" }, ...ALL_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))],
	},
	{
		key: "type",
		label: "Type",
		options: [
			{ value: "all", label: "All" },
			{ value: "dishes", label: "Dishes" },
			{ value: "combos", label: "Combos" },
		],
	},
	{
		key: "status",
		label: "Status",
		options: [
			{ value: "active", label: "Active" },
			{ value: "available", label: "Available" },
			{ value: "sold_out", label: "Sold out" },
			{ value: "archived", label: "Archived" },
		],
	},
];

export const defaultMenuFilters = () => ({ category: "all", type: "all", status: "active" });

export const menuChips = (filters) => {
	const defaults = defaultMenuFilters();
	return MENU_FILTER_GROUPS.filter((g) => filters[g.key] !== defaults[g.key]).map((g) => ({
		key: g.key,
		label: g.options.find((o) => o.value === filters[g.key])?.label ?? filters[g.key],
	}));
};

export const matches = (item, q) => {
	if (!q) return true;
	const price = Number(item.price);
	const words = [
		item.name_burmese,
		item.name_english,
		item.name_thai,
		Number.isFinite(price) ? String(price) : "",
		...(item.tags ?? []).flatMap((t) => [t, tagLabel(t)]),
		...(item.aliases ?? []),
	];
	return words.some((w) => w && String(w).toLowerCase().includes(q));
};

const STATUS = {
	active: () => true,
	available: (i) => i.is_active && !i.out_by?.length,
	sold_out: (i) => !i.is_active || i.out_by?.length > 0,
	archived: () => true,
};

// The list's sections: categories in menu order, other categories (e.g. Discontinued) A–Z, combos last.
export const menuGroups = (items, archived, search, filters) => {
	const q = search.trim().toLowerCase();
	const pool = filters.status === "archived" ? archived : items;
	const shown = pool.filter(
		(i) =>
			(i.is_regular || i.is_combo) &&
			STATUS[filters.status](i) &&
			(filters.type === "all" || (filters.type === "combos") === Boolean(i.is_combo)) &&
			(filters.category === "all" || i.category === filters.category) &&
			matches(i, q),
	);

	const byKey = new Map();
	for (const i of shown) {
		const key = i.is_combo ? "combos" : i.category;
		if (!byKey.has(key)) byKey.set(key, []);
		byKey.get(key).push(i);
	}
	const rank = (k) => (k === "combos" ? [2, ""] : ALL_CATEGORIES.includes(k) ? [0, ALL_CATEGORIES.indexOf(k)] : [1, k]);
	return [...byKey.keys()]
		.sort((a, b) => {
			const [ra, sa] = rank(a);
			const [rb, sb] = rank(b);
			return ra - rb || (typeof sa === "number" ? sa - sb : String(sa).localeCompare(String(sb)));
		})
		.map((key) => ({ key, label: key === "combos" ? "Combos" : categoryLabel(key), items: byKey.get(key) }));
};
