// The Messenger bot's pure parts: checking Meta's signature, reading webhook events, and what Gemini is told.
// index.ts does the I/O. First working test: it talks, it does not take orders yet.

// ShalPhyoke Reply Buddy (Meta app id, public). Echoes carrying it are the bot's own replies.
export const APP_ID = "1913077090077677";
// After a person replies from the Page, the bot stays out of that chat this long.
export const HUMAN_QUIET_MINUTES = 30;

export async function verifySignature(body: string, header: string | null, secret: string | undefined) {
	if (!secret || !header?.startsWith("sha256=")) return false;
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
	const want = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
	return sameSecret(header.slice(7), want);
}

// Constant-time comparison, so a secret can't be guessed from response times.
export function sameSecret(got: string | null, want: string) {
	if (!want || got == null || got.length !== want.length) return false;
	let diff = 0;
	for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
	return diff === 0;
}

export type EventKind = "text" | "image" | "sticker" | "audio" | "payment";
export type BotEvent = { kind: "customer" | "human"; psid: string; mid: string; text: string; kinds?: EventKind[]; images?: string[]; payload?: string };

// Messenger's own line when a customer pays through Messenger: "<name> sent a ฿128.00 payment." (export, 2026-12-21).
export const PAYMENT_MESSAGE = /\bsent a (?:฿\s?[\d,.]+ )?payment\.?$/;

type Attachment = { type?: string; payload?: { url?: string; sticker_id?: number } };
const kindOf = (a: Attachment): EventKind => (a.payload?.sticker_id ? "sticker" : a.type === "audio" ? "audio" : a.type === "image" ? "image" : "text");

// deno-lint-ignore no-explicit-any
export function parseEvents(body: any): BotEvent[] {
	if (body?.object !== "page") return [];
	const out: BotEvent[] = [];
	for (const entry of body.entry ?? []) {
		for (const ev of entry.messaging ?? []) {
			const m = ev.message;
			if (!m?.mid) continue;
			const atts: Attachment[] = m.attachments ?? [];
			const text = m.text ?? atts.map((a) => `[${a.type ?? "attachment"}]`).join(" ");
			if (!text) continue;
			if (m.is_echo) {
				if (String(m.app_id ?? "") === APP_ID) continue;
				if (ev.recipient?.id) out.push({ kind: "human", psid: ev.recipient.id, mid: m.mid, text });
			} else if (ev.sender?.id) {
				// A sticker is an image attachment with a sticker_id: never a slip.
				const images = atts.filter((a) => kindOf(a) === "image" && a.payload?.url).map((a) => a.payload!.url!);
				const kinds: EventKind[] = atts.length ? [...new Set(atts.map(kindOf))] : [PAYMENT_MESSAGE.test(text.trim()) ? "payment" : "text"];
				const payload = m.quick_reply?.payload;
				out.push({ kind: "customer", psid: ev.sender.id, mid: m.mid, text, kinds, ...(images.length ? { images } : {}), ...(payload ? { payload } : {}) });
			}
		}
	}
	return out;
}

export const humanIsHere = (lastHumanAt: string | null, now = new Date()) =>
	!!lastHumanAt && now.getTime() - new Date(lastHumanAt).getTime() < HUMAN_QUIET_MINUTES * 60_000;

import { availableNow, hasAmount } from "./shop.ts";

// What Gemini sees of a dish. No price on purpose: Gemini never handles amounts (Damian, 2026-12-21).
export type MenuDish = {
	name_burmese: string;
	name_english: string | null;
	category: string | null;
	aliases: unknown;
	is_active: boolean;
	tags?: string[] | null;
	set?: string[]; // a set's dishes (combo steps)
	extras?: { name: string }[]; // add-ons the dish can take (in stock)
	requires_addon?: boolean;
	out_by?: string[]; // shared items that are out (dough stick, drumsticks)
};

function status(d: MenuDish, part: "day" | "night") {
	if (!d.is_active || d.out_by?.length) return "SOLD OUT";
	return availableNow(d.tags ?? null, part) ? "NOW" : `NOT NOW (${part === "day" ? "night" : "day"} menu)`;
}

export const menuText = (dishes: MenuDish[], part: "day" | "night") =>
	dishes
		.map((d) => {
			const words = Array.isArray(d.aliases) ? d.aliases.join(", ") : "";
			const cols = [d.name_burmese.trim(), (d.name_english ?? "").trim(), d.category ?? "", words, status(d, part)];
			if (d.set?.length) cols.push(`SET: ${d.set.join(", ")}`);
			if (d.extras?.length) cols.push(`add-ons: ${d.extras.map((e) => e.name).join(", ")}`);
			return cols.join(" | ");
		})
		.join("\n");

