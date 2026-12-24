// The order page's rules, kept out of the screens so they can be tested.
// Prices here are for showing only: the database quote (quote_lines) is what the customer pays.
import { hoursOf, isAnswering } from "../utils/pillowHours.js";

// stock_wait / fee_wait: page drafts sent before order requests (2026-12-22).
const OPEN_STEPS = ["collecting", "approval_wait", "stock_wait", "fee_wait", "pay_wait", "slip_wait"];
const BROWSE = ["home", "category", "coupons", "cart", "orders", "live"];

// Which screen to show. `local` is what this visit knows: its screen, the draft it made, browse mode, a 409.
export function screenFor(state, menu, local, now = new Date()) {
	if (!menu) return "expired";
	if (local.error === "in_chat") return "in_chat";
	const d = state?.draft?.source === "page" ? state.draft : null;
	if (d && OPEN_STEPS.includes(d.status)) {
		// After the request the customer may step out to the menu and fill a second cart while the shop checks the slip.
		if (d.status === "slip_wait") return !local.requestSent && !d.notes ? "request" : local.browse && BROWSE.includes(local.screen) ? local.screen : "confirming";
		// One wait for the shop's approval. The order is locked; only a special request can be added, once (Damian, 2026-12-22).
		if (d.status === "approval_wait") {
			if (local.screen === "request" && !local.requestSent) return "request";
			return local.browse && BROWSE.includes(local.screen) ? local.screen : "waiting";
		}
		// Approved: locked, pay or cancel.
		if (d.status === "pay_wait") return "pay";
		if ((d.status === "stock_wait" || d.status === "fee_wait") && d.fulfilment) return "waiting";
		return local.screen;
	}
	if (d && d.id === local.draftId) {
		if (d.status === "placed" || d.status === "delivered") return local.requestSent ? "placed" : "request";
		if (d.status === "handover") return "in_chat";
		if (d.status === "cancelled" && d.cancelled_by !== "customer") return "cancelled";
		if (d.status === "expired") return "lapsed";
	}
	// An order on its way can be followed after hours too.
	if (local.screen === "live") return "live";
	if (!isOpen(menu, now) && !local.browse) return "closed";
	if (pausedNow(menu, now) && !local.browse) return "paused";
	return local.screen;
}

// Pause app orders (Settings › Pillow): until its end time, or until turned off. Same rule as Pillow's page.ts.
export const pausedNow = (menu, now = new Date()) => !!menu?.pause && (!menu.pause.until || Date.parse(menu.pause.until) > now.getTime());
// When orders reopen, as a 12-hour Bangkok clock (mockup S4: "2:42"); null with no end time.
export const reopenAt = (pause) => {
	if (!pause?.until) return null;
	const [h, m] = bkkTime(pause.until).split(":").map(Number);
	return `${h % 12 || 12}:${String(m).padStart(2, "0")}`;
};

// Read the state again every few seconds: while the shop is answering, or while the cart waits on the 2-order cap.
// A remove or quantity change clears a line's mark to undefined; only a real count locks the cart.
// A visit fills its cart from the saved order only once: a cart the customer emptied stays empty (Damian, 2026-12-22).
// A request the stock count sent back to the cart: the details it was sent with (null for a cart not sent yet).
// fee is known only once the shop set it (or a nearby place / pickup).
export const resendOf = (d) =>
	d?.status === "collecting" && d.fulfilment && d.stock_done === false
		? { fulfilment: d.fulfilment, address: d.address ?? null, phone: d.phone ?? null, name: d.messenger_name ?? null, fee: d.fee_done ? Number(d.fee ?? 0) : null }
		: null;

export const restoresCart = (d, local) =>
	!!d && !local.cart.length && local.draftId !== d.id && ["collecting", "approval_wait", "stock_wait", "fee_wait", "pay_wait"].includes(d.status);

// The shop's sold-out answer marks cart lines once per answer, so a later removal can't shift the mark onto another line.
export function soldOutMarks(d, local) {
	if (d?.status !== "collecting" || d.stock_done !== false) return null;
	const goneSig = JSON.stringify([d.id, d.items, d.sold_out]);
	if (goneSig === local.goneSig) return null;
	return { gone: d.sold_out.map((i) => local.cart[i]?.key).filter(Boolean), goneSig };
}

export const overStock = (over) => Object.values(over ?? {}).some((v) => v != null);

