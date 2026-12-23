// Outside services for the Messenger bot: Gemini (reads the customer), Meta (sends to Messenger), Telegram (the Pillow bot; Mint only for the QR placeholder).
import { systemPrompt, toHistory } from "./bot.ts";
import type { Draft, Read } from "./flow.ts";

const env = (k: string) => Deno.env.get(k) ?? "";

// ---- Gemini: the customer's words (and photos) -> what they mean + one reply line. The code decides the steps.
export const INTENTS = ["order", "cancel", "price", "fee", "hours", "menu", "status", "pay_method", "who_are_you", "thanks", "smalltalk", "note", "other"] as const;
export const HANDOVERS = ["none", "unclear", "complaint", "exchange", "later_order", "paid_change", "discount"] as const;
export type Reading = {
	intent: (typeof INTENTS)[number];
	items: Read[]; // the full current order, menu names copied exactly
	asked: string[]; // dishes a price question is about
	fulfilment: "delivery" | "pickup" | "unknown";
	address: string;
	pay: "promptpay" | "truemoney" | "cod" | "kpay" | "none";
	pay_way: "qr" | "account" | "phone" | "none";
	handover: (typeof HANDOVERS)[number];
	photo: "none" | "menu" | "dish" | "map" | "slip" | "other";
	reply: string; // one line, admins' style; never an amount
	address_changed?: "yes" | "no" | "none"; // the answer to "has your address changed?"
};

const str = { type: "STRING" };
const SCHEMA = {
	type: "OBJECT",
	properties: {
		intent: { type: "STRING", enum: [...INTENTS] },
		items: { type: "ARRAY", items: { type: "OBJECT", properties: { name: str, quantity: { type: "INTEGER" }, note: str }, required: ["name", "quantity"] } },
		asked: { type: "ARRAY", items: str },
		fulfilment: { type: "STRING", enum: ["delivery", "pickup", "unknown"] },
		address: str,
		pay: { type: "STRING", enum: ["promptpay", "truemoney", "cod", "kpay", "none"] },
		pay_way: { type: "STRING", enum: ["qr", "account", "phone", "none"] },
		address_changed: { type: "STRING", enum: ["yes", "no", "none"] },
		handover: { type: "STRING", enum: [...HANDOVERS] },
		photo: { type: "STRING", enum: ["none", "menu", "dish", "map", "slip", "other"] },
		reply: str,
	},
	required: ["intent", "items", "asked", "fulfilment", "address", "pay", "pay_way", "handover", "photo", "reply"],
};

export type Facts = { lastAddress: string | null; images: string[]; paid?: string[] | null };

const task = (draft: Draft | null, facts: Facts) => `
TASK
Read the whole conversation (and any photo) and return JSON:
- intent: "order" when they order or change the order, "cancel" when they cancel it, "price" / "fee" / "hours" / "menu" (they want the menu) / "status" (where is my order, how long) / "pay_method" (how to pay, COD, KPay, TrueMoney) / "who_are_you" / "thanks" / "smalltalk" / "note" (after they paid: a note for food already ordered, like no chilli or no greens, or delivery instructions, like call me downstairs or leave it with the guard), else "other".
- items: the customer's FULL current order so far (not only this message), as described in ORDERS. quantity is a number; note is a request or "".
- asked: for a price question, the dishes asked about, menu names; else [].
- fulfilment: "delivery", "pickup" or "unknown". address: the delivery place if given (a Maps link counts), else "".
- pay: as in PAYING, else "none". pay_way: as in PAYING, else "none". handover: as in HANDING OVER, else "none". photo: what the latest photo shows, else "none".
- address_changed: when the shop just asked whether their address changed: "yes" (they moved), "no" (only this time), else "none".
- reply: one short line to the customer in the admins' style from TONE. If something is missing, ask only for that: which dish, pickup or delivery, the address. Never an amount, and never say the order is confirmed.
Current draft order (from the system): ${draft ? JSON.stringify({ items: draft.items.map((i) => `${i.name} x${i.quantity}`), fulfilment: draft.fulfilment, address: draft.address }) : "none"}
Last delivery address this customer used: ${facts.lastAddress || "none"}
Already paid, waiting for the shop to confirm (never repeat these in items; items lists only what they add now): ${facts.paid?.length ? facts.paid.join(", ") : "none"}
`;

