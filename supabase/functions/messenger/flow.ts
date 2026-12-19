// The order flow's pure parts: matching what Gemini read to the menu, the next step, the summary, Telegram texts.
// The code decides the steps; Gemini only reads the customer's words and phrases replies (design: 2026-12-21-messenger-flow-test-design.md).
// The order summary is the POS's own "Copy order" text, so customers get the receipt they already know.
import { generateOrderDetailsText } from "../../../src/utils/orderUtils.js";

export type Item = { menu_item_id: string; name: string; english?: string | null; quantity: number; price: number; note: string | null; stock_check: boolean; stock_ok?: boolean };
export type Draft = {
	id: string;
	status: string;
	items: Item[];
	fulfilment: "delivery" | "pickup" | null;
	address: string | null;
	fee: number | null;
	messenger_name: string | null;
};
type Dish = { id: string; name_burmese: string; name_english: string | null; price: number | string; aliases: unknown; is_active: boolean; requires_stock_check: boolean };
export type Read = { name: string; quantity?: number; note?: string | null };

const norm = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

export function matchItems(read: Read[], dishes: Dish[]) {
	const items: Item[] = [];
	const unknown: string[] = [];
	const soldOut: string[] = [];
	for (const r of read) {
		const want = norm(r.name);
		const d = dishes.find((x) => [x.name_burmese, x.name_english, ...(Array.isArray(x.aliases) ? x.aliases : [])].some((n) => n && norm(n) === want));
		if (!d) unknown.push(r.name.trim());
		else if (!d.is_active) soldOut.push(d.name_burmese.trim());
		else
			items.push({
				menu_item_id: d.id,
				name: d.name_burmese.trim(),
				english: d.name_english?.trim() || null,
				quantity: Number.isInteger(r.quantity) && (r.quantity as number) > 0 ? (r.quantity as number) : 1,
				price: Number(d.price),
				note: r.note?.trim() || null,
				stock_check: !!d.requires_stock_check,
			});
	}
	return { items, unknown, soldOut };
}

export function nextStep(d: Draft) {
	if (!d.items.length) return "need_items";
	if (!d.fulfilment) return "need_fulfilment";
	if (d.fulfilment === "delivery" && !d.address?.trim()) return "need_address";
	if (d.items.some((i) => i.stock_check && !i.stock_ok)) return "stock_check";
	if (d.fee == null) return "fee";
	return "summary";
}

export const total = (d: Draft) => d.items.reduce((s, i) => s + i.price * i.quantity, 0) + Number(d.fee ?? 0);

export function summaryText(d: Draft) {
	const delivery = d.fulfilment === "delivery";
	const subtotal = d.items.reduce((s, i) => s + i.price * i.quantity, 0);
	return generateOrderDetailsText({
		cart: d.items.map((i) => ({ name_burmese: i.name, name_english: i.english, unit_price: i.price, quantity: i.quantity, note: i.note })),
		customerInfo: { name: d.messenger_name, address: delivery ? d.address : null },
		orderType: delivery ? "delivery" : "takeaway",
		subtotal,
		discountAmount: 0,
		deliveryFee: delivery ? Number(d.fee ?? 0) : 0,
		totalAmount: total(d),
	});
}

const who = (d: Pick<Draft, "messenger_name">) => d.messenger_name || "A Messenger customer";
const dishList = (d: Draft) => d.items.map((i) => `${i.name} x${i.quantity}`).join(", ");

export const stockQuestion = (dish: string, customer: string | null) =>
	`[TEST] Stock check\n${dish}\nFor ${customer || "a Messenger customer"}. Do we still have it?`;
export const feeQuestion = (d: Draft) =>
	`[TEST] Delivery fee?\n${d.address}\n${who(d)}: ${dishList(d)}\nTap a fee, or reply to this message with the price.`;
export const slipCaption = (d: Draft) => `[TEST] Payment slip from ${who(d)}\n${summaryText(d)}\nTap Paid once the money is in.`;

export function parseCallback(data: string) {
	let m = /^s:([\w-]+):(\d+):([yn])$/.exec(data);
	if (m) return { kind: "stock" as const, draft: m[1], index: Number(m[2]), ok: m[3] === "y" };
	m = /^f:([\w-]+):(\d{1,4})$/.exec(data);
	if (m) return { kind: "fee" as const, draft: m[1], fee: Number(m[2]) };
	m = /^p:([\w-]+)$/.exec(data);
	if (m) return { kind: "paid" as const, draft: m[1] };
	return null;
}

// A dish that is sold out, switched off by a stock check, or not on the menu at all.
export const unavailableText = (names: string[], hasRest: boolean) =>
	`${names.join("၊ ")}က မရတော့ပါဘူးရှင့် ` + (hasRest ? "တခြားတစ်ခု ပြောင်းယူမလား ကျန်တာပဲ ယူမလားရှင့်" : "ဘာသုံးဆောင်မလဲရှင့်");

// Which Telegram group the Pillow bot posts to: the kitchen answers stock checks, admins do the rest (Damian, 2026-12-21).
export type ChatKind = "stock" | "fee" | "slip" | "cod" | "handover" | "addon" | "feedback";
export const chatFor = (kind: ChatKind, ids: { admins: string; staff: string }) => (kind === "stock" ? ids.staff : ids.admins);
// The only group a button tap is accepted from: a Staff member can't tap an admin's fee or Paid button.
const BUTTON_CHAT: Record<string, ChatKind> = { stock: "stock", fee: "fee", paid: "slip", cod: "cod" };
export const buttonChat = (kind: string, ids: { admins: string; staff: string }) => chatFor(BUTTON_CHAT[kind] ?? "slip", ids);