export const watches = (screen, state) =>
	["waiting", "confirming", "place", "pay"].includes(screen) || ["approval_wait", "pay_wait", "slip_wait"].includes(state?.draft?.status) || !!state?.block;

// Minutes left to pay: 30 from approval (Damian, 2026-12-22).
export const payLeft = (draft, now = new Date()) =>
	draft?.stage_at ? Math.max(0, Math.ceil((Date.parse(draft.stage_at) + 30 * 60_000 - now.getTime()) / 60_000)) : null;

export const isOpen = (menu, now = new Date()) => menu.pillow_on !== false && isAnswering(now, hoursOf({ hours: menu.hours ?? undefined }));

// Bangkok is UTC+7 all year.
export const bkkTime = (d) => new Date(new Date(d).getTime() + 7 * 3600_000).toISOString().slice(11, 16);
export const partOf = (hhmm) => (hhmm >= "18:00" ? "night" : "day");

// Same rule as Pillow (shop.ts): a dish tagged only for the other part of the day is hidden.
export const visibleItems = (menu, part) => {
	const other = part === "day" ? "night" : "day";
	return menu.items.filter((i) => !((i.tags ?? []).includes(other) && !(i.tags ?? []).includes(part)));
};

// Category names are English in the POS; the page says them in the customer's language (Damian, 2026-12-21).
// "Comfort" is Rice: Damian's "ထမင်း Menu များ".
const CATS = {
	Combos: { my: "Set Menu များ", en: "Combos", whole: true }, // Damian, 2026-12-22
	Rice: { my: "ထမင်း", en: "Rice" },
	Noodles: { my: "ခေါက်ဆွဲ", en: "Noodles" },
	Salad: { my: "အသုပ်", en: "Salads" },
	Snack: { my: "အဆာပြေ", en: "Snacks" },
	Extra: { my: "အပိုဟင်းလျာ", en: "Extras" },
	Drink: { my: "အချိုရည်", en: "Drinks" },
};
const ALIAS = { Comfort: "Rice" };
const ORDER = Object.keys(CATS);
// Menu tags that can be Home cards (Damian, 2026-12-23). Night and day only pick the menu by the time of day.
const TAGS = {
	recommend: { my: "ဆိုင်က အကြံပြုတာ", en: "Recommended" }, // draft
	"best-seller": { my: "အရောင်းရဆုံး", en: "Best sellers" }, // draft
	signature: { my: "ဆိုင်ရဲ့ Signature", en: "Signature" }, // draft
	popular: { my: "လူကြိုက်များတာ", en: "Popular" },
	"must-try": { my: "စားကြည့်သင့်တာ", en: "Must try" }, // draft
	new: { my: "အသစ်", en: "New" }, // draft
};
export const tagOf = (key) => (typeof key === "string" && key.startsWith("tag:") ? key.slice(4) : null);
const hasTag = (i, tag) => (i.tags ?? []).includes(tag);
export const homeTags = (items) => Object.keys(TAGS).filter((t) => items.some((i) => hasTag(i, t))).map((t) => `tag:${t}`);
export const tagItems = (key, items) => items.filter((i) => hasTag(i, tagOf(key)));
// Your Picks (Damian, 2026-12-24): the customer's own frequent dishes. Not a category or a tag: the database picks them per chat.
export const PICKS = "picks";
export const PICKS_COLOUR = "#9cc46b";
// Until an admin places it, it sits right above Recommended, or on top when Recommended is off.
export function placePicks(cards, saved) {
	if (!cards.some((c) => c.cat === PICKS) || (saved ?? []).some((s) => s.cat === PICKS)) return cards;
	const rest = cards.filter((c) => c.cat !== PICKS);
	const at = Math.max(0, rest.findIndex((c) => c.cat === "tag:recommend" && c.on !== false));
	return [...rest.slice(0, at), cards.find((c) => c.cat === PICKS), ...rest.slice(at)];
}
export const cardPicture = (key) => (tagOf(key) ? `tag-${tagOf(key)}.webp` : `cat-${key.toLowerCase()}.webp`);
export const catTitle = (key, lang, home = false) => {
	if (key === PICKS) return lang === "my" ? "သင် မှာနေကျ" : "Your Picks"; // draft
	const tag = tagOf(key);
	if (tag) return TAGS[tag]?.[lang === "my" ? "my" : "en"] ?? tag;
	const c = CATS[ALIAS[key] ?? key];
	if (!c) return key;
	return lang === "my" ? `${c.my}${home && !c.whole ? " Menu များ" : ""}` : c.en;
};
// Combos have their own category, first, like the POS (Damian, 2026-12-22), whatever category they are filed under.
export const catOf = (i) => (i.is_combo ? "Combos" : i.category);
export const categories = (items) =>
	[...new Set(items.map(catOf))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
const COLOURS = ["#ffc21a", "#f39c12", "#9cc46b", "#e8a77a"];
export const categoryColour = (i) => COLOURS[i % COLOURS.length];

// App home (2026-12-23): cards in the order saved in Order requests › App home, then any new category; off cards hidden.
// An empty title, colour or picture falls back to the built-in one.
export function homeCards(cats, home, lang) {
	const saved = (home?.cards ?? []).filter((c) => cats.includes(c.cat));
	const rest = cats.filter((c) => !saved.some((s) => s.cat === c)).map((cat) => ({ cat, on: !tagOf(cat) })); // tag cards start off
	return placePicks([...saved, ...rest], home?.cards)
		.map((c) => ({ ...c, i: cats.indexOf(c.cat) }))
		.filter((c) => c.on !== false)
		.map(({ cat, i, my, en, color, text, path }) => ({
			cat,
			title: (lang === "my" ? my : en)?.trim() || catTitle(cat, lang, true),
			colour: color || (cat === PICKS ? PICKS_COLOUR : categoryColour(i)),
			...(text && { text }),
			path: path || null,
			picture: cardPicture(cat),
		}));
}
export const homeBanners = (home) => (home?.banners ?? []).filter((b) => b.on !== false && b.path);

export const dishName = (item, lang) => (lang === "en" && item.name_english ? item.name_english : item.name_burmese);

// The pop-up opens with every fixed dish and default already picked, like the POS combo sheet: nothing to step through.
export const startPicks = (item) =>
	Object.fromEntries(
		(item.steps ?? []).map((s) => [
			s.id,
			s.options.length === 1 ? s.options.filter((o) => o.available !== false).map((o) => o.id) : s.options.filter((o) => o.default && o.available !== false).slice(0, s.max).map((o) => o.id),
		]),
	);

// The pop-up: the first required step not yet chosen, and the price shown on the button.
export function sheetState(item, picks) {
	const missing = (item.steps ?? []).find((s) => (picks.steps?.[s.id]?.length ?? 0) < s.min)?.id ?? null;
	const extras = (picks.extras ?? []).reduce((sum, id) => sum + Number(item.extras.find((x) => x.id === id)?.price ?? 0), 0);
	const options = (item.steps ?? []).reduce(
		(sum, s) => sum + (picks.steps?.[s.id] ?? []).reduce((t, id) => t + Number(s.options.find((o) => o.id === id)?.price ?? 0), 0),
		0,
	);
	return { missing, price: (Number(item.price) + extras + options) * (picks.qty ?? 1) };
}

// How many more of a dish fit: none when it's off or held for someone, else what is left minus the cart.
export function addCap(item, cart) {
	if (item.held || item.is_active === false) return 0;
	if (item.left == null) return Infinity;
	const inCart = cart.filter((l) => l.menu_item_id === item.id).reduce((s, l) => s + l.quantity, 0);
	return Math.max(0, item.left - inCart);
}

// A cart line in the POS shape (write_order_lines), plus what the page shows.
export function cartLine(item, picks) {
	const choices = (item.steps ?? []).flatMap((s) => (picks.steps?.[s.id] ?? []).map((id) => ({ step_id: s.id, menu_item_id: id })));
	return {
		key: `${item.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
		menu_item_id: item.id,
		quantity: picks.qty ?? 1,
		note: (picks.note ?? "").trim() || null,
		extras: (picks.extras ?? []).map((id) => ({ menu_item_id: id, quantity: 1 })),
		choices,
		unit: sheetState(item, { ...picks, qty: 1 }).price,
	};
}
// Order again (Damian, 2026-12-23): a past order's lines back in the cart at today's prices. A dish not on today's
// menu, sold out, off, held, or a combo whose picked kind is gone is left out (no swap); a gone add-on is dropped.
export function reorderLines(old, items, cart) {
	const byId = new Map(items.map((i) => [i.id, i]));
	const lines = [];
	const left = [];
	const dropped = [];
	for (const o of old) {
		const item = byId.get(o.menu_item_id);
		const cap = item ? addCap(item, [...cart, ...lines]) : 0;
		const steps = {};
		for (const c of o.choices ?? []) (steps[c.step_id] ??= []).push(c.menu_item_id);
		const picksOk = !!item && Object.entries(steps).every(([sid, ids]) => ids.every((id) => item.steps?.find((s) => s.id === sid)?.options.some((op) => op.id === id)));
		if (!cap || !picksOk || sheetState(item, { steps, extras: [] }).missing) {
			left.push(o);
			continue;
		}
		const extras = (o.extras ?? []).filter((e) => item.extras?.some((x) => x.id === e.menu_item_id) || !dropped.push(e.name ?? e.menu_item_id));
		const unitPicks = { steps, extras: extras.flatMap((e) => Array(e.quantity ?? 1).fill(e.menu_item_id)), qty: 1 };
		lines.push({
			key: `${item.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
			menu_item_id: item.id,
			quantity: Math.min(o.quantity, cap),
			note: o.note ?? null,
			extras: extras.map((e) => ({ menu_item_id: e.menu_item_id, quantity: e.quantity ?? 1 })),
			choices: o.choices ?? [],
			unit: sheetState(item, unitPicks).price,
		});
	}
	return { lines, left, dropped };
}
// The name the dish has today, else the one it had on the order.
export const oldName = (l, byId, lang) => (byId[l.menu_item_id] ? dishName(byId[l.menu_item_id], lang) : (lang === "en" && l.english) || l.name || "");
export const toPageLines = (cart) => cart.map(({ menu_item_id, quantity, note, extras, choices }) => ({ menu_item_id, quantity, note, extras, choices }));