// Up to two photos go to Gemini with the latest message, so it can read a menu photo or a map screenshot.
async function photoParts(urls: string[]) {
	const parts = [];
	for (const url of urls.slice(0, 2)) {
		const res = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
		const type = res?.headers.get("content-type") ?? "";
		if (!res?.ok || !type.startsWith("image/")) continue;
		const bytes = new Uint8Array(await res.arrayBuffer());
		if (bytes.length > 4_000_000) continue;
		let bin = "";
		for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		parts.push({ inlineData: { mimeType: type, data: btoa(bin) } });
	}
	return parts;
}

// Google's model is sometimes busy (503) or slow: the same model once more after a pause, then the lighter one,
// before the chat goes to a person (Damian, 2026-12-21).
const LITE = "gemini-3.5-flash-lite";
export const timing = { pauseMs: 1500 };
export const attempts = (model: string) => (model === LITE ? [model, model] : [model, model, LITE]);
export const retryable = (status: number) => [429, 500, 503, 504, 599].includes(status);

// admin: the Gemini key from Vault (else the env key) and the admins' personality and shop notes.
export async function readMessage(
	history: { role: string; text: string }[],
	menu: string,
	draft: Draft | null,
	facts: Facts = { lastAddress: null, images: [] },
	admin: { key?: string | null; personality?: string; notes?: string } = {},
) {
	const contents = toHistory(history);
	const photos = await photoParts(facts.images);
	const last = contents[contents.length - 1];
	if (photos.length && last?.role === "user") (last.parts as unknown[]).push(...photos);
	const body = JSON.stringify({
		systemInstruction: { parts: [{ text: systemPrompt(menu, admin) + task(draft, facts) }] },
		contents,
		generationConfig: {
			responseMimeType: "application/json",
			responseSchema: SCHEMA,
			// Flash thinks for 30 s+ by default; "minimal" answers in ~5 s. Unset = the model's default.
			...(env("GEMINI_THINKING") ? { thinkingConfig: { thinkingLevel: env("GEMINI_THINKING") } } : {}),
		},
	});
	const tries = attempts(env("GEMINI_MODEL") || LITE);
	for (let i = 0; i < tries.length; i++) {
		if (i === 1) await new Promise((r) => setTimeout(r, timing.pauseMs));
		const model = tries[i];
		const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
			method: "POST",
			headers: { "content-type": "application/json", "x-goog-api-key": admin.key || env("GEMINI_API_KEY") },
			body,
			// A hung call would otherwise leave the customer unanswered with nothing in the log.
			signal: AbortSignal.timeout(12_000),
		}).catch((e) => new Response(JSON.stringify({ error: { message: String(e) } }), { status: 599 }));
		const out = await res.json().catch(() => ({}));
		const usage = out.usageMetadata ?? {};
		const tokensOut = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
		console.log("messenger tokens", model, "in", usage.promptTokenCount, "out", tokensOut);
		let reading: Reading | null = null;
		try {
			reading = JSON.parse((out.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join(""));
		} catch {
			reading = null;
		}
		if (res.ok && reading) return { reading, tokensIn: usage.promptTokenCount ?? null, tokensOut };
		console.error("messenger gemini", res.status, model, out.error?.message ?? "unreadable reply");
		if (!retryable(res.status)) return { reading: null, tokensIn: usage.promptTokenCount ?? null, tokensOut };
	}
	return { reading: null, tokensIn: null, tokensOut: 0 };
}

// ---- Meta: send to the customer as the Page.
const GRAPH = "https://graph.facebook.com/v21.0";
const pageAuth = () => ({ authorization: `Bearer ${env("META_PAGE_TOKEN")}` });

