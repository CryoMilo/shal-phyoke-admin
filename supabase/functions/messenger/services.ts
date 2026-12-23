// Outside services for the Messenger bot: Gemini (reads the customer), Meta (sends to Messenger), Telegram (the Pillow bot; Mint only for the QR placeholder).

const env = (k: string) => Deno.env.get(k) ?? "";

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