// The order details on the pay screen, line for line as print-bridge prints the kitchen ticket.
const PAY = { promptpay: "PromptPay", truemoney: "TrueMoney", cod: "At the shop", kpay: "KPay" };
const n = (v) => Number(v).toLocaleString("en-US");
export function ticketRows({ quote, draft }) {
	const table = draft.fulfilment === "delivery" ? "Delivery" : "Pickup";
	return {
		head: [["Order No:", draft.order_number ?? "after payment"], ["Table:", table], ...(draft.phone ? [["Phone:", draft.phone]] : [])],
		address: draft.fulfilment === "delivery" && draft.address ? `Address: ${draft.address}` : null,
		items: quote.lines.map((l) => ({
			qty: l.quantity,
			name: l.name_burmese,
			total: n(l.line_total),
			extras: l.extras?.length ? `+ ${l.extras.map((x) => x.name_burmese).join(", ")}` : null,
			note: l.note ? `> ${l.note}` : null,
		})),
		totals: [
			["Subtotal", n(quote.subtotal)],
			...(Number(quote.discount) > 0 ? [["Discount", `-${n(quote.discount)}`]] : []),
			...(Number(quote.delivery_fee) > 0 ? [["Delivery fee", `+${n(quote.delivery_fee)}`]] : []),
			["TOTAL", n(quote.total)],
			["Payment", PAY[draft.pay] ?? "PromptPay"],
		],
		footer: table,
	};
}

