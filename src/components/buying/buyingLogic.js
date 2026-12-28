import { formatBangkokTime, toBangkokDateString } from "../../utils/dateUtils";
import { amountIn } from "../../../supabase/functions/telegram/units.ts";

// How a count is saved ("out") and what staff read.
export const WORDS = { out: "ကုန်", low: "နည်း", have: "ရှိ" };

export const amount = (qty, unit) => amountIn(Number(qty), unit, "en");
export const plural = (n, word = "item") => `${n} ${word}${n === 1 ? "" : "s"}`;
export const names = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);

// ── Counting ──
// A count is a list: one value, or one for each state of an item kept in two states.
export const stepsFor = (target) => ["0", "1/2", ...Array.from({ length: target - 1 }, (_, n) => String(n + 1)), `${target}+`];
export const kindOf = ({ kind, target }) => (kind === "steps" && !(Number.isInteger(Number(target)) && target >= 1 && target <= 4) ? "num" : kind);
export const answered = (line, value) => Array.from({ length: line.parts?.length ?? 1 }, (_, n) => value?.[n]).every((v) => v != null);
export const cleanNumber = (typed, digits = 4) => {
	const [whole, ...rest] = typed.replace(/[^\d.]/g, "").split(".");
	const text = whole.slice(0, digits) + (rest.length ? `.${rest.join("").slice(0, 2)}` : "");
	return /\d/.test(text) ? text : undefined;
};
const tidy = (v) => (/^[\d.]+$/.test(v) ? String(Number(v)) : v);
// typed: { itemId: [values] }. What is already saved is not sent again.
export const countDiff = (lines, typed) =>
	lines
		.map((l) => ({ item: l.item, parts: (typed[l.item] ?? l.left_parts ?? []).map(tidy), was: l }))
		.filter(({ parts, was }) => !was.counted || JSON.stringify(parts) !== JSON.stringify(was.left_parts))
		.map(({ item, parts }) => ({ item, parts }));

export const leftText = ({ kind, left_parts, parts }) => {
	if (!left_parts) return "";
	if (kind === "words") return WORDS[left_parts[0]];
	const some = left_parts.map((v, n) => [v, parts?.[n]]).filter(([v]) => v !== "0");
	if (!some.length) return WORDS.out;
	const total = some.length === 1 ? some[0][0] : String(some.reduce((sum, [v]) => sum + (v === "1/2" ? 0.5 : parseFloat(v)), 0));
	return `${total} left${parts ? ` (${some.map(([v, p]) => `${v} ${p}`).join(", ")})` : ""}`;
};

// ── Lists ──
export const matches = ({ my, en, th }, query) => [my, en, th].some((n) => n.toLowerCase().includes(query.trim().toLowerCase()));

// lines: [{ my, en, th, buy_unit, qty }]
export const messageFor = ({ intro, lang }, lines) =>
	[intro.trim(), lines.filter((l) => l.qty > 0).map((l) => `${l[lang]} - ${amountIn(l.qty, l.buy_unit, lang)}`).join("\n")].filter(Boolean).join("\n\n");

export const arrivalLines = (lines, ticks) => lines.map((l) => ({ item: l.item, came: ticks[l.item]?.done ? (ticks[l.item].qty ?? l.ordered) : 0 }));

// Each vendor's items, shelf by shelf, cut into equal runs. The longer runs go to whoever has the fewest so far.
export const shareEvenly = (items, people) => {
	const result = {};
	if (!people.length) return result;
	const load = new Map(people.map((p) => [p, 0]));
	for (const vendor of new Set(items.map((i) => i.vendor_id))) {
		const list = items.filter((i) => i.vendor_id === vendor).sort((a, b) => a.place.localeCompare(b.place) || a.position - b.position);
		const order = [...people].sort((a, b) => load.get(a) - load.get(b));
		let at = 0;
		order.forEach((p, n) => {
			const take = Math.floor(list.length / people.length) + (n < list.length % people.length ? 1 : 0);
			list.slice(at, at + take).forEach((i) => (result[i.id] = p));
			load.set(p, load.get(p) + take);
			at += take;
		});
	}
	return result;
};

// ── Days, in Bangkok ──
const key = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : toBangkokDateString(d));
const inDays = (d, now) => Math.round((Date.parse(key(d)) - Date.parse(toBangkokDateString(now))) / 86_400_000);
export const dayText = (d, now = new Date()) => {
	const days = inDays(d, now);
	if (days === 0) return "today";
	const show = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(`${key(d)}T00:00:00Z`)).replace(",", "");
	return days > 0 && days < 7 ? show({ weekday: "short" }) : show({ weekday: "short", day: "numeric", month: "short" });
};
export const whenText = (at, now) => `${dayText(at, now)} ${formatBangkokTime(at)}`;
export const dueText = (countBy, now) => (countBy ? `${dayText(countBy, now)} before ${formatBangkokTime(countBy)}` : "now");

export const arrivedText = (r) => {
	const day = dayText(r.arrived_at);
	return `Arrived ${day === "today" ? "" : `${day} `}${formatBangkokTime(r.arrived_at)}, ${r.missing ? `${plural(r.missing)} missing` : "nothing missing"}`;
};
export const nextText = (v) => (v.next_order ? `Order ${dayText(v.next_order)} ${v.order_at}` : "No order day");

// What this person is asked to do, as the cards under the top bar.
export const staffCards = (mine, pathname, now = new Date()) => {
	if (!mine) return [];
	const cards = [];
	if (mine.emergency?.open) cards.push({ kind: "emergency", title: `${mine.emergency.names.join(", ")} ran out`, sub: "Add what you need too, or pass", to: "/stock/emergency" });
	for (const r of mine.rounds) {
		const open = r.lines.filter((l) => !l.counted);
		const handed = open.filter((l) => l.from_name);
		const own = open.length - handed.length;
		const to = `/stock/count/${r.id}`;
		if (own) cards.push({ kind: "count", title: `Count for ${r.vendor}`, sub: `${plural(own)}, ${dueText(r.count_by, now)}`, to });
		if (handed.length) {
			const from = [...new Set(handed.map((l) => l.from_name))];
			const off = handed.every((l) => l.from_reason === "off");
			cards.push({ kind: "handed", title: `${plural(handed.length, "more item")} for you`, sub: off ? `${names(from)} ${from.length > 1 ? "are" : "is"} off today` : `From ${names(from)}`, to });
		}
	}
	for (const a of mine.arrivals)
		cards.push({ kind: "arrival", title: `${a.vendor} arrives ${dayText(a.arrives_at, now)}, ${formatBangkokTime(a.arrives_at)}`, sub: `Check your ${plural(a.lines.length)} when it comes`, to: `/stock/arrival/${a.round}` });
	return cards.filter((c) => c.to !== pathname);
};
