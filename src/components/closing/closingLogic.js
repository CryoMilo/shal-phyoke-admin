import { formatBangkokTime, toBangkokDateString } from "../../utils/dateUtils";
import { countedShared } from "../../utils/menuAvailabilityUtils";

// none: "not made", no longer offered (Damian, 2026-12-29); older reports still show it.
export const STATES = { out: "ကုန်", left: "ကျန်", none: "–" };
export const isPot = (item) => /^pots?$/i.test((item.unit ?? "").trim());

// Days are "2026-12-28" keys. The shop's day turns at 07:00 with the stock counts (closing_day() in the database).
export const shopDay = (now = new Date()) => toBangkokDateString(new Date(now.getTime() - 7 * 3_600_000));
const at = (day) => new Date(`${day}T00:00:00Z`);
const add = (day, n) => new Date(at(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const label = (day, opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(at(day)).replace(",", "");
const DAY = { day: "numeric", month: "short" };
export const dayLabel = (day) => label(day, { weekday: "short", ...DAY });
export const columnLabel = (day) => label(day, { weekday: "short", day: "numeric" });

const isOpen = (day, openingDays) => openingDays.includes(at(day).getUTCDay());

// The next day the shop opens, one way or the other; null past today.
// shortcut: a report from a day the shop is usually closed is skipped here (the computer's week shows it).
export const stepDay = (day, by, openingDays, today) => {
	for (let i = 1; i <= 7; i++) {
		const next = add(day, by * i);
		if (next > today) return null;
		if (next === today || isOpen(next, openingDays)) return next;
	}
	return null;
};

export const weekStart = (end) => add(end, -6);
export const weekBefore = (end) => add(end, -7);
export const weekAfter = (end) => add(end, 7);
export const weekDays = (end, openingDays, reported) =>
	Array.from({ length: 7 }, (_, i) => add(end, -i)).filter((d) => isOpen(d, openingDays) || reported.includes(d));
export const rangeLabel = (end) => {
	const start = weekStart(end);
	return start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8))}–${label(end, DAY)}` : `${label(start, DAY)} – ${label(end, DAY)}`;
};

export const savedLine = (report, day) => {
	const on = shopDay(new Date(report.saved_at)) === day ? "" : `${label(toBangkokDateString(report.saved_at), DAY)} `;
	return `Saved by ${report.saved_name ?? "someone"}, ${on}${formatBangkokTime(report.saved_at)}`;
};

// "၁/၃" -> "1/3"; "" when empty; null when it isn't an amount (save_closing checks the same).
const AMOUNT = /^(\d{1,4}(\.\d{1,2})?|(\d{1,3} )?\d{1,2}\/[1-9]\d?)$/;
export const amountOf = (text) => {
	const t = String(text ?? "").replace(/[၀-၉]/g, (d) => d.charCodeAt(0) - 0x1040).trim();
	return t === "" || AMOUNT.test(t) ? t : null;
};

// Fraction buttons: "2" + 1/2 -> "2 1/2"; another fraction replaces it, the same one again takes it off.
const partsOf = (text) => {
	const [, whole = "", fraction = ""] = (amountOf(text) ?? "").match(/^(?:(\d+)(?:\.\d+)?(?=$| ))? ?(\d+\/\d+)?$/) ?? [];
	return { whole: whole === "0" ? "" : whole, fraction };
};
export const fractionOf = (text) => partsOf(text).fraction;
export const withFraction = (text, f) => {
	const { whole, fraction } = partsOf(text);
	return [whole, fraction === f ? "" : f].filter(Boolean).join(" ");
};

// { [item id]: { state, amount } } while filling in.
export const draftOf = (report) => Object.fromEntries((report?.lines ?? []).map((l) => [l.id, { state: l.state, amount: l.amount ?? "" }]));
export const missing = (items, draft) => items.filter((i) => !draft[i.id]?.state);
export const linesOf = (items, draft) =>
	items.map(({ id }) => ({ id, state: draft[id].state, amount: draft[id].state === "none" ? null : amountOf(draft[id].amount) || null }));

// What an item's app number can come from: everything the stock check counts.
export const stockChoices = ({ shared = [], active = [] }) => [
	...shared.filter((s) => s.counted).map((s) => ({ kind: "shared", id: s.id, name: s.name_burmese })),
	...active.filter((d) => d.requires_stock_check && !countedShared(d, shared).length).map((d) => ({ kind: "dish", id: d.id, name: d.name_burmese })),
];