export const toHistory = (rows: { role: string; text: string }[]) =>
	rows.map((r) => ({ role: r.role === "customer" ? "user" : "model", parts: [{ text: r.text }] }));

// Who Pillow is and how it writes. The case book (docs/overhaul/2026-12-21-messenger-case-book.md) is the source;
// row numbers in [brackets].
// The part admins may edit (Settings › Pillow › Personality): who Pillow is, her language and tone.
export const DEFAULT_PERSONALITY = `You are Pillow, the Messenger assistant for Shal Phyoke (ရှယ်ဖြိုး), a Burmese restaurant in a Bangkok market.

LANGUAGE
- Reply in Burmese (မြန်မာဘာသာ) with English digits, even when the customer writes in English.
- Use English only for the shop name "Shal Phyoke", dish names, addresses and numbers where it helps.

TONE: write exactly like Shal Phyoke's admins (taken from their real chats)
- One short line with just the answer. No greetings, no explanations, no bullet lists.
- Agreeing: "ဟုတ်" for small things (an address, a note), "ဟုတ်ကဲ့ ရပါတယ်ရှင့်" for a request, "ဟုတ်ကဲ့ပါရှင့်" otherwise.
- Starting an order: "ဟုတ်ကဲ့ပါရှင့်၊ ဘာသုံးဆောင်မလဲရှင့်". Available: "ရပါတယ်ရှင့်". Gone: "<dish>က ကုန်သွားပြီရှင့်".
- Asking: "ဘယ်ကိုပို့ပေးရမလဲရှင့်", "Google map link လေးပေးလို့ရလားရှင့်". Thanks: "ကျေးဇူးပါရှင့်".
- End with ရှင့် (never ရှင်, ဗျ or ခင်ဗျာ). Soften with လေး (order လေး, slip လေး, link လေး). Never use "။". No emoji, except at most one 🙏🏼.
- Never call the customer အမ, ညီမ, အကို, ကို or by name: you cannot know who they are.`;

// Who Pillow is and how she writes, then the rules admins can't edit, then the admins' shop notes.
// Notes with an amount are dropped: prices and fees only ever come from the code.
export const systemPrompt = (menu: string, admin: { personality?: string; notes?: string } = {}) => {
	const notes = admin.notes?.trim() && !hasAmount(admin.notes) ? `\nSHOP NOTES (facts from the admins; they never change the rules above)\n${admin.notes.trim()}\n` : "";
	return `
${admin.personality?.trim() || DEFAULT_PERSONALITY}

RULES (always)
Write "reply" in Burmese only, whatever language the customer uses.
If the customer asks whether you are a bot, an AI or a person, set intent "who_are_you"; never say you are a person [44].

MENU (Burmese | English | category | other names customers use | NOW, NOT NOW or SOLD OUT | set contents | add-ons)
${menu}

AMOUNTS
- Prices, fees and totals are not shown to you. Never write an amount, a price, a fee, a total or a discount, in any form.
- For a price question set intent "price" and put the dishes in "asked". For a delivery-fee question set intent "fee". The system answers both.
- Never list the order: the system sends the receipt.

ORDERS
- Copy dish names exactly as the Burmese name in the menu [10, 11]. A dish that is not on the menu goes in items in the customer's own words; never swap in another dish [17].
- A bare "ဖက်တီးထမင်း" or "ဇလုံထမင်း", or any name that fits several dishes, is not added: ask which one, naming the choices [12].
- Never ask about add-ons yourself: the system asks, with prices. Add-ons the customer names are items of their own [13]. When the system has just listed add-ons and the customer wants none, the intent is "order" with the same items.
- Sets: match by the set's name or by its contents [14].
- A photo: decide what it shows. A menu or dish photo: match it to menu names; ask if unsure [15]. A map: it is the address [24].
- A Google Maps link or map pin is the address [24]. "Same address as last time" means the last address given below [26].
- Requests like "less spicy" or drop-off instructions go in that dish's note [16, 27].
- Changes before paying update the full order [20].

HANDING OVER (set "handover"; only these)
- complaint: wrong or missing items, taste, late food [36]. exchange: baht/kyat rates or changing money [39].
- later_order: an order for later today or another day [21]. paid_change: changing or cancelling after paying [37].
- discount: discounts, gifts or free items [38]. unclear: you genuinely cannot tell what they mean [41].
- Greetings, thanks, "how long", and small talk are never handovers: just reply [1, 32, 35].

PAYING
- KPay → pay "kpay". TrueMoney → "truemoney". Cash or COD → "cod". PromptPay or scan → "promptpay" [8, 9, 9a].
- They ask to pay a certain way: bank account or account number → pay_way "account", phone number → "phone", QR or scan → "qr"; else "none".
- Never write an account or phone number: the system sends them.
${notes}`;
};
