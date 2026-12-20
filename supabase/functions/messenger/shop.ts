// Shop facts Pillow needs, as pure functions: the day/night menu, the fee list, the language of a message.
// Bangkok is UTC+7 all year (no daylight saving).

const NIGHT_FROM = 18 * 60;

export function bangkokNow(now: Date) {
	const t = new Date(now.getTime() + 7 * 3600_000);
	return { day: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export const menuPart = (now: Date): "day" | "night" => (bangkokNow(now).minutes >= NIGHT_FROM ? "night" : "day");

// A dish tagged only for the other part of the day isn't on now; untagged dishes are on all day.
export function availableNow(tags: string[] | null, part: "day" | "night") {
	const t = tags ?? [];
	const other = part === "day" ? "night" : "day";
	return !(t.includes(other) && !t.includes(part));
}

// The places the bot quotes a fee for itself (Damian, 2026-12-21). Anywhere else, an admin sets the fee.
export const FEES = [
	{ place: "Rich Park", fee: 20 },
	{ place: "Lumpini A", fee: 20 },
	{ place: "Lumpini B", fee: 20 },
	{ place: "Lumpini Huamak", fee: 20 },
	{ place: "The Rich", fee: 20 },
	{ place: "Blitz A", fee: 20 },
	{ place: "Blitz B", fee: 20 },
	{ place: "Blitz C", fee: 20 },
	{ place: "Rye A", fee: 10 },
	{ place: "Rye B", fee: 10 },
];

const fee = (place: string) => FEES.find((f) => f.place === place) ?? null;

export function feeFor(address: string | null) {
	const s = ` ${String(address ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
	if (!s.trim()) return null;
	// The building letter is a word of its own: "building b", "bldg b", "b".
	const letter = /\s(?:building|bldg|bld|tower)?\s*([abc])\s/.exec(s)?.[1]?.toUpperCase();
	if (s.includes(" rich park ")) return fee("Rich Park");
	if (s.includes(" the rich ")) return fee("The Rich");
	if (s.includes(" lumpini ")) {
		if (/\shua ?mak\s/.test(s)) return fee("Lumpini Huamak");
		return letter === "A" || letter === "B" ? fee(`Lumpini ${letter}`) : null;
	}
	if (s.includes(" blitz ")) return letter ? fee(`Blitz ${letter}`) : null;
	if (s.includes(" rye ")) return letter === "A" || letter === "B" ? fee(`Rye ${letter}`) : null;
	return null;
}

// Thai → hand over; only Latin letters → English; anything else (Burmese, mixed, emoji) → Burmese.
export function language(text: string): "my" | "en" | "th" {
	if (/[\u0E00-\u0E3E\u0E40-\u0E7F]/.test(text)) return "th"; // Thai letters, but not the baht sign ฿ (U+0E3F)
	if (/[\u1000-\u109F]/.test(text)) return "my";
	return /[A-Za-z]/.test(text) ? "en" : "my";
}

// A money amount in any form customers or admins write it: ฿20, 20 baht, 20 ဘတ်, 5000 ကျပ်. Plain numbers (dates, times) pass.
const DIGITS = "[0-9၀-၉][0-9၀-၉,.]*";
const AMOUNT = new RegExp(`฿\\s*${DIGITS}|${DIGITS}\\s*(฿|baht\\b|thb\\b|บาท|ဘတ်|kyats?\\b|ks\\b|mmk\\b|ကျပ်)`, "i");
export const hasAmount = (text: string) => AMOUNT.test(text);

// Two addresses name the same place: the same known building, or the same words however they are spaced
// ("Rich Park", "richpark", "Rich Park condo"). Not word for word (Damian, 2026-12-21).
export function samePlace(a: string, b: string) {
	const fa = feeFor(a), fb = feeFor(b);
	if (fa && fb && fa.place === fb.place) return true;
	const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
	const x = norm(a), y = norm(b);
	return !!x && !!y && (x.includes(y) || y.includes(x));
}