// "Kept for you until 14:35": a clock time, never a countdown (Damian, 2026-12-21).
const MY_DIGITS = "၀၁၂၃၄၅၆၇၈၉";
export const myDigits = (v) => String(v).replace(/\d/g, (d) => MY_DIGITS[d]);
export function holdLine(state, now, lang) {
	const live = (state?.draft?.held ?? []).filter((h) => new Date(h.until) > now);
	if (!live.length) return null;
	return live
		.map((h) =>
			lang === "my" ? `${h.name} ${myDigits(h.qty)} ပွဲကို ${bkkTime(h.until)} အထိ ချန်ထားပေးပါတယ်` : `We're keeping ${h.qty} ${h.name} for you until ${bkkTime(h.until)}`,
		)
		.join("\n");
}

// The stamps this order pressed onto the card as it is now (1 per ฿100 of food).
export const newStamps = (stamps, food, per = 100) => Math.min(Math.floor(Number(food) / per), stamps.card);

// Seconds until the customer may ask the shop to check the payment (same rule as Pillow's remindDue): 0 = now.
export const remindIn = (draft, now = new Date()) => {
	// From the start of the current wait, like Pillow's remindDue; slip_at for older drafts without stage_at.
	const start = draft?.stage_at ?? draft?.slip_at;
	if (!start) return null;
	const from = Math.max(Date.parse(start), draft.reminded_at ? Date.parse(draft.reminded_at) : 0);
	return Math.max(0, Math.ceil((from + 180_000 - now.getTime()) / 1000));
};

