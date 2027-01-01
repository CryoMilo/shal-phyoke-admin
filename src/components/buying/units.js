// The units admins set in Settings > Units. queries/buying.js fills this before any buying page shows, so the texts can use it directly.
let units = new Map();
export const setUnits = (rows) => {
	units = new Map(rows.map((u) => [u.id, u]));
};

const plural = (word) => (word.length < 3 || word.endsWith("s") ? word : word + (/(x|ch|sh)$/.test(word) ? "es" : "s"));
// A unit that isn't there is shown by its id, which is made from its English name.
export const unitIn = (unit, lang, qty = 2) => {
	const u = units.get(unit);
	if (!u) return unit;
	if (lang === "my" || (lang === "th" && u.th)) return u[lang];
	return qty === 1 ? u.en.toLowerCase() : plural(u.en.toLowerCase());
};
export const amountIn = (qty, unit, lang) => `${qty} ${unitIn(unit, lang, qty)}`;

// [id, name] to choose from. current: what an item has now stays in its list.
export const unitOptions = (collection, current) =>
	[...units.values()].filter((u) => (u.collection === collection && !u.removed_at) || u.id === current).map((u) => [u.id, u.en]);

// A new unit's id: its English name, or that with a number when it was used before.
export const unitId = (en, taken) => {
	const base = en.trim().toLowerCase().slice(0, 16).trim();
	let id = base;
	for (let n = 2; taken.includes(id); n++) id = `${base} ${n}`;
	return id;
};
