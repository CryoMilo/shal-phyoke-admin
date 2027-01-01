// Closed days (Settings > Closed days): the words customers get, and what a closed time does to counts and orders.
// Plain day keys ("2027-01-02"). Shared by the admin app, the Order App and the messenger function.
import { hoursOf } from "./pillowHours.js";

// Written out: browsers often have no Burmese dates and fall back to English.
export const DAYS_MY = ["တနင်္ဂနွေ", "တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ"];
export const MONTHS_MY = ["ဇန်နဝါရီ", "ဖေဖော်ဝါရီ", "မတ်", "ဧပြီ", "မေ", "ဇွန်", "ဇူလိုင်", "ဩဂုတ်", "စက်တင်ဘာ", "အောက်တိုဘာ", "နိုဝင်ဘာ", "ဒီဇင်ဘာ"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const at = (day) => new Date(`${day}T00:00:00Z`);
export const weekday = (day) => at(day).getUTCDay();
export const addDays = (day, n) => new Date(at(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const countDays = (from, to) => Math.round((at(to) - at(from)) / 86_400_000) + 1;
export const dayLabel = (day) => `${DAYS[weekday(day)]} ${at(day).getUTCDate()} ${MONTHS[at(day).getUTCMonth()]}`;
export const rangeLabel = (from, to) => (from === to ? dayLabel(from) : `${dayLabel(from)} to ${dayLabel(to)}`);
export const dateMy = (day) => `${MONTHS_MY[at(day).getUTCMonth()]} ${at(day).getUTCDate()} ရက်`;

// What Pillow says on a closed day, until an admin writes something else (pillow.closed_text).
export const CLOSED_TEXT = "ဒီနေ့ ဆိုင်ပိတ်ပါတယ်";

// When the shop opens that day, by Pillow's hours ("9:30").
export const opensAt = (day, hours) => {
	const h = hoursOf({ hours: hours ?? undefined })[weekday(day)];
	return (h.on ? h.from : "09:30").replace(/^0/, "");
};
// The line added by itself under that.
export const reopenLine = (day, hours, lang = "my") => {
	const time = opensAt(day, hours);
	const hour = Number(time.split(":")[0]);
	if (lang !== "my") return `Opens again ${dayLabel(day)}, ${time}`;
	return `${dateMy(day)} ${DAYS_MY[weekday(day)]}နေ့ ${hour < 12 ? "မနက်" : hour < 16 ? "နေ့လယ်" : "ညနေ"} ${hour > 12 ? time.replace(/^\d+/, hour - 12) : time} မှာ ပြန်ဖွင့်ပါမယ်`;
};
export const closedMessage = (text, day, hours) => `${text?.trim() || CLOSED_TEXT}\n${reopenLine(day, hours)}`;

// menu.closed is { from, reopen }, read with the menu: still true until the day it opens again.
const bangkokDay = (now) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const closedNow = (menu, now = new Date()) => !!menu?.closed && bangkokDay(now) >= menu.closed.from && bangkokDay(now) < menu.closed.reopen;

// ── For admins. closed: [{ from_day, to_day }], openingDays: weekday numbers ──
export const closedOn = (day, closed) => closed.find((c) => day >= c.from_day && day <= c.to_day);
// The nearest open day after it (step 1) or before it (-1). Same rule as shop_open_day in the database.
export const openDay = (day, step, { closed, openingDays }) => {
	for (let n = 1; n <= 400; n++) {
		const d = addDays(day, n * step);
		if (openingDays.includes(weekday(d)) && !closedOn(d, closed)) return d;
	}
	return day;
};
// What closing from_day to to_day does: [{ vendor, order, skipped | count, late }]. Same rules as buy_count_on.
export const closedEffects = (range, { closed, openingDays, vendors, today }) => {
	const shop = { closed: [...closed.filter((c) => c !== range), range], openingDays };
	const out = [];
	for (const v of vendors) {
		if (v.emergency || v.removed_at) continue;
		for (let order = range.from_day < today ? today : range.from_day; order <= addDays(range.to_day, 7 + v.days_before); order = addDays(order, 1)) {
			if (!v.days.includes(weekday(order))) continue;
			if (order <= range.to_day) {
				out.push({ vendor: v.name, order, skipped: true });
				continue;
			}
			if (closedOn(order, shop.closed)) continue;
			let usual = addDays(order, -v.days_before);
			if (!openingDays.includes(weekday(usual))) usual = openDay(usual, -1, { closed: [], openingDays });
			if (closedOn(usual, shop.closed) !== range) continue;
			const before = openDay(usual, -1, shop);
			out.push(before >= today ? { vendor: v.name, order, count: before } : { vendor: v.name, order, count: openDay(usual, 1, shop), late: true });
		}
	}
	return out;
};
export const effectText = ({ order, skipped, count, late }) =>
	`order of ${dayLabel(order)}: ${skipped ? "skipped" : !late ? `counted ${dayLabel(count)}` : count === order ? `counted that morning, ${dayLabel(count)}` : `counted ${dayLabel(count)} in the morning`}`;
