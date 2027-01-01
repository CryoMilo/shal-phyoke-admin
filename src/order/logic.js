// The order page's rules, kept out of the screens so they can be tested.
// Prices here are for showing only: the database quote (quote_lines) is what the customer pays.
import { waitMin } from "../utils/waitingTimeUtils";
import { closedNow } from "../utils/closedDays.js";
import { hoursOf, isAnswering } from "../utils/pillowHours.js";
import { setStock } from "../utils/setStock.js";

// stock_wait / fee_wait: page drafts sent before order requests (2026-12-22).
const OPEN_STEPS = ["collecting", "approval_wait", "stock_wait", "fee_wait", "pay_wait", "slip_wait"];
const BROWSE = ["home", "category", "coupons", "cart", "orders", "live", "about", "privacy"];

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
// sent: that order's own lines, for a cart that is not showing them: a fresh link, or a second cart (kept after them).
export function soldOutMarks(d, local, sent = []) {
	if (d?.status !== "collecting" || d.stock_done !== false) return null;
	const goneSig = JSON.stringify([d.id, d.items, d.sold_out]);
	if (goneSig === local.goneSig) return null;
	const shown = d.items.every((x, i) => local.cart[i]?.menu_item_id === x.menu_item_id);
	const cart = shown ? local.cart : [...sent, ...local.cart];
	return { ...(shown ? {} : { cart }), gone: d.sold_out.map((i) => cart[i]?.key).filter(Boolean), goneSig };
}

export const overStock = (over) => Object.values(over ?? {}).some((v) => v != null);

export const watches = (screen, state) =>
	["waiting", "confirming", "place", "pay"].includes(screen) || ["approval_wait", "pay_wait", "slip_wait"].includes(state?.draft?.status) || !!state?.block;

// Minutes left to pay: 30 from approval (Damian, 2026-12-22).
export const payLeft = (draft, now = new Date()) =>
	draft?.stage_at ? Math.max(0, Math.ceil((Date.parse(draft.stage_at) + 30 * 60_000 - now.getTime()) / 60_000)) : null;

export const isOpen = (menu, now = new Date()) => menu.pillow_on !== false && !closedNow(menu, now) && isAnswering(now, hoursOf({ hours: menu.hours ?? undefined }));

// Bangkok is UTC+7 all year.
export const bkkTime = (d) => new Date(new Date(d).getTime() + 7 * 3600_000).toISOString().slice(11, 16);
export const partOf = (hhmm) => (hhmm >= "18:00" ? "night" : "day");

// Same rule as Pillow (shop.ts): a dish tagged only for the other part of the day is hidden.
export const visibleItems = (menu, part) => {
	const other = part === "day" ? "night" : "day";
	return menu.items.filter((i) => !((i.tags ?? []).includes(other) && !(i.tags ?? []).includes(part)));
};

// Sets get what their dishes have today: how many are left, the wait, sold out; a choice that is out can't be picked.
export function withSets(items) {
	const byId = new Map(items.map((i) => [i.id, i]));
	const stock = (i) => ({ off: i.is_active === false, left: i.held ? 0 : i.left, cook_until: i.cook_until, out: i.out });
	return items.map((item) => {
		if (!item.steps?.length) return item;
		const steps = item.steps.map((s) => ({
			...s,
			options: s.options.map((o) => {
				const d = byId.get(o.id);
				return d ? { ...o, left: d.left, held: d.held, available: o.available !== false && d.is_active !== false && d.left !== 0 && !d.held } : o;
			}),
		}));
		const parts = item.steps.map((s) => ({ min: s.min, options: s.options.map((o) => (byId.has(o.id) ? stock(byId.get(o.id)) : { off: o.available === false })) }));
		return { ...item, steps, ...setStock([{ min: 1, options: [{ ...stock(item), off: false }] }, ...parts]) };
	});
}

