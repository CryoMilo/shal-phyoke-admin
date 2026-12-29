import { formatBangkokTime, toBangkokDateString } from "../../utils/dateUtils";
import { amountIn, unitIn } from "../../../supabase/functions/telegram/units.ts";

// How a count is saved ("out") and what staff read.
export const WORDS = { out: "ကုန်", low: "နည်း", have: "ရှိ" };

export const amount = (qty, unit, lang = "en") => amountIn(Number(qty), unit, lang);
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
// typed: { itemId: [values], "buy itemId": { on } }. What is already saved is not sent again.
export const buyKey = (l) => `buy ${l.item}`;
export const wanted = (l, typed) => typed[buyKey(l)]?.on ?? Boolean(l.buy);
export const countDiff = (lines, typed) =>
	lines
		.map((l) => ({ item: l.item, parts: (typed[l.item] ?? l.left_parts ?? []).map(tidy), buy: wanted(l, typed), was: l }))
		.filter(({ parts, buy, was }) => !was.counted || buy !== Boolean(was.buy) || JSON.stringify(parts) !== JSON.stringify(was.left_parts))
		.map(({ item, parts, buy }) => ({ item, parts, buy }));

const numberOf = (v) => (v === "1/2" ? 0.5 : parseFloat(v));
// total: null when it is out or counted in words. some: the states that have any.
const added = ({ left_parts, parts }) => {
	const some = left_parts.map((v, n) => [v, parts?.[n]]).filter(([v]) => v !== "0");
	return { some, total: some.length > 1 ? String(some.reduce((sum, [v]) => sum + numberOf(v), 0)) : (some[0]?.[0] ?? null) };
};
export const leftText = (l) => {
	if (!l.left_parts) return "";
	if (l.kind === "words") return WORDS[l.left_parts[0]];
	const { some, total } = added(l);
	return total ? `${total} left${l.parts ? ` (${some.map(([v, p]) => `${v} ${p}`).join(", ")})` : ""}` : WORDS.out;
};
// What staff see beside their own item.
export const lastText = (l, t) => {
	if (!l.left_parts) return t("notCounted");
	const total = l.kind === "words" ? null : added(l).total;
	if (total) return `${total} ${unitIn(l.unit, t.lang, total === "1/2" ? 1 : parseFloat(total))}`;
	return t(l.kind === "words" ? l.left_parts[0] : "out");
};
// Below what is kept, so it is bought without asking. The database decides the same way (buy_low).
export const isLow = (l, value) =>
	l.kind === "words" ? value[0] !== "have" : l.target != null && value.reduce((sum, v) => sum + numberOf(v), 0) < Number(l.target);
export const lowText = (l) => (l.kind === "words" ? leftText(l) : `${leftText(l)}, keep ${amount(l.target, l.unit)}`);

// One person's part of a count.
export const personText = (p) => {
	const why = p.off ? "Off today, " : p.gone && p.id ? "No longer here, " : "";
	if (!p.open) return plural(p.items);
	return why + (p.free ? `${plural(p.open)} left to count` : `${names(p.helpers)} volunteered`);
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
// Written out: browsers often have no Burmese dates and fall back to English.
const DAYS_MY = ["တနင်္ဂနွေ", "တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ"];
const MONTHS_MY = ["ဇန်နဝါရီ", "ဖေဖော်ဝါရီ", "မတ်", "ဧပြီ", "မေ", "ဇွန်", "ဇူလိုင်", "ဩဂုတ်", "စက်တင်ဘာ", "အောက်တိုဘာ", "နိုဝင်ဘာ", "ဒီဇင်ဘာ"];
export const dayText = (d, now = new Date(), lang = "en") => {
	const days = inDays(d, now);
	const near = days > 0 && days < 7;
	const date = new Date(`${key(d)}T00:00:00Z`);
	if (lang === "my") {
		const day = DAYS_MY[date.getUTCDay()];
		return days === 0 ? "ဒီနေ့" : near ? day : `${MONTHS_MY[date.getUTCMonth()]} ${date.getUTCDate()} ${day}`;
	}
	if (days === 0) return "today";
	return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", ...(!near && { day: "numeric", month: "short" }) }).format(date).replace(",", "");
};
export const whenText = (at, now) => `${dayText(at, now)} ${formatBangkokTime(at)}`;
export const arrivedText = (r) => {
	const day = dayText(r.arrived_at);
	return `Arrived ${day === "today" ? "" : `${day} `}${formatBangkokTime(r.arrived_at)}, ${r.missing ? `${plural(r.missing)} missing` : "nothing missing"}`;
};
export const hereText = (r) => `Here since ${whenText(r.here_at).replace(/^today /, "")}`;
// Who checks a delivery that is here, or nobody chosen for it is working today.
export const checkerText = (r) => r.checker ?? "Nobody. Check it yourself";
// What print-bridge can play when a delivery is here (VENDOR_SOUNDS there). A new recording needs a line in both.
export const SOUNDS = [["makro", "Makro"], ["myanmar_zayy", "Myanmar Zayy"], ["veg", "Veg"], ["packaging", "Packaging"], ["rice_noodles", "Rice noodles"], ["any_delivery", "Any delivery"]];
export const nextText = (v) => (v.next_order ? `Order ${dayText(v.next_order)} ${v.order_at}` : "No order day");

export const arrivesText = (a, t, now = new Date()) => t("arrives", { day: dayText(a.arrives_at, now, t.lang), time: formatBangkokTime(a.arrives_at) });

// What this person is asked to do, most urgent first. short: how the line under the top bar names it.
export const staffTasks = (mine, t, now = new Date()) => {
	if (!mine) return [];
	const tasks = [];
	const cap = (text) => text[0].toUpperCase() + text.slice(1);
	for (const r of mine.rounds) {
		if (r.lines.every((l) => l.counted)) continue;
		const when = r.count_by && { day: dayText(r.count_by, now, t.lang), time: formatBangkokTime(r.count_by) };
		const by = when ? t("before", { ...when, day: inDays(r.count_by, now) ? when.day : "" }).trim() : "";
		tasks.push({
			kind: "count",
			title: t("countFor", r),
			sub: when ? cap(t("before", when)) : t("now"),
			short: t("firstCount", { vendor: r.vendor, by: by && t.lang === "en" ? ` ${by}` : by }),
			to: `/stock/count/${r.id}`,
		});
	}
	if (mine.emergency?.open) tasks.push({ kind: "emergency", title: t("emergencyOrder"), sub: t("needAnything", mine.emergency), to: "/stock/emergency" });
	for (const a of mine.arrivals) tasks.push({ kind: "arrival", title: t("checkVendor", a), sub: t("itIsHere"), to: `/stock/arrival/${a.round}` });
	const away = mine.help.flatMap((h) => h.people).filter((p) => p.free && (p.off || p.gone));
	if (away.length) {
		const off = [...new Set(away.filter((p) => p.off).map((p) => p.name))];
		tasks.push({
			kind: "help",
			title: off.length ? t("offToday", { names: off }) : t("someHaveNobody"),
			sub: t("needVolunteer", { n: away.reduce((sum, p) => sum + p.free, 0) }),
			to: "/stock/volunteer",
		});
	}
	return tasks;
};
