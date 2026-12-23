// The order flow's pure parts: matching what Gemini read to the menu, the next step, the summary, Telegram texts.
// The code decides the steps; Gemini only reads the customer's words and phrases replies (design: 2026-12-21-messenger-flow-test-design.md).
// The order summary is the POS's own "Copy order" text, so customers get the receipt they already know.
import { generateOrderDetailsText } from "../../../src/utils/orderUtils.js";
import { lineTotal } from "../../../src/utils/orderMath.js";
import { availableNow, feeFor, hasAmount, language, samePlace } from "./shop.ts";
import { SAY, exchangeNote, feeText, handoverNote, menuLinkText, notNowText, priceText, statusText, type Lang, type PayWay } from "./lines.ts";
export type { PayWay } from "./lines.ts";
import type { EventKind } from "./bot.ts";
import type { Reading } from "./services.ts";

export type Addon = { id: string; name: string; price: number }; // a dish's Extras / toppings, in stock, at the add-on price
// addons/addons_asked: the add-on question (Damian, 2026-12-20). extras: add-ons folded onto the dish, the shape
// write_order_lines reads (quantity per dish; it bills the add-on price, as the POS choice sheet does).
export type Extra = { menu_item_id: string; name: string; price: number; quantity: number };
export type Item = { menu_item_id: string; name: string; english?: string | null; quantity: number; price: number; note: string | null; stock_check: boolean; stock_ok?: boolean; addons?: Addon[]; addons_asked?: boolean; extras?: Extra[] };
export type Draft = {
	id: string;
	status: string;
	items: Item[];
	fulfilment: "delivery" | "pickup" | null;
	address: string | null;
	fee: number | null;
	messenger_name: string | null;
	pay?: string; // promptpay | truemoney | kpay | cod
	pay_way?: string | null; // qr | account | phone: the way the customer asked for
	lang?: string;
	addon_to?: string | null;
	follows?: string | null;
	address_check?: "asked" | "keep" | "once" | null;
};
export type Dish = { id: string; name_burmese: string; name_english: string | null; price: number | string; aliases: unknown; is_active: boolean; requires_stock_check: boolean | null; tags?: string[] | null; out_by?: string[]; suggest_id?: string | null; extras?: Addon[] };
export type Read = { name: string; quantity?: number; note?: string | null };

const norm = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// part given: a dish from the other part of the day is "notNow" (case book row 19).
export function matchItems(read: Read[], dishes: Dish[], part?: "day" | "night") {
	const items: Item[] = [];
	const unknown: string[] = [];
	const soldOut: string[] = [];
	const notNow: string[] = [];
	const held: Record<string, string[]> = {}; // shared item that is out → the dishes asked for that use it
	const suggest: string[] = []; // "If out, suggest" dishes of the out dishes, when they can be ordered
	const offer = (d: Dish) => {
		const s = d.suggest_id ? dishes.find((x) => x.id === d.suggest_id) : null;
		if (s && s.is_active && !s.out_by?.length && (!part || availableNow(s.tags ?? null, part)) && !suggest.includes(s.name_burmese.trim())) suggest.push(s.name_burmese.trim());
	};
	for (const r of read) {
		const want = norm(r.name);
		const d = dishes.find((x) => [x.name_burmese, x.name_english, ...(Array.isArray(x.aliases) ? x.aliases : [])].some((n) => n && norm(n) === want));
		if (!d) unknown.push(r.name.trim());
		else if (!d.is_active) {
			soldOut.push(d.name_burmese.trim());
			offer(d);
		} else if (d.out_by?.length) {
			(held[d.out_by[0]] ||= []).push(d.name_burmese.trim());
			offer(d);
		}
		else if (part && !availableNow(d.tags ?? null, part)) notNow.push(d.name_burmese.trim());
		else
			items.push({
				menu_item_id: d.id,
				name: d.name_burmese.trim(),
				english: d.name_english?.trim() || null,
				quantity: Number.isInteger(r.quantity) && (r.quantity as number) > 0 ? (r.quantity as number) : 1,
				price: Number(d.price),
				note: r.note?.trim() || null,
				stock_check: !!d.requires_stock_check,
				...(d.extras?.length ? { addons: d.extras } : {}),
			});
	}
	return { items, unknown, soldOut, notNow, held, suggest };
}