// Category names are English in the POS; the page says them in the customer's language (Damian, 2026-12-21).
// "Comfort" is Rice: Damian's "ထမင်း Menu များ".
const CATS = {
	Combos: { my: "Set Menu များ", en: "Combos" }, // Damian, 2026-12-22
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
// Until an admin places it, it sits right above Recommended, or on top when Recommended is off.
export function placePicks(cards, saved) {
	if (!cards.some((c) => c.cat === PICKS) || (saved ?? []).some((s) => s.cat === PICKS)) return cards;
	const rest = cards.filter((c) => c.cat !== PICKS);
	const at = Math.max(0, rest.findIndex((c) => c.cat === "tag:recommend" && c.on !== false));
	return [...rest.slice(0, at), cards.find((c) => c.cat === PICKS), ...rest.slice(at)];
}
export const catTitle = (key, lang) => {
	if (key === PICKS) return lang === "my" ? "သင် မှာနေကျ" : "Your Picks"; // draft
	const tag = tagOf(key);
	if (tag) return TAGS[tag]?.[lang === "my" ? "my" : "en"] ?? tag;
	const c = CATS[ALIAS[key] ?? key];
	if (!c) return key;
	return lang === "my" ? c.my : c.en;
};
// Combos have their own category, first, like the POS (Damian, 2026-12-22), whatever category they are filed under.
export const catOf = (i) => (i.is_combo ? "Combos" : i.category);
export const categories = (items) =>
	[...new Set(items.map(catOf))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));

