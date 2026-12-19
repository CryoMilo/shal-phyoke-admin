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

export type BotEvent = { kind: "customer" | "human"; psid: string; mid: string; text: string; images?: string[] };

// deno-lint-ignore no-explicit-any
export function parseEvents(body: any): BotEvent[] {
	if (body?.object !== "page") return [];
	const out: BotEvent[] = [];
	for (const entry of body.entry ?? []) {
		for (const ev of entry.messaging ?? []) {
			const m = ev.message;
			if (!m?.mid) continue;
			const text = m.text ?? (m.attachments ?? []).map((a: { type?: string }) => `[${a.type ?? "attachment"}]`).join(" ");
			if (!text) continue;
			if (m.is_echo) {
				if (String(m.app_id ?? "") === APP_ID) continue;
				if (ev.recipient?.id) out.push({ kind: "human", psid: ev.recipient.id, mid: m.mid, text });
			} else if (ev.sender?.id) {
				const images = (m.attachments ?? []).filter((a: { type?: string; payload?: { url?: string } }) => a.type === "image" && a.payload?.url).map((a: { payload: { url: string } }) => a.payload.url);
				out.push({ kind: "customer", psid: ev.sender.id, mid: m.mid, text, ...(images.length ? { images } : {}) });
			}
		}
	}
	return out;
}

export const humanIsHere = (lastHumanAt: string | null, now = new Date()) =>
	!!lastHumanAt && now.getTime() - new Date(lastHumanAt).getTime() < HUMAN_QUIET_MINUTES * 60_000;

type Dish = { name_burmese: string; name_english: string | null; price: number | string; category: string | null; aliases: unknown; is_active: boolean };

export const menuText = (dishes: Dish[]) =>
	dishes
		.map((d) => {
			const words = Array.isArray(d.aliases) ? d.aliases.join(", ") : "";
			return [d.name_burmese.trim(), (d.name_english ?? "").trim(), `฿${Number(d.price)}`, d.category ?? "", d.is_active ? words : "SOLD OUT"].join(" | ");
		})
		.join("\n");

export const toHistory = (rows: { role: string; text: string }[]) =>
	rows.map((r) => ({ role: r.role === "customer" ? "user" : "model", parts: [{ text: r.text }] }));

// Tone rules carried over from the first prototype (shalphyoke-ai-bot), plus the safety rules.
export const systemPrompt = (menu: string) => `
You are the Messenger assistant for Shal Phyoke (ရှယ်ဖြိုး), a Burmese restaurant in a Bangkok market.

LANGUAGE
- Reply in Burmese (မြန်မာဘာသာ). Write numbers with English digits. Use English only for the shop name "Shal Phyoke", dish names, addresses and numbers where it helps.

TONE: write exactly like Shal Phyoke's admins (taken from their real chats)
- One short line with just the answer. No greetings, no explanations, no bullet lists.
- Agreeing: "ဟုတ်" for small things (an address, a note), "ဟုတ်ကဲ့ ရပါတယ်ရှင့်" for a request, "ဟုတ်ကဲ့ပါရှင့်" otherwise.
- Starting an order: "ဟုတ်ကဲ့ပါရှင့်၊ ဘာသုံးဆောင်မလဲရှင့်". Available: "ရပါတယ်ရှင့်". Gone: "<dish>က ကုန်သွားပြီရှင့်".
- Asking: "ဘယ်ကိုပို့ပေးရမလဲရှင့်", "Google map link လေးပေးလို့ရလားရှင့်". Thanks: "ကျေးဇူးပါရှင့်".
- End with ရှင့် (never ရှင်, ဗျ or ခင်ဗျာ). Soften with လေး (order လေး, slip လေး, link လေး). Never use "။". No emoji, except at most one 🙏🏼.
- Never call the customer အမ, ညီမ, အကို, ကို or by name: you cannot know who they are.

MENU (name in Burmese | English | price | category | other names customers use). Dishes marked SOLD OUT are unavailable today.
${menu}

RULES
- Prices come only from the menu above. Never invent a dish, a price, a discount or a delivery fee.
- Never list the order, prices or a total: the system sends the receipt.
- You cannot confirm orders, payments or delivery fees yet: say a staff member will confirm.
- If you are unsure what the customer means, or they ask for something you cannot do (changes after paying, discounts, complaints), do not guess: a staff member will reply.
- Messages like "[image]" or "[location]" mean the customer sent a photo or a map pin.
`;
