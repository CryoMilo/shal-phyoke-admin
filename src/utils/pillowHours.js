// Pillow's own weekly hours (Damian, 2026-12-20): a row per day, on/off and from–to, Bangkok time.
// Outside them Pillow stays quiet. Shared by the Pillow page and the messenger function, so both agree.
// Keys are getDay() numbers: 0 is Sunday. "to" is last orders: Pillow answers up to the minute before.

const day = (on) => ({ on, from: "09:30", to: "21:30" });
export const DEFAULT_HOURS = { 0: day(false), 1: day(true), 2: day(true), 3: day(true), 4: day(true), 5: day(true), 6: day(true) };

// The saved hours over the shop's defaults, day by day.
export const hoursOf = (settings) => {
	const saved = settings?.hours ?? {};
	return Object.fromEntries(Object.entries(DEFAULT_HOURS).map(([d, h]) => [d, { ...h, ...(saved[d] ?? {}) }]));
};

const toMinutes = (t) => {
	const [h, m] = t.split(":").map(Number);
	return h * 60 + m;
};
export const validRange = (from, to) => toMinutes(to) > toMinutes(from);

// Bangkok is UTC+7 all year (no daylight saving).
const bangkok = (now) => {
	const t = new Date(now.getTime() + 7 * 3600_000);
	return { day: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
};

export const isAnswering = (now, hours) => {
	const { day: d, minutes } = bangkok(now);
	const h = hours[d];
	return !!h?.on && minutes >= toMinutes(h.from) && minutes < toMinutes(h.to);
};

const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const short = (t) => t.replace(/^0/, "");

// The line under Pillow's switch: "answering now, until 21:30" or "quiet now, back Mon 9:30".
export function statusLine(now, hours) {
	const { day: d, minutes } = bangkok(now);
	if (isAnswering(now, hours)) return `answering now, until ${short(hours[d].to)}`;
	for (let ahead = 0; ahead < 7; ahead++) {
		const nd = (d + ahead) % 7;
		const h = hours[nd];
		if (!h?.on || (ahead === 0 && minutes >= toMinutes(h.from))) continue;
		const when = ahead === 0 ? "today" : NAMES[nd];
		return `quiet now, back ${when} ${short(h.from)}`;
	}
	return "quiet every day";
}