// Like the POS choice sheet: a dish with add-ons is asked about once, unless the order already has one of them.
export const needsAddonQuestion = (d: Draft, i: Item) =>
	!!i.addons?.length && !i.addons_asked && !i.extras?.length && !d.items.some((o) => i.addons!.some((a) => a.id === o.menu_item_id));

// A new reading replaces the dishes; the ones already there keep their stock answer and add-on question.
// Same dishes, amounts and notes, in any order: a change after the summary only when this is false.
const lineKey = (i: Item) => `${i.menu_item_id}|${i.quantity}|${i.note ?? ""}|${(i.extras ?? []).map((e) => `${e.menu_item_id}x${e.quantity}`).join("+")}`;

// An add-on the customer named ("မုန့်ဟင်းခါး ပဲကြော်") rides on its dish, as on the POS choice sheet, so it is billed
// at the add-on price. Exactly one per dish (so the add-on price can't buy extra portions), and only once any stock
// check on it said yes; otherwise it stays its own dish at its own price.
export function foldAddons(items: Item[]): Item[] {
	const out = items.map((i) => ({ ...i, extras: [] as Extra[] }));
	const folded = new Set<number>();
	out.forEach((x, xi) => {
		if (x.addons?.length || (x.stock_check && x.stock_ok !== true)) return;
		const pi = out.findIndex((p, n) => n !== xi && !folded.has(n) && !p.extras.length && p.addons?.some((a) => a.id === x.menu_item_id) && x.quantity === p.quantity);
		if (pi < 0) return;
		const a = out[pi].addons!.find((a) => a.id === x.menu_item_id)!;
		out[pi].extras.push({ menu_item_id: a.id, name: a.name, price: a.price, quantity: 1 });
		folded.add(xi);
	});
	return out.filter((_, n) => !folded.has(n)).map(({ extras, ...i }) => (extras.length ? { ...i, extras } : i));
}
export const sameItems = (a: Item[], b: Item[]) => a.map(lineKey).sort().join() === b.map(lineKey).sort().join();

export const keepMarks = (old: Item[], fresh: Item[]) => {
	const had = new Map(old.map((i) => [i.menu_item_id, i]));
	return fresh.map((i) => {
		const h = had.get(i.menu_item_id);
		return { ...i, ...(h?.stock_ok ? { stock_ok: true } : {}), ...(h?.addons_asked ? { addons_asked: true } : {}) };
	});
};

export function nextStep(d: Draft) {
	if (!d.items.length) return "need_items";
	if (d.items.some((i) => needsAddonQuestion(d, i))) return "need_addons";
	if (!d.fulfilment) return "need_fulfilment";
	if (d.fulfilment === "delivery" && !d.address?.trim()) return "need_address";
	if (d.items.some((i) => i.stock_check && !i.stock_ok)) return "stock_check";
	if (d.fee == null) return "fee";
	return "summary";
}

// The POS's own line maths, so the summary and the placed order agree.
const cartLine = (i: Item) => ({
	name_burmese: i.name,
	name_english: i.english,
	unit_price: i.price,
	quantity: i.quantity,
	note: i.note,
	extras: (i.extras ?? []).map((e) => ({ name_burmese: e.name, unit_price: e.price, quantity: e.quantity })),
});
const subtotalOf = (d: Draft) => d.items.reduce((s, i) => s + lineTotal(cartLine(i)), 0);
export const total = (d: Draft) => subtotalOf(d) + Number(d.fee ?? 0);

export function summaryText(d: Draft) {
	const delivery = d.fulfilment === "delivery";
	const subtotal = subtotalOf(d);
	return generateOrderDetailsText({
		cart: d.items.map(cartLine),
		customerInfo: { name: d.messenger_name, address: delivery ? d.address : null },
		orderType: delivery ? "delivery" : "pickup",
		subtotal,
		discountAmount: 0,
		deliveryFee: delivery ? Number(d.fee ?? 0) : 0,
		totalAmount: total(d),
	});
}

const who = (d: Pick<Draft, "messenger_name">) => d.messenger_name || "A Messenger customer";
const dishList = (d: Draft) => d.items.map((i) => `${i.name} x${i.quantity}`).join(", ");

