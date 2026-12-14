// Daily expenses (phase4-expenses-design.md): ranges, day groups, the month grid and labels.
// Days are Bangkok date strings, "yyyy-MM-dd".
import { toBangkokDateString } from "./dateUtils";
import { isCoinBuy } from "./cashNotes";
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

const day = (d) => format(d, "yyyy-MM-dd");
const WEEK = { weekStartsOn: 1 };

export const rangeFor = (mode, anchor) => {
	const d = parseISO(anchor);
	if (mode === "day") return { from: anchor, to: anchor, label: format(d, "EEE d MMM") };
	if (mode === "week") {
		const a = startOfWeek(d, WEEK);
		const b = endOfWeek(d, WEEK);
		const label = a.getMonth() === b.getMonth() ? `${format(a, "d")} – ${format(b, "d MMM")}` : `${format(a, "d MMM")} – ${format(b, "d MMM")}`;
		return { from: day(a), to: day(b), label };
	}
	return { from: day(startOfMonth(d)), to: day(endOfMonth(d)), label: format(d, "MMMM yyyy") };
};

export const shiftAnchor = (mode, anchor, dir) => {
	const d = parseISO(anchor);
	return day(mode === "day" ? addDays(d, dir) : mode === "week" ? addWeeks(d, dir) : addMonths(d, dir));
};

const amount = (r) => Number(r.amount) || 0;

// Coin buys stay listed but out of the totals: the money is still in the shop, as coins.
export const rangeTotals = (rows) => {
	const spent = rows.filter((r) => !isCoinBuy(r));
	return { total: spent.reduce((s, r) => s + amount(r), 0), count: spent.length };
};

export const groupByDay = (rows) => {
	const days = new Map();
	for (const r of [...rows].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))) {
		if (!days.has(r.date)) days.set(r.date, []);
		days.get(r.date).push(r);
	}
	return [...days.entries()]
		.sort((a, b) => b[0].localeCompare(a[0]))
		.map(([date, list]) => ({ date, ...rangeTotals(list), rows: list }));
};

// The month as weeks of 7, Monday first; null pads the days outside the month.
export const monthGrid = (anchor) => {
	const first = startOfMonth(parseISO(anchor));
	const last = endOfMonth(first);
	const cells = [...Array((first.getDay() + 6) % 7).fill(null)];
	for (let d = first; d <= last; d = addDays(d, 1)) cells.push(day(d));
	while (cells.length % 7) cells.push(null);
	return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
};

// A calendar day shows up to 3 pills; with more, 2 and "See n more".
export const dayPills = (rows) => (rows.length > 3 ? { pills: rows.slice(0, 2), more: rows.length - 2 } : { pills: rows, more: 0 });

// Old pages may still write "bank" until they reload, so anything but the drawer is a transfer.
export const paidFromLabel = (v) => (v === "cash_drawer" ? "Cash drawer" : "Admin transfer");

export const expenseName = (r) => (r.description || r.category || "Expense").trim();

// The Dashboard's breakdown: by name (case and spaces ignored), the top 5, then Other.
export const expenseBreakdown = (rows, top = 5) => {
	const byKey = new Map();
	for (const r of rows) {
		const key = expenseName(r).toLowerCase();
		const e = byKey.get(key) ?? { name: expenseName(r), total: 0 };
		e.total += amount(r);
		byKey.set(key, e);
	}
	const sorted = [...byKey.values()].sort((a, b) => b.total - a.total);
	const out = Object.fromEntries(sorted.slice(0, top).map((e) => [e.name, e.total]));
	const rest = sorted.slice(top).reduce((s, e) => s + e.total, 0);
	if (rest > 0) out.Other = rest;
	return out;
};

export const dayTitle = (date, today = toBangkokDateString()) =>
	date === today ? "Today" : date === shiftAnchor("day", today, -1) ? "Yesterday" : format(parseISO(date), "EEE d MMM");
