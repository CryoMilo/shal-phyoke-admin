import { formatBangkokTime, toBangkokDateString } from "../../utils/dateUtils";
import { DAYS_MY, MONTHS_MY, dayLabel } from "../../utils/closedDays";
import { formatBaht } from "../../utils/money";
import { amountIn, unitIn } from "./units";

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
// total can be "1/2" or "2+".
const withUnit = (total, unit, lang = "en") => `${total} ${unitIn(unit, lang, total === "1/2" ? 1 : parseFloat(total))}`;
export const leftText = (l) => {
	if (!l.left_parts) return "";
	if (l.kind === "words") return WORDS[l.left_parts[0]];
	const { some, total } = added(l);
	return total ? `${withUnit(total, l.unit)} left${l.parts ? ` (${some.map(([v, p]) => `${v} ${p}`).join(", ")})` : ""}` : WORDS.out;
};
// What staff see beside their own item.
export const lastText = (l, t) => {
	if (!l.left_parts) return t("notCounted");
	const total = l.kind === "words" ? null : added(l).total;
	if (total) return withUnit(total, l.unit, t.lang);
	return t(l.kind === "words" ? l.left_parts[0] : "out");
};
// Below what is kept, so it is bought without asking. The database decides the same way (buy_low).
export const isLow = (l, value) =>
	l.kind === "words" ? value[0] !== "have" : l.target != null && value.reduce((sum, v) => sum + numberOf(v), 0) < Number(l.target);
// The admins' line on an order: what is left, and what is kept.
export const stockText = (l) => [leftText(l), l.kind !== "words" && l.target != null && `keep ${Number(l.target)}`].filter(Boolean).join(", ");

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

export const blankItem = (vendor, position) => ({
	name_my: "", name_en: "", name_th: "", price: null, vendor_id: vendor, employee_id: null, place: "", unit: "pack", buy_unit: null, pack_size: 1, kind: "steps", target: 1, usual_qty: 1, parts: null, emergency: false, position,
});

// ── Prices: for one of what is bought ──
const cents = (n) => Math.round(n * 100) / 100;
export const priceFor = (price, unit) => (Number(price) ? `${formatBaht(price)} for ${amountIn(1, unit, "en")}` : "No price yet");
// What one line costs, or "" without a price.
export const costText = (qty, price) => (Number(price) ? formatBaht(qty * price) : "");
// lines: [{ qty, price }]. none: how many have no price, so the total is not all of it.
export const totalOf = (lines) => {
	const some = lines.filter((l) => l.qty > 0);
	return { total: cents(some.reduce((sum, l) => sum + l.qty * (Number(l.price) || 0), 0)), none: some.filter((l) => !Number(l.price)).length };
};
// The bill against the saved prices. changed: how many prices were corrected.
export const compareBill = (paid, { total, none }, changed = 0) => {
	const gap = cents(Number(paid) - total);
	const size = formatBaht(Math.abs(gap));
	if (!Number(paid)) return { title: "Type what you paid", text: "It is compared with the prices you saved.", short: "Type the total" };
	if (none && gap >= 0) return { title: `${size} left`, text: `For ${plural(none)} without a price.`, short: `${size} left` };
	if (!gap) return { tone: "same", title: "It matches", text: changed ? `${plural(changed, "new price")} will be saved.` : "No price has changed.", short: "It matches" };
	const title = `${size} ${gap > 0 ? "more" : "less"}`;
	return { tone: gap > 0 ? "more" : "less", title, text: "Look on the bill for the price that changed.", short: title };
};

// ── Days, in Bangkok ──
const key = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : toBangkokDateString(d));
const inDays = (d, now) => Math.round((Date.parse(key(d)) - Date.parse(toBangkokDateString(now))) / 86_400_000);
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
// Each on its own line: an order left out before the next one, a count an admin cancelled, and one on another day.
const closedLines = (v) => {
	const moved = !v.count_closed && v.count_usual && v.count_on !== v.count_usual;
	const dayBefore = moved && Date.parse(v.next_order) - Date.parse(v.count_usual) === 86_400_000;
	return [
		v.skipped && `${dayLabel(v.skipped)} skipped, the shop is closed`,
		v.count_closed && "Its count is closed",
		moved && `Counted ${dayLabel(v.count_on)}${v.count_on > v.count_usual ? " morning" : ""}, the shop is closed ${dayBefore ? "the day before" : `on ${dayLabel(v.count_usual)}`}`,
	].filter(Boolean);
};
export const nextText = (v) => (v.next_order ? [`Next order ${dayText(v.next_order)} ${v.order_at}`, ...closedLines(v)].join("\n") : "No order day");