export const stockQuestion = (dish: string, customer: string | null) =>
	`Stock check\n${dish}\nFor ${customer || "a Messenger customer"}. Do we still have it?`;
export const feeQuestion = (d: Draft) =>
	`Delivery fee?\n${d.address}\n${who(d)}: ${dishList(d)}\nTap a fee, or reply to this message with the price.`;
export const slipCaption = (d: Draft) => `Payment slip from ${who(d)}\n${summaryText(d)}\nTap Paid once the money is in.`;

export function parseCallback(data: string) {
	let m = /^s:([\w-]+):(\d+):([yn])$/.exec(data);
	if (m) return { kind: "stock" as const, draft: m[1], index: Number(m[2]), ok: m[3] === "y" };
	m = /^f:([\w-]+):(\d{1,4})$/.exec(data);
	if (m) return { kind: "fee" as const, draft: m[1], fee: Number(m[2]) };
	m = /^p:([\w-]+)$/.exec(data);
	if (m) return { kind: "paid" as const, draft: m[1] };
	m = /^c:([\w-]+)$/.exec(data);
	if (m) return { kind: "cod" as const, draft: m[1] };
	m = /^t:([\w-]+)$/.exec(data);
	if (m) return { kind: "take" as const, draft: m[1] };
	m = /^w:([\w-]+)$/.exec(data);
	if (m) return { kind: "wrong_amount" as const, draft: m[1] };
	// Order page stock counts: the draft's ask number, then y (enough), 0 (none left) or how many are left.
	m = /^q:([\w-]+):(\d{1,2}):(y|\d)$/.exec(data);
	if (m) return { kind: "count" as const, draft: m[1], ask: Number(m[2]), n: m[3] === "y" ? ("yes" as const) : Number(m[3]) };
	// Admin cancel (Damian, 2026-12-21): x: starts it, xr: answers "Is this the cancellation reason?".
	m = /^x:([\w-]+)$/.exec(data);
	if (m) return { kind: "cancel" as const, draft: m[1] };
	m = /^xr:([\w-]+):([yn0])$/.exec(data);
	if (m) return { kind: "cancel_reason" as const, draft: m[1], answer: m[2] === "y" ? ("yes" as const) : m[2] === "n" ? ("no" as const) : ("none" as const) };
	m = /^k:([ds]):([\w-]+)$/.exec(data);
	if (m) return { kind: "stock_pick" as const, draft: "", sourceKind: m[1] === "s" ? ("shared" as const) : ("dish" as const), source: m[2] };
	return null;
}

// A stock count question for the order page (one per shared item or dish whose count is unknown).
export const countQuestion = (a: { name: string; need: number; parts: string }, customer: string | null) =>
	`Stock check (order page)\n${a.name}: ${a.need} needed (${a.parts})\nFor ${customer || "a Messenger customer"}. Enough, none, or how many are left?`;
// A count answer only moves a page draft that is still waiting on its checks.
// A count lands while a request waits for approval (stock_wait / fee_wait: page drafts sent before 2026-12-22).
export const countApplies = (d: { status: string; source?: string | null }) => d.source === "page" && ["approval_wait", "stock_wait", "fee_wait"].includes(d.status);
// How many is a typed answer to "how many are left": a whole number, or "-" for unknown again.
export const parseCount = (text: string): number | null | undefined => {
	const t = (text ?? "").trim();
	if (t === "-") return null;
	return /^\d{1,3}$/.test(t) ? Number(t) : undefined;
};

// A dish that is sold out, switched off by a stock check, or not on the menu at all.
export const unavailableText = (names: string[], hasRest: boolean) =>
	`${names.join("၊ ")}က မရတော့ပါဘူးရှင့် ` + (hasRest ? "တခြားတစ်ခု ပြောင်းယူမလား ကျန်တာပဲ ယူမလားရှင့်" : "ဘာသုံးဆောင်မလဲရှင့်");