// A saved address that is one of our places ("Lumpini, B" or "Rich Park"), so it keeps the set fee.
export const savedNear = (places, address) => {
	for (const p of places) {
		if (!p.buildings?.length && p.place === address) return { place: p, building: null };
		const b = (p.buildings ?? []).find((x) => `${p.place}, ${x}` === address);
		if (b) return { place: p, building: b };
	}
	return null;
};

// The menu row's minus (Damian, 2026-12-23): one less of this dish, from its newest cart line.
export const dropOne = (cart, itemId) => {
	const i = cart.findLastIndex((l) => l.menu_item_id === itemId);
	if (i < 0) return cart;
	return cart[i].quantity > 1 ? cart.map((l, j) => (j === i ? { ...l, quantity: l.quantity - 1 } : l)) : cart.filter((_, j) => j !== i);
};

// The extras row above the cart button (Damian, 2026-12-24): the extras of the dishes in the cart at their add-on price,
// then the shop's fixed ones at menu price. Sold-out ones are left out; one in both lists shows once, as the dish's.
const sellable = (i) => !!i && i.is_active !== false && i.left !== 0 && !i.held;
export function cartExtras(cart, items, fixed = [], gone = []) {
	const byId = new Map(items.map((i) => [i.id, i]));
	const live = cart.filter((l) => !gone.includes(l.key));
	if (!live.length) return [];
	const out = new Map();
	for (const l of live)
		for (const e of byId.get(l.menu_item_id)?.extras ?? [])
			if (!out.has(e.id) && sellable(byId.get(e.id) ?? e)) out.set(e.id, { id: e.id, item: e, price: Number(e.price), dish: true });
	for (const id of fixed) if (!out.has(id) && sellable(byId.get(id))) out.set(id, { id, item: byId.get(id), price: Number(byId.get(id).price), dish: false });
	return [...out.values()].map((e) => ({
		...e,
		count: live.reduce((n, l) => n + l.quantity * ((l.menu_item_id === e.id ? 1 : 0) + l.extras.filter((x) => x.menu_item_id === e.id).reduce((s, x) => s + (x.quantity ?? 1), 0)), 0),
	}));
}

// A dish's extra tapped: it goes on one portion of the first dish that offers it and doesn't have it yet
// (two Mohinga: one gets the egg). When every one has it, the tap takes it off.
export function tapExtra(cart, extra, items, gone = []) {
	const offers = new Map(items.map((i) => [i.id, new Map((i.extras ?? []).map((e) => [e.id, Number(e.price)]))]));
	const has = (l) => l.extras.some((x) => x.menu_item_id === extra.id);
	const at = cart.findIndex((l) => !gone.includes(l.key) && offers.get(l.menu_item_id)?.has(extra.id) && !has(l));
	let next;
	if (at < 0)
		next = cart.map((l) => {
			const price = offers.get(l.menu_item_id)?.get(extra.id);
			if (gone.includes(l.key) || !has(l) || price == null) return l;
			const n = l.extras.filter((x) => x.menu_item_id === extra.id).reduce((s, x) => s + (x.quantity ?? 1), 0);
			return { ...l, extras: l.extras.filter((x) => x.menu_item_id !== extra.id), unit: l.unit - price * n };
		});
	else {
		const l = cart[at];
		const one = {
			...l,
			key: l.quantity > 1 ? `${l.menu_item_id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}` : l.key,
			quantity: 1,
			extras: [...l.extras, { menu_item_id: extra.id, quantity: 1 }],
			unit: l.unit + offers.get(l.menu_item_id).get(extra.id),
		};
		next = [...cart.slice(0, at), ...(l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : []), one, ...cart.slice(at + 1)];
	}
	// The same dish with the same extras is one line again.
	const sig = (l) => JSON.stringify([l.menu_item_id, l.note, l.choices, l.extras.map((x) => [x.menu_item_id, x.quantity]).sort()]);
	return next.reduce((out, l) => {
		const same = gone.includes(l.key) ? -1 : out.findIndex((o) => !gone.includes(o.key) && sig(o) === sig(l));
		return same < 0 ? [...out, l] : out.map((o, i) => (i === same ? { ...o, quantity: o.quantity + l.quantity } : o));
	}, []);
}
