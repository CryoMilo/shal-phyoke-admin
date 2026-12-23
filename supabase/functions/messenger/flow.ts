// Pillow's pure parts: the order summary, Telegram routing, feedback and the delivered steps.
// The order summary is the POS's own "Copy order" text, so customers get the receipt they already know.
import { generateOrderDetailsText } from "../../../src/utils/orderUtils.js";
import { lineTotal } from "../../../src/utils/orderMath.js";
import { SAY } from "./lines.ts";
export type { PayWay } from "./lines.ts";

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

export const countApplies = (d: { status: string; source?: string | null }) => d.source === "page" && ["approval_wait", "stock_wait", "fee_wait"].includes(d.status);
// How many is a typed answer to "how many are left": a whole number, or "-" for unknown again.

export type ChatKind = "stock" | "fee" | "slip" | "cod" | "handover" | "addon" | "feedback" | "kpay";
export const chatFor = (kind: ChatKind, ids: { admins: string; staff: string }) => (kind === "stock" ? ids.staff : ids.admins);

export const isHandsFree = (draftCreatedAt: string, placedAt: string, humanTimes: string[]) =>
	!humanTimes.some((t) => t >= draftCreatedAt && t <= placedAt);

// The feedback buttons' payload: fb:<draft>:up | fb:<draft>:down
export function parseFeedback(payload: string) {
	const m = /^fb:([\w-]+):(up|down)$/.exec(payload);
	return m ? { draft: m[1], vote: m[2] as "up" | "down" } : null;
}

// A new place needs a new fee; an add-on that moves somewhere else is no longer riding with the first order.

export const addonStillOpen = (o: { pos_order_status: string; delivered_at: string | null; combined_into: string | null } | null) =>
	!!o && !o.delivered_at && !o.combined_into && ["pending", "preparing", "ready"].includes(o.pos_order_status);

// What Pillow sends when an order is marked Delivered. Pillow's own orders as before; any other delivery order
// of a Messenger-bound customer gets the same lines, without the feedback question (Damian, 2026-12-21).
export function deliveredPlan(o: { order_type: string; proof_path?: string | null }, draft: { hands_free: boolean; feedback: string | null } | null) {
	if (!draft && o.order_type !== "delivery") return [];
	// The proof photo goes on its own as soon as it is uploaded (Damian, 2026-12-24).
	const steps: ("delivered" | "thanks" | "feedback")[] = ["delivered", "thanks"];
	if (draft?.hands_free && !draft.feedback) steps.push("feedback");
	return steps;
}

// The promo picture on the first greeting (Damian, 2026-12-23): its storage path when set and switched on.
// deno-lint-ignore no-explicit-any
export const greetingPicture = (pillow: any): string | null => (pillow?.greeting?.on && pillow.greeting.path ? pillow.greeting.path : null);

// What Pillow says when the shop moves an order on (Damian, 2026-12-24): Ready only for customers who come
// to the shop; Out for delivery with the ride link when there is one.
export function statusPlan(o: { order_type: string; status: string; ride_link: string | null }): string[] {
	if (o.status === "ready") return o.order_type === "takeaway" || o.order_type === "pickup" ? [SAY.my.ready] : [];
	if (o.status === "out_for_delivery") return [o.ride_link ? `${SAY.my.outForDelivery}\n${o.ride_link}` : SAY.my.outForDelivery];
	return [];
}