// Every dish asked for that can't be made: Damian's line for each shared item that ran out
// ("{item}လေးမရတော့ပါဘူးရှင့်" / "{shared_item}လေးကုန်သွားလို့ပါ", 2026-12-20), then the usual line.
export const goneText = (found: { soldOut: string[]; unknown: string[]; held: Record<string, string[]>; suggest?: string[] }, hasRest: boolean) => {
	const lines = Object.entries(found.held).map(([shared, names]) => `${names.join("၊ ")}လေးမရတော့ပါဘူးရှင့်\n${shared}လေးကုန်သွားလို့ပါ`);
	const gone = [...found.soldOut, ...found.unknown];
	if (gone.length) lines.push(unavailableText(gone, hasRest));
	else if (lines.length && hasRest) lines.push("တခြားတစ်ခု ပြောင်းယူမလား ကျန်တာပဲ ယူမလားရှင့်");
	if (lines.length) for (const s of found.suggest ?? []) lines.push(`${s}လေး ယူမလားရှင့်`); // draft
	return lines.join("\n");
};

// Which Telegram group the Pillow bot posts to: the kitchen answers stock checks, admins do the rest (Damian, 2026-12-21).
export type ChatKind = "stock" | "fee" | "slip" | "cod" | "handover" | "addon" | "feedback" | "kpay";
export const chatFor = (kind: ChatKind, ids: { admins: string; staff: string }) => (kind === "stock" ? ids.staff : ids.admins);
// The only group a button tap is accepted from: a Staff member can't tap an admin's fee or Paid button.
const BUTTON_CHAT: Record<string, ChatKind> = { stock: "stock", count: "stock", fee: "fee", paid: "slip", cod: "cod", cancel: "slip", cancel_reason: "slip" };

// The slip goes to Admins with Paid and Cancel only: Pillow no longer reads chats, so Take over and Wrong amount went (Damian, 2026-12-21).
export const slipButtons = (d: { id: string }) => ({
	inline_keyboard: [[{ text: "✅ Paid", callback_data: `p:${d.id}` }, { text: "❌ Cancel", callback_data: `x:${d.id}` }]],
});
export const buttonChat = (kind: string, ids: { admins: string; staff: string }) => chatFor(BUTTON_CHAT[kind] ?? "slip", ids);

// Take over holds while a taken draft is still open, or its order is still with the shop (Damian, 2026-12-21).
const OPEN_STEPS = ["collecting", "stock_wait", "fee_wait", "pay_wait", "slip_wait"];
export const quietFor = (taken: { status: string; order_status: string | null; delivered_at: string | null }[]) =>
	taken.some((t) => OPEN_STEPS.includes(t.status) || (t.status === "placed" && !t.delivered_at && !["completed", "cancelled"].includes(t.order_status ?? "")));

// ---- Pillow's decision: what to do with a customer message, before and after Gemini reads it.
export type LastOrder = { id: string; number: string; status: string; ride: string | null; track: string; proof: string | null; fulfilment?: string | null; address?: string | null };
export type Ctx = {
	enabled: boolean;
	humanHere: boolean;
	takenOver?: boolean; // an admin tapped Take over: quiet until that order is delivered
	text: string;
	kinds: EventKind[];
	state: "open" | "closed"; // Pillow's own hours (Settings › Pillow), not the shop's opening days
	part: "day" | "night";
	draft: (Draft & { lang?: string }) | null;
	lastOrder: LastOrder | null;
	// A draft whose slip waits for Paid (number null), or the placed order not yet delivered.
	paid?: { id: string; number: string | null; items?: Item[]; fulfilment?: string | null; address?: string | null } | null;
	menuLinks: { day: string; night: string };
	menu: Dish[];
	name: string | null;
	ways: PayWay[];
};
export type Action =
	| { do: "silent"; log: "off" | null }
	| { do: "handover"; reason: string; say: string; note: string }
	| { do: "say"; text: string; proof?: boolean }
	| { do: "order"; reading: Reading }
	| { do: "slip" }
	| { do: "slip_again" }
	| { do: "way"; method: PayWay["method"]; kind: PayWay["kind"] }
	| { do: "cancel" }
	| { do: "note" };

// Burmese only, greetings in English included (Damian, 2026-12-21); Thai is handed over before any reply.
export const langOf = (_text: string): "my" => "my";

// "One moment" is said once per wait: silent when it was already the last thing Pillow said.
export const waitOnce = (lastBotText: string | null, line: string): string | null => (lastBotText === line ? null : line);

