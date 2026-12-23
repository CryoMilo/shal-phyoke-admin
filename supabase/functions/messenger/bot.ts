// The Messenger webhook's pure parts: checking Meta's signature and reading webhook events. index.ts does the I/O.

// ShalPhyoke Reply Buddy (Meta app id, public). Echoes carrying it are the bot's own replies.
export const APP_ID = "1913077090077677";
// After a person replies from the Page, the bot stays out of that chat this long.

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

// Settings › Pillow still shows this until the Personality row goes (plan Task 5).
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