export async function sendText(psid: string, text: string) {
	const res = await fetch(`${GRAPH}/me/messages`, {
		method: "POST",
		headers: { "content-type": "application/json", ...pageAuth() },
		body: JSON.stringify({ recipient: { id: psid }, messaging_type: "RESPONSE", message: { text: text.slice(0, 2000) } }),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) console.error("messenger send", res.status, out.error?.message);
	return res.ok ? (out.message_id as string) : null;
}

// A line with tap buttons under it (Messenger quick replies); a tap comes back as a message carrying the payload.
export async function sendQuickReplies(psid: string, text: string, replies: { title: string; payload: string }[]) {
	const res = await fetch(`${GRAPH}/me/messages`, {
		method: "POST",
		headers: { "content-type": "application/json", ...pageAuth() },
		body: JSON.stringify({
			recipient: { id: psid },
			messaging_type: "RESPONSE",
			message: { text, quick_replies: replies.map((r) => ({ content_type: "text", title: r.title.slice(0, 20), payload: r.payload })) },
		}),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) console.error("messenger quick replies", res.status, out.error?.message);
	return res.ok ? (out.message_id as string) : null;
}

// A line with one button that opens a page full-height inside Messenger (the order page).
export async function sendButton(psid: string, text: string, title: string, url: string) {
	const res = await fetch(`${GRAPH}/me/messages`, {
		method: "POST",
		headers: { "content-type": "application/json", ...pageAuth() },
		body: JSON.stringify({
			recipient: { id: psid },
			messaging_type: "RESPONSE",
			message: { attachment: { type: "template", payload: { template_type: "button", text, buttons: [{ type: "web_url", url, title: title.slice(0, 20), webview_height_ratio: "full" }] } } },
		}),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) console.error("messenger button", res.status, out.error?.message);
	return res.ok ? (out.message_id as string) : null;
}

// The first greeting with a promo picture: one card, the picture cropped square, the line as its title (Messenger keeps
// 80 characters) and the same page button.
export async function sendCard(psid: string, imageUrl: string, text: string, title: string, url: string) {
	const res = await fetch(`${GRAPH}/me/messages`, {
		method: "POST",
		headers: { "content-type": "application/json", ...pageAuth() },
		body: JSON.stringify({
			recipient: { id: psid },
			messaging_type: "RESPONSE",
			message: {
				attachment: {
					type: "template",
					payload: {
						template_type: "generic",
						image_aspect_ratio: "square",
						elements: [{ title: text.slice(0, 80), image_url: imageUrl, buttons: [{ type: "web_url", url, title: title.slice(0, 20), webview_height_ratio: "full" }] }],
					},
				},
			},
		}),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) console.error("messenger card", res.status, out.error?.message);
	return res.ok ? (out.message_id as string) : null;
}

// Upload a picture as an attachment; returns its id so it can be sent again without uploading.
export async function sendImage(psid: string, image: Blob | string) {
	const form = new FormData();
	form.append("recipient", JSON.stringify({ id: psid }));
	form.append("messaging_type", "RESPONSE");
	if (typeof image === "string") form.append("message", JSON.stringify({ attachment: { type: "image", payload: { attachment_id: image } } }));
	else {
		form.append("message", JSON.stringify({ attachment: { type: "image", payload: { is_reusable: true } } }));
		form.append("filedata", image, "image.jpg");
	}
	const res = await fetch(`${GRAPH}/me/messages`, { method: "POST", headers: pageAuth(), body: form });
	const out = await res.json().catch(() => ({}));
	if (!res.ok) console.error("messenger image", res.status, out.error?.message);
	return (out.attachment_id as string) ?? null;
}

export async function profileName(psid: string) {
	const res = await fetch(`${GRAPH}/${psid}?fields=first_name,last_name`, { headers: pageAuth() }).catch(() => null);
	const out = res?.ok ? await res.json().catch(() => ({})) : {};
	return [out.first_name, out.last_name].filter(Boolean).join(" ") || null;
}

// ---- Telegram.
async function bot(tokenKey: string, method: string, body: Record<string, unknown>) {
	const res = await fetch(`https://api.telegram.org/bot${env(tokenKey)}/${method}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	}).catch(() => null);
	const out = res ? await res.json().catch(() => ({})) : {};
	if (!out.ok) console.error("messenger telegram", method, out.description ?? res?.status);
	return out.result;
}
export const tg = (method: string, body: Record<string, unknown>) => bot("PILLOW_TOKEN", method, body);
export const adminChat = () => env("ADMIN_CHAT_ID");
// Pillow's own setting: STAFF_CHAT_ID is the shop's Staff group, which Pillow is not in yet. Unset: Admins.
export const staffChat = () => env("PILLOW_STAFF_CHAT_ID") || env("ADMIN_CHAT_ID");