// The note names the order when there is one: the paid one, else the last placed one (a complaint after delivery).
export const handover = (ctx: Ctx, reason: string, note?: string): Action => ({
	do: "handover",
	reason,
	say: SAY[langOf(ctx.text)].handover,
	note: note ?? handoverNote(reason, ctx.name, ctx.text, ctx.paid?.number ?? ctx.lastOrder?.number ?? null),
});

// Decisions that need no Gemini call.
export function preRead(ctx: Ctx): Action | null {
	if (!ctx.enabled) return { do: "silent", log: "off" };
	if (ctx.humanHere) return { do: "silent", log: null };
	if (ctx.takenOver) return { do: "silent", log: null };
	if (ctx.state !== "open" && !ctx.draft) return { do: "silent", log: null }; // outside Pillow's hours; an order already started is finished
	const L = SAY[langOf(ctx.text)];
	if (language(ctx.text) === "th") return handover(ctx, "thai");
	if (ctx.kinds.includes("audio")) return { do: "say", text: L.voiceNote }; // Damian: say it's Pillow, can't hear voices
	if (ctx.draft?.status === "pay_wait" && (ctx.kinds.includes("image") || ctx.kinds.includes("payment"))) return { do: "slip" };
	// Two slips for one order are fine: the second goes to admins too (Damian, 2026-12-21).
	if (!ctx.draft && ctx.paid && ctx.paid.number === null && ctx.kinds.includes("image")) return { do: "slip_again" };
	if (ctx.kinds.length && ctx.kinds.every((k) => k === "sticker")) return ctx.draft ? { do: "silent", log: null } : handover(ctx, "media"); // mid-order 👍 is a nod

	return null;
}

// A draft started while another's slip waits for Paid rides with it: same place, no second fee.
export const followPatch = (paid: { id: string; fulfilment?: string | null; address?: string | null }) => ({
	follows: paid.id,
	fee: 0,
	fulfilment: paid.fulfilment ?? null,
	address: paid.address ?? null,
});

// Gemini may repeat the paid order as if it were new: only lines not already paid for are kept.
// Quantities are subtracted: 1 paid and 2 listed leaves 1 new.
const paidKey = (i: Item) => `${i.menu_item_id}|${i.note ?? ""}`;
export const newItemsOnly = (items: Item[], paid: Item[]) => {
	const left = new Map<string, number>();
	for (const p of paid) left.set(paidKey(p), (left.get(paidKey(p)) ?? 0) + p.quantity);
	return items.flatMap((i) => {
		const had = left.get(paidKey(i)) ?? 0;
		left.set(paidKey(i), Math.max(0, had - i.quantity));
		return i.quantity > had ? [{ ...i, quantity: i.quantity - had }] : [];
	});
};

// A draft waiting for Paid, or taken over, counts only this long: an admin who handled it in the POS
// never taps Paid, and an old draft must not shape later orders (final review, 2026-12-21).
export const paidSince = (now = new Date()) => new Date(now.getTime() - 12 * 60 * 60_000).toISOString();

// A placed order still with the shop: being made, ready, or on its way.
export const orderActive = (o: LastOrder | null) => !!o && ["pending", "preparing", "ready", "out_for_delivery"].includes(o.status);

// What admins get for a note after paying: who, which order, and the customer's own words.
export const adminNote = (name: string | null, number: string | null, text: string) =>
	`📝 ${name || "A Messenger customer"} · ${number ? `order ${number}` : "waiting for Paid"}\n${text}`;

