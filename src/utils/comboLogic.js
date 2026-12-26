// Combos as steps (phase4-combos-design.md): what's picked by default, whether the combo can be
// sold, and what it costs. Shared by the combo builder, the POS combo sheet and the cart.
// A combo: { price, combo_steps: [{ id, label, min_pick, max_pick, options: [{ menu_item_id,
// extra_price, quantity, is_default }] }] }. byId: menu item id → menu item.

import { setStock } from "./setStock";

const isAvailable = (item) => Boolean(item && item.is_active && !item.archived_at && !item.out_by?.length);
const steps = (combo) => combo?.combo_steps || [];

// Each step's default picks that can be sold; a one-option step needs no default flag.
export const defaultPicks = (combo, byId) =>
	Object.fromEntries(
		steps(combo).map((s) => {
			const options = s.options || [];
			const wanted = options.length === 1 ? options : options.filter((o) => o.is_default);
			return [s.id, wanted.filter((o) => isAvailable(byId[o.menu_item_id])).slice(0, s.max_pick).map((o) => o.menu_item_id)];
		})
	);

// Sold out when a step has fewer sellable dishes than it needs; the reason names the first dish out.
export const comboAvailability = (combo, byId) => {
	for (const s of steps(combo)) {
		const options = s.options || [];
		if (options.filter((o) => isAvailable(byId[o.menu_item_id])).length < s.min_pick) {
			const out = byId[options.find((o) => !isAvailable(byId[o.menu_item_id]))?.menu_item_id];
			return { available: false, reason: out ? `${out.name_burmese || out.name_english} is out` : `${s.label} has no dishes` };
		}
	}
	return { available: true, reason: null };
};

// How many sets today's counts allow, its wait, or why it ran out. used: menu item id → how many the cart already takes.
export const comboStock = (combo, byId, used = {}) =>
	setStock([
		{ min: 1, options: [combo] },
		...steps(combo).map((s) => ({
			min: s.min_pick,
			options: (s.options || []).map((o) => {
				const d = byId[o.menu_item_id];
				const left = d?.left == null ? null : Math.max(0, Math.floor((d.left - (used[o.menu_item_id] ?? 0)) / (o.quantity || 1)));
				return { off: !isAvailable(d), left, cook_until: d?.cook_until, out: d?.out };
			}),
		})),
	]);

export const picksValid = (combo, picks) =>
	steps(combo).every((s) => {
		const chosen = picks?.[s.id] || [];
		const ids = new Set((s.options || []).map((o) => o.menu_item_id));
		return chosen.length >= s.min_pick && chosen.length <= s.max_pick && new Set(chosen).size === chosen.length && chosen.every((id) => ids.has(id));
	});

const optionOf = (step, id) => (step.options || []).find((o) => o.menu_item_id === id);

// The combo price plus each pick's charge (a charge is per pick, per combo).
export const comboUnitPrice = (combo, picks) =>
	steps(combo).reduce(
		(sum, s) => sum + (picks?.[s.id] || []).reduce((n, id) => n + Number(optionOf(s, id)?.extra_price || 0), 0),
		Number(combo?.price || 0)
	);

// What the default dishes would cost on their own, for "Dishes ฿X · saves ฿Y".
export const dishesTotal = (combo, byId) => {
	const picks = defaultPicks(combo, byId);
	return steps(combo).reduce(
		(sum, s) => sum + (picks[s.id] || []).reduce((n, id) => n + Number(byId[id]?.price || 0) * (optionOf(s, id)?.quantity || 1), 0),
		0
	);
};

export const stepSummary = (step) => {
	const n = (step.options || []).length;
	if (n <= 1) return "Fixed dish";
	return step.min_pick === step.max_pick ? `Pick ${step.max_pick} of ${n}` : `Pick ${step.min_pick}–${step.max_pick} of ${n}`;
};

// Why a combo's steps can't be saved yet, or null. Mirrors save_combo_steps.
export const stepsError = (steps) => {
	if (!steps?.length) return "Add at least one step";
	for (const s of steps) {
		const n = (s.options || []).length;
		if (!s.label?.trim()) return "Every step needs a name";
		if (n === 0) return `${s.label} has no dishes`;
		if (s.min_pick > s.max_pick) return `${s.label}: "at least" is more than "at most"`;
		if (s.max_pick > n) return `${s.label} picks more than it offers`;
	}
	return null;
};
