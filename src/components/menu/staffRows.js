import { countedShared } from "../../utils/menuAvailabilityUtils";
import { matches } from "./menuFilters";

const CATEGORIES = ["Rice", "Noodles", "Salad", "Snack", "Drink", "Extra"];
const COUNT_ORDER = ["count", "left", "cooking", "plenty", null];
const byNeed = (a, b) => COUNT_ORDER.indexOf(a.show) - COUNT_ORDER.indexOf(b.show) || (a.left ?? 0) - (b.left ?? 0);

// What the count button of a counted thing shows: a number, or that it needs one (none yet, or its safe number is sold).
const showOf = (x) =>
	x.state === "cooking" ? "cooking" : x.left != null ? "left" : x.safe_sold != null && x.safe_sold < x.safe_count ? "plenty" : "count";

const plural = (n) => (n === 1 ? "1 dish is off with it" : `${n} dishes are off with it`);

// The staff Menu page (approved mockup 2026-12-27-staff-menu.png, A): each thing once. out: sold out or switched off;
// counts: the dishes staff count; shared: the shared items (asked for by Damian 2026-12-28); folds: everything else by category. A row: off (its own switch is off), recount (its count
// is 0, so a number brings it back), held (names of the shared items keeping a dish off), show (the count button; null: a switch).
export const staffMenu = (items, shared) => {
	const out = [];
	const counts = [];
	const byCategory = {};
	const common = [];

	for (const s of shared) {
		const row = { key: `shared:${s.id}`, kind: "shared", id: s.id, name: s.name_burmese || s.name_english, item: s, off: !s.in_stock, held: "", left: s.left, show: s.counted ? showOf(s) : null };
		row.recount = row.show === "left" && s.left === 0;
		if (row.off || row.recount) {
			const n = items.filter((i) => i.shared_ids?.includes(s.id)).length;
			out.push({ ...row, sub: !row.off && s.state === "out" ? ["Ran out", n && plural(n)].filter(Boolean).join(" · ") : n ? plural(n) : null });
		} else common.push(row);
	}

	for (const i of items) {
		if (!i.is_regular && !i.is_combo) continue;
		const via = countedShared(i, shared);
		const short = via.filter((s) => s.left != null && s.state !== "cooking" && s.left < (s.uses?.[i.id] ?? 1)).map((s) => s.name_burmese);
		const held = [...new Set([...(i.out_by ?? []), ...short])].join(", ");
		const show = i.requires_stock_check && !via.length ? showOf(i) : null;
		const row = { key: `dish:${i.id}`, kind: "dish", id: i.id, name: i.name_burmese || i.name_english, item: i, off: !i.is_active, held, left: i.left, show, sub: held ? `Off with ${held}` : null };
		row.recount = show === "left" && i.left === 0;
		if (row.off || row.recount) out.push(row);
		else if (show) counts.push(row);
		else (byCategory[i.is_combo ? "Combos" : i.category] ||= []).push(row);
	}

	counts.sort(byNeed);
	common.sort(byNeed);
	const other = Object.keys(byCategory).filter((c) => c !== "Combos" && !CATEGORIES.includes(c)).sort();
	const folds = [...CATEGORIES, ...other, "Combos"].filter((c) => byCategory[c]).map((c) => ({ name: c, rows: byCategory[c] }));
	return { out, counts, shared: common, folds };
};

export const staffSearch = (menu, search) => {
	const q = search.trim().toLowerCase();
	return [...menu.out, ...menu.counts, ...menu.shared, ...menu.folds.flatMap((f) => f.rows)].filter((r) => matches(r.item, q));
};