export function decide(ctx: Ctx, reading: Reading | null): Action {
	if (!reading) return handover(ctx, "unclear");
	const lang = langOf(ctx.text);
	const L = SAY[lang];
	if (hasAmount(reading.reply)) reading = { ...reading, reply: "" }; // Gemini never writes amounts; the code's own line is used
	// A cancel after paying means a refund (Damian, 2026-12-21); checked before Gemini's own handover reason.
	if (reading.intent === "cancel" && !ctx.draft && (ctx.paid || orderActive(ctx.lastOrder))) return handover(ctx, "cancel_paid");
	// A slip with no order to pay for: money may be sent, so a person looks.
	if (reading.photo === "slip" && !ctx.draft && !ctx.paid) return handover(ctx, "slip_no_order");
	if (reading.handover !== "none") return handover(ctx, reading.handover, reading.handover === "exchange" ? exchangeNote(ctx.name) : undefined);
	const place = reading.address?.trim() || ctx.draft?.address || null;
	// While a slip waits for Paid, a cancel or anything unclear goes to a person (Damian, 2026-12-21).
	if (ctx.paid && ctx.paid.number === null && !ctx.draft && ["other", "pay_method"].includes(reading.intent)) return handover(ctx, "paid_change");

	switch (reading.intent) {
		case "price": {
			const found = matchItems(reading.asked.map((name) => ({ name })), ctx.menu);
			if (found.items.length) return { do: "say", text: priceText(lang, found.items.map((i) => ({ name: i.name, english: i.english, price: i.price }))) };
			const text = goneText(found, false);
			return text ? { do: "say", text } : handover(ctx, "unclear");
		}
		case "fee": {
			const f = feeFor(place);
			if (f) return { do: "say", text: feeText(lang, f.place, f.fee) };
			if (!ctx.draft) return handover(ctx, "fee_question");
			break; // an open order: its own fee step asks an admin
		}
		case "hours":
			return { do: "say", text: L.hours };
		case "menu": {
			const link = ctx.menuLinks[ctx.part]?.trim();
			return link ? { do: "say", text: menuLinkText(lang, ctx.part, link) } : handover(ctx, "unclear");
		}
		case "status": {
			// "How long?" is always 30 minutes; once placed, the tracking link goes with it (Damian, 2026-12-21).
			const o = ctx.lastOrder;
			if (o && o.status === "completed") return { do: "say", text: statusText(lang, o.status, o.track, o.ride), proof: !!o.proof };
			if (o && o.status === "out_for_delivery") return { do: "say", text: statusText(lang, o.status, o.track, o.ride), proof: false };
			return { do: "say", text: orderActive(o) ? `${L.eta}\n${o!.track}` : L.eta, proof: false };
		}
		case "who_are_you":
			return { do: "say", text: L.whoAmI };
		case "note":
			// After paying, a food note or delivery instruction goes to admins as it is (Damian, 2026-12-21).
			if (ctx.paid || orderActive(ctx.lastOrder)) return { do: "note" };
			break; // nothing paid: the note rides on the order being built
		case "cancel":
			if (ctx.draft) return { do: "cancel" };
			break;
	}
	if (reading.pay === "cod" && place && !feeFor(place)) return { do: "say", text: L.codNo };
	// A way to pay asked for by name (TrueMoney, KPay, bank account, phone): only one that is set up and on.
	const method = (["truemoney", "kpay", "promptpay"].includes(reading.pay) ? reading.pay : ctx.draft?.pay === "cod" ? "promptpay" : ctx.draft?.pay ?? "promptpay") as PayWay["method"];
	const kind = reading.pay_way !== "none" ? (reading.pay_way as PayWay["kind"]) : undefined;
	if (kind || reading.pay === "truemoney" || reading.pay === "kpay") {
		const w = pickWay(ctx.ways, method, kind);
		if (!w) return handover(ctx, "pay_way_off");
		if (ctx.draft?.status === "pay_wait") return { do: "way", method, kind: w.kind };
	}
	return { do: "order", reading };
}

// What the summary step sends. COD (nearby list only; pickup pays at the shop) skips the slip: an admin places it.
// COD to anywhere else goes back to the QR with the "no COD" line (Damian, 2026-12-21).
// Everyone gets the PromptPay QR; another way only when the customer asked for it (Damian, 2026-12-20).
// "way:<method>:<kind>": an empty kind means that method's default.
export function summaryPlan(d: Draft): string[] {
	if (d.pay === "cod") {
		if (d.fulfilment === "pickup" || feeFor(d.address)) return ["receipt", "ai_line", "cod_note", "admin_place"];
		return ["receipt", "ai_line", "cod_no", "way:promptpay:qr", "pay_line"];
	}
	const method = d.pay === "truemoney" || d.pay === "kpay" ? d.pay : "promptpay";
	const kind = d.pay_way ?? (method === "promptpay" ? "qr" : "");
	return ["receipt", "ai_line", `way:${method}:${kind}`, ...(method === "kpay" ? ["kpay_admin"] : []), "pay_line"];
}

