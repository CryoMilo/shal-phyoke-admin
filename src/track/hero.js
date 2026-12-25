import { translate } from "./i18n";
import { trackView } from "./steps";
import { calculateWaitingTime, waitMin } from "../utils/waitingTimeUtils";
import { formatBangkokTime } from "../utils/dateUtils";

const HERO = {
	cooking: { tone: "y" },
	ready: { tone: "g", art: "🛍️" },
	packed: { tone: "g", art: "🥡" },
	on_the_way: { tone: "b" },
	picked_up: { tone: "b" },
	delivered: { tone: "g", done: true },
	collected: { tone: "g", done: true },
};

const time = (t) => (t ? formatBangkokTime(t) : "");

// The big status: what it says, its colour and the minutes left. Also the band on an ongoing order in the Order App.
export function heroOf(o, lang) {
	const t = (key, vars) => translate(lang, key, vars);
	const { hero: key } = trackView(o);
	const sub = {
		cooking: t("hero_cooking_sub"),
		ready: t("hero_ready_sub"),
		packed: t("hero_packed_sub"),
		on_the_way: o.rider ? t("hero_on_the_way_rider", { rider: o.rider, time: time(o.out_for_delivery_at) }) : t("hero_on_the_way_sub", { time: time(o.out_for_delivery_at) }),
		picked_up: t("hero_picked_up_sub", { time: time(o.out_for_delivery_at) }),
		delivered: t("hero_delivered_sub", { time: time(o.closed_at) }),
		collected: t("hero_collected_sub"),
	}[key];
	// Items still cooking add to the kitchen's own time; the longest counts.
	const cooking = key === "cooking" ? (o.cooking ?? []).map((c) => ({ name: (lang !== "my" && c.name_english) || c.name, n: waitMin(c.until) })) : [];
	const more = Math.max(0, ...cooking.map((c) => c.n));
	const range = key === "cooking" && calculateWaitingTime(o.kitchen || []).timeWindow.match(/\d+/g)?.map((m) => Number(m) + more).join("–");
	return { ...HERO[key], key, title: t(`hero_${key}`), sub, eta: range ? t("eta", { range }) : null, waits: cooking.map((c) => t("item_wait", c)) };
}
