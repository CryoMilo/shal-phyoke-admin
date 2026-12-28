// Buying units in the three languages an order can be sent in. The app imports this too. A unit not listed here
// was typed by an admin and is shown as it is.
export type Lang = "my" | "en" | "th";

export const UNITS: Record<string, { my: string; en: string; ens: string; th: string }> = {
	kg: { my: "ကီလို", en: "kg", ens: "kg", th: "กก." },
	pack: { my: "ထုပ်", en: "pack", ens: "packs", th: "แพ็ค" },
	bottle: { my: "ပုလင်း", en: "bottle", ens: "bottles", th: "ขวด" },
	can: { my: "ဘူး", en: "can", ens: "cans", th: "กระป๋อง" },
	box: { my: "ပုံး", en: "box", ens: "boxes", th: "ลัง" },
	tray: { my: "ဗန်း", en: "tray", ens: "trays", th: "ถาด" },
	bag: { my: "အိတ်", en: "bag", ens: "bags", th: "ถุง" },
	bunch: { my: "စည်း", en: "bunch", ens: "bunches", th: "กำ" },
	piece: { my: "လုံး", en: "piece", ens: "pieces", th: "ชิ้น" },
};

export const unitIn = (unit: string, lang: Lang, qty = 2) => {
	const u = UNITS[unit];
	return u ? (lang === "en" && qty !== 1 ? u.ens : u[lang]) : unit;
};
export const amountIn = (qty: number, unit: string, lang: Lang) => `${qty} ${unitIn(unit, lang, qty)}`;