// The way to send: the one asked for if it is on, else the method's default, else its only way that is on.
export function pickWay(ways: PayWay[], method: string, kind?: string): PayWay | null {
	const on = ways.filter((w) => w.method === method && w.enabled);
	if (kind) return on.find((w) => w.kind === kind) ?? null;
	return on.find((w) => w.is_default) ?? on[0] ?? null;
}

// Ordering again while the last order is still in the kitchen: an add-on, no second fee (Damian, 2026-12-21).
export const addonTarget = (last: LastOrder | null) => (last && ["pending", "preparing", "ready"].includes(last.status) ? last.id : null);

// Hands-free: no person typed in the chat between the draft starting and the order being placed.
export const isHandsFree = (draftCreatedAt: string, placedAt: string, humanTimes: string[]) =>
	!humanTimes.some((t) => t >= draftCreatedAt && t <= placedAt);

// The feedback buttons' payload: fb:<draft>:up | fb:<draft>:down
export function parseFeedback(payload: string) {
	const m = /^fb:([\w-]+):(up|down)$/.exec(payload);
	return m ? { draft: m[1], vote: m[2] as "up" | "down" } : null;
}

// A new place needs a new fee; an add-on that moves somewhere else is no longer riding with the first order.
export function placePatch(d: Draft, patch: Partial<Draft>): Partial<Draft> {
	if (!("fulfilment" in patch) && !("address" in patch)) return patch;
	return { ...patch, fee: null, ...(d.addon_to ? { addon_to: null } : {}), ...(d.follows ? { follows: null } : {}), ...(d.address_check ? { address_check: null } : {}) };
}

// Checked again just before the summary: the first order must still be in the kitchen and not combined.
export const addonStillOpen = (o: { pos_order_status: string; delivered_at: string | null; combined_into: string | null } | null) =>
	!!o && !o.delivered_at && !o.combined_into && ["pending", "preparing", "ready"].includes(o.pos_order_status);

// What Pillow sends when an order is marked Delivered. Pillow's own orders as before; any other delivery order
// of a Messenger-bound customer gets the same lines, without the feedback question (Damian, 2026-12-21).
export function deliveredPlan(o: { order_type: string; proof_path: string | null }, draft: { hands_free: boolean; feedback: string | null } | null) {
	if (!draft && o.order_type !== "delivery") return [];
	const steps: ("delivered" | "photo" | "thanks" | "feedback")[] = ["delivered"];
	if (o.proof_path) steps.push("photo");
	steps.push("thanks");
	if (draft?.hands_free && !draft.feedback) steps.push("feedback");
	return steps;
}

// A half order (still being built or waiting to pay) starts over after an hour of the customer's silence.
// Drafts waiting on the shop (stock, fee, slip) never expire (Damian, 2026-12-21).
// The slip itself (a photo or payment) never expires a draft waiting to pay: the money is sent.
export const isStale = (d: { status: string }, lastCustomerAt: string | null, now = new Date(), kinds: string[] = []) =>
	["collecting", "pay_wait"].includes(d.status) &&
	!(d.status === "pay_wait" && (kinds.includes("image") || kinds.includes("payment"))) &&
	!!lastCustomerAt &&
	now.getTime() - Date.parse(lastCustomerAt) > 60 * 60_000;

// Ask "has your address changed?" only for a Messenger-bound customer whose saved address is another place.
export const needsAddressAsk = (c: { bound: boolean; saved: string | null; given: string | null }) =>
	c.bound && !!c.saved?.trim() && !!c.given?.trim() && !samePlace(c.saved, c.given);

// The answer chips' payload: ad:<draft>:keep (moved, save it) | ad:<draft>:once (this order only)
export function parseAddressAnswer(payload: string) {
	const m = /^ad:([\w-]+):(keep|once)$/.exec(payload);
	return m ? { draft: m[1], answer: m[2] as "keep" | "once" } : null;
}

// The promo picture on the first greeting (Damian, 2026-12-23): its storage path when set and switched on.
// deno-lint-ignore no-explicit-any
export const greetingPicture = (pillow: any): string | null => (pillow?.greeting?.on && pillow.greeting.path ? pillow.greeting.path : null);
