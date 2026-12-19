// Outside services for the Messenger bot: Gemini (reads the customer), Meta (sends to Messenger), Telegram (the Pillow bot; Mint only for the QR placeholder).
import { systemPrompt, toHistory } from "./bot.ts";
import type { Draft, Read } from "./flow.ts";

const env = (k: string) => Deno.env.get(k) ?? "";

// ---- Gemini: the customer's words -> structured reading + a reply. The code decides the steps.
export type Reading = {
	intent: "order" | "question" | "cancel" | "other";
	items: Read[];
	fulfilment: "delivery" | "pickup" | "unknown";
	address: string;
	unsure: boolean;
	reply: string;
};

const SCHEMA = {
	type: "OBJECT",
	properties: {
		intent: { type: "STRING", enum: ["order", "question", "cancel", "other"] },
		items: {
			type: "ARRAY",
			items: { type: "OBJECT", properties: { name: { type: "STRING" }, quantity: { type: "INTEGER" }, note: { type: "STRING" } }, required: ["name", "quantity"] },
		},
		fulfilment: { type: "STRING", enum: ["delivery", "pickup", "unknown"] },
		address: { type: "STRING" },
		unsure: { type: "BOOLEAN" },
		reply: { type: "STRING" },
	},
	required: ["intent", "items", "fulfilment", "address", "unsure", "reply"],
};

const task = (draft: Draft | null) => `
TASK
Read the whole conversation and return JSON:
- intent: "order" when the customer orders or changes their order, "question" for a question, "cancel" when they cancel, otherwise "other".
- items: the customer's FULL current order so far (not only this message). Copy each dish name exactly as the Burmese name in the menu. If they ask for a dish that is not on the menu, list it in their own words (the system tells them it is not available); never swap in a different dish. quantity is a number; note is a request like "less spicy" or "".
- fulfilment: "delivery", "pickup" or "unknown". address: the delivery place if given, else "".
- unsure: true only if they are ordering and you cannot tell which dish they mean, or they ask for something only a person can do (a complaint, a discount, changing a paid order). Greetings and small talk are not unsure: just reply.
- reply: one short line to the customer, in the admins' style from TONE. If something is missing, ask only for that: the dishes, pickup or delivery, the delivery address. Never state a total, a delivery fee or that the order is confirmed: the system sends the summary and staff confirm.
Current draft order (from the system): ${draft ? JSON.stringify({ items: draft.items.map((i) => `${i.name} x${i.quantity}`), fulfilment: draft.fulfilment, address: draft.address }) : "none"}
`;

export async function readMessage(history: { role: string; text: string }[], menu: string, draft: Draft | null) {
	const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
	const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
		body: JSON.stringify({
			systemInstruction: { parts: [{ text: systemPrompt(menu) + task(draft) }] },
			contents: toHistory(history),
			generationConfig: {
				responseMimeType: "application/json",
				responseSchema: SCHEMA,
				// Flash thinks for 30 s+ by default; "minimal" answers in ~5 s. Unset = the model's default.
				...(env("GEMINI_THINKING") ? { thinkingConfig: { thinkingLevel: env("GEMINI_THINKING") } } : {}),
			},
		}),
		// A hung call would otherwise leave the customer unanswered with nothing in the log.
		signal: AbortSignal.timeout(30_000),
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
	if (!res.ok || !reading) console.error("messenger gemini", res.status, out.error?.message ?? "unreadable reply");
	return { reading, tokensIn: usage.promptTokenCount ?? null, tokensOut };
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
export const staffChat = () => env("STAFF_CHAT_ID") || env("ADMIN_CHAT_ID"); // no Staff group set yet: Admins

// The QR placeholder for this test: Mint's Telegram profile photo.
export async function qrImage() {
	const me = await bot("MINT_TOKEN", "getMe", {});
	const photos = await bot("MINT_TOKEN", "getUserProfilePhotos", { user_id: me?.id, limit: 1 });
	const sizes = photos?.photos?.[0] ?? [];
	const file = await bot("MINT_TOKEN", "getFile", { file_id: sizes[sizes.length - 1]?.file_id });
	if (!file?.file_path) return null;
	const res = await fetch(`https://api.telegram.org/file/bot${env("MINT_TOKEN")}/${file.file_path}`);
	return res.ok ? await res.blob() : null;
}