// App home as poster tiles (approved mockup B; dishes picked by Damian, 2026-12-24): each card's own look and order until an admin
// sets them. The pictures ship with the app (public/dishes); a changed one needs a new file name, browsers keep the old.
const LOOKS = {
	Rice: { colour: "#f0924c", width: "full", picture: "/dishes/rice.webp" },
	Noodles: { colour: "#f2c12e", picture: "/dishes/noodles.webp" },
	Salad: { colour: "#3b7d3e", text: "#ffffff", picture: "/dishes/salad.webp", pos: { x: -3, y: -22, z: 1.2 } },
	Snack: { colour: "#ffd9b8", picture: "/dishes/snack.webp" },
	Drink: { colour: "#bfe3c0", picture: "/dishes/drink.webp" },
	Combos: {},
	Extra: {},
};
const HOME_ORDER = Object.keys(LOOKS);
const homeAt = (cat) => HOME_ORDER.indexOf(ALIAS[cat] ?? cat) + 1 || 99;
// What a card looks like: the saved choices over its own defaults. The default text colour belongs to the default colour,
// the default dish position to the default picture.
export const cardLook = ({ cat, color, text, width, path, pos }) => {
	const own = LOOKS[ALIAS[cat] ?? cat] ?? {};
	return { colour: color || own.colour || "#fffaf0", text: text || (!color && own.text) || "#1c1a17", width: width || own.width || "half", path: path || own.picture || null, pos: pos || (!path && own.pos) || null };
};
// Where an admin dragged the dish to: x and y in % of its box, so it lands the same on every phone, and z its size. None: as it falls.
const within = (n, lo, hi, own) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : own);
export const dishPos = (pos) => ({ x: within(pos?.x, -100, 100, 0), y: within(pos?.y, -100, 100, 0), z: within(pos?.z, 0.5, 2, 1) });
export const dishMove = (pos) => {
	if (!pos) return undefined;
	const { x, y, z } = dishPos(pos);
	return `translate(${x}%, ${y}%) scale(${z})`;
};
export const homeTitle = (cat, lang) => (cat === "Combos" && lang === "my" ? "Set Menu" : catTitle(cat, lang));
// Every card there is: the saved ones in their order, then any new one. Tag cards start off.
export const cardRows = (cats, saved) => {
	const kept = (saved ?? []).filter((c) => cats.includes(c.cat));
	const fresh = cats.filter((c) => !kept.some((k) => k.cat === c)).sort((a, b) => homeAt(a) - homeAt(b));
	return placePicks([...kept, ...fresh.map((cat) => ({ cat, on: !tagOf(cat) }))], saved);
};
// The tiles the app draws. A half card with no half next to it fills its row, so there is never a hole.
export function homeCards(cats, home, lang) {
	const cards = cardRows(cats, home?.cards)
		.filter((c) => c.on !== false)
		.map((c) => {
			const { width, ...look } = cardLook(c);
			return { cat: c.cat, title: (lang === "my" ? c.my : c.en)?.trim() || homeTitle(c.cat, lang), ...look, wide: width === "full" };
		});
	let half = null; // a half card still waiting for its neighbour
	for (const c of cards) {
		if (c.wide && half) half.wide = true;
		half = c.wide || half ? null : c;
	}
	if (half) half.wide = true;
	return cards;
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

// A dish with parts or add-ons opens the pop-up; any other goes straight in the cart.
export const opensSheet = (item) => !!(item.isGroup || item.extras.length || item.steps.length || item.requires_addon);

// How many more of a dish fit: none when it's off or held for someone, else what is left minus the cart.
function ownCap(item, cart) {
	if (item.held || item.is_active === false) return 0;
	if (item.left == null) return Infinity;
	// The ones inside other dishes (add-ons, combo picks) come from the same stock, as Pillow's overCount counts them.
	const perDish = (l) =>
		(l.menu_item_id === item.id ? 1 : 0) +
		(l.extras ?? []).reduce((s, x) => s + (x.menu_item_id === item.id ? (x.quantity ?? 1) : 0), 0) +
		(l.choices ?? []).filter((x) => x.menu_item_id === item.id).length;
	return Math.max(0, item.left - cart.reduce((s, l) => s + l.quantity * perDish(l), 0));
}
const optionCap = (o, cart) => (o.available === false ? 0 : ownCap(o, cart));
// A set also fits only as often as each of its parts does.
export const addCap = (item, cart) =>
	Math.min(ownCap(item, cart), ...(item.steps ?? []).filter((s) => s.min > 0).map((s) => Math.floor(s.options.reduce((n, o) => n + optionCap(o, cart), 0) / s.min)));
// The same with its choices picked: the ids of the picked dishes.
export const lineCap = (item, ids, cart) =>
	Math.min(addCap(item, cart), ...(item.steps ?? []).flatMap((s) => s.options.filter((o) => ids.includes(o.id)).map((o) => optionCap(o, cart))));

const dishesOf = (l) => [l.menu_item_id, ...(l.extras ?? []).map((x) => x.menu_item_id), ...(l.choices ?? []).map((x) => x.menu_item_id)];
// Minutes a cart waits for items that are cooking: per line, and the longest for the order.
export function cartWait(cart, byId, now = Date.now()) {
	const lines = {};
	for (const l of cart) {
		const waits = dishesOf(l).map((id) => byId[id]?.cook_until).filter(Boolean).map((u) => waitMin(u, now));
		if (waits.length) lines[l.key] = Math.max(...waits);
	}
	return { lines, total: Math.max(0, ...Object.values(lines)) };
}
// Lines that want more than the menu has left, with the most each can have: a cart sent back by the shop.
// shortcut: dishes sharing one item are checked one by one; Continue asks the server, which adds them up.
export function cartOver(cart, byId) {
	const used = {};
	const out = {};
	for (const l of cart) {
		const per = {};
		for (const id of dishesOf(l)) per[id] = (per[id] ?? 0) + 1;
		let max = l.quantity;
		for (const id in per) if (byId[id]?.left != null) max = Math.min(max, Math.max(0, Math.floor((byId[id].left - (used[id] ?? 0)) / per[id])));
		for (const id in per) used[id] = (used[id] ?? 0) + per[id] * max;
		if (max < l.quantity) out[l.key] = max;
	}
	return out;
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
		const cap = item ? lineCap(item, (o.choices ?? []).map((c) => c.menu_item_id), [...cart, ...lines]) : 0;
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

// The extras row above the cart button (Damian, 2026-12-24): the extras of the dishes in the cart, then the shop's fixed ones.
// Each is sold on its own: a line of its own at menu price, under its own stock. Sold-out and off-menu ones are left out.
export function cartExtras(cart, items, fixed = [], gone = []) {
	const byId = new Map(items.map((i) => [i.id, i]));
	const live = cart.filter((l) => !gone.includes(l.key));
	if (!live.length) return [];
	const ids = new Set([...live.flatMap((l) => (byId.get(l.menu_item_id)?.extras ?? []).map((e) => e.id)), ...fixed]);
	return [...ids]
		.map((id) => byId.get(id))
		.filter((i) => i && i.is_active !== false && i.left !== 0 && !i.held)
		.map((item) => ({
			id: item.id,
			item,
			price: Number(item.price),
			count: live.filter((l) => l.menu_item_id === item.id).reduce((n, l) => n + l.quantity, 0),
			full: addCap(item, cart) < 1,
		}));
}