// ── An order's five steps, for admins ──
export const STEPS = ["count", "order", "way", "check", "pay"];
export const stepOf = (r) => ({ counting: "count", ready: "order", arrived: "pay" })[r.state] ?? (r.here_at ? "check" : "way");
export const isDue = (r, now = new Date()) => stepOf(r) === "way" && new Date(r.arrives_at) <= now;
export const toBuy = (r) => r.lines.filter((l) => l.need > 0);
const orderAt = (r) => `${r.order_on}T${r.order_at}:00+07:00`;
// "Tue 22:00", also for days gone by: an order is only open for a few days.
const stepTime = (at, now) => {
	if (!at) return "";
	const day = inDays(at, now) === 0 ? "Today" : new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", weekday: "short" }).format(new Date(at));
	return `${day} ${formatBangkokTime(at)}`;
};
// Done: when. Now: what it waits for. Later: nothing, except when the order is planned.
export const stepTimes = (r, now = new Date()) => {
	const n = STEPS.indexOf(stepOf(r));
	const waits = [r.count_by ? `By ${formatBangkokTime(r.count_by)}` : "Now", "Now", isDue(r, now) ? `Due ${formatBangkokTime(r.arrives_at)}` : stepTime(r.arrives_at, now), "Now", "Now"];
	const done = [r.ready_at, r.ordered_at, r.here_at, r.arrived_at];
	return STEPS.map((_, i) => (i < n ? stepTime(done[i], now) : i === n ? waits[i] : i === 1 && !r.emergency ? stepTime(orderAt(r), now) : ""));
};
const people = (r) => r.people ?? [];
export const countedText = (r) => `${people(r).filter((p) => p.done).length} of ${people(r).length} staff ${r.emergency ? "answered" : "counted"}`;
// The line under an order's name, in the list and on its own page.
export const listText = (r) => {
	const step = stepOf(r);
	const day = dayText(r.order_on);
	if (step === "count") return countedText(r);
	if (step === "order") {
		const n = toBuy(r).length;
		return !n ? "Nothing to buy" : r.emergency ? `${n} to buy` : `${n} to buy by ${day === "today" ? "" : `${day} `}${r.order_at}`;
	}
	if (step === "way") return isDue(r) ? `Due ${whenText(r.arrives_at).replace(/^today /, "")}, not here yet` : `Arrives ${whenText(r.arrives_at)}`;
	if (step === "check") return r.checker ? `${r.checker} is checking it` : checkerText(r);
	return arrivedText(r).replace(", nothing missing", "");
};
export const pageText = (r) => {
	const step = stepOf(r);
	if (step === "count") return r.emergency ? "Lotus, Grab or any app" : `Order ${whenText(orderAt(r))}`;
	if (step === "order") return r.emergency ? "Buy from Lotus, Grab or any app" : "Everyone counted";
	if (step === "way") return isDue(r) ? `Due ${whenText(r.arrives_at)}, not here yet` : `Arrives ${whenText(r.arrives_at)}`;
	return step === "check" ? hereText(r) : arrivedText(r);
};
// The order list, in the order to buy it.
export const orderSections = (r, list) => {
	const own = !r.by_message; // bought in their app or shop: a tick list
	const open = own ? list.filter((l) => !l.done) : list;
	const rest = open.filter((l) => !(own && l.missed));
	return [
		["Missed on the last trip", open.filter((l) => own && l.missed)],
		// Emergency items are added by name, never counted.
		...(r.emergency ? [["To buy", rest]] : [["Staff say buy", rest.filter((l) => l.buy_name)], ["Low, below what you keep", rest.filter((l) => !l.buy_name)]]),
		["Bought", own ? list.filter((l) => l.done) : []],
	].filter(([, rows]) => rows.length);
};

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
