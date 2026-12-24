// POST (from the database via public.telegram_post) { kind, order_id, extra } -> { sent }
// Says what happened in Telegram as the right bot (Latte, Cocoa, Mint, Wobble). Guarded by a shared secret, not a user JWT.
// The bot tokens and group ids live only here, as function secrets.
import { json, serviceClient } from "../_shared/pin.ts";
import { sameSecret } from "../_shared/secret.ts";
import { buildMessages, ownPhoto, redact } from "./messages.ts";

const TOKENS = { latte: "LATTE_TOKEN", cocoa: "COCOA_TOKEN", mint: "MINT_TOKEN", wobble: "WOBBLE_TOKEN" } as const;
const CHATS = { admin: "ADMIN_CHAT_ID", staff: "STAFF_CHAT_ID" } as const;

Deno.serve(async (req) => {
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
	if (!sameSecret(req.headers.get("x-telegram-secret"), Deno.env.get("TELEGRAM_SECRET") ?? "")) return json({ error: "Not allowed" }, 401);

	try {
		const event = await req.json();
		const db = serviceClient();
		let order = null;
		let photo: Blob | null = null;
		if (event.order_id) {
			const { data, error } = await db.from("orders").select("*").eq("id", event.order_id).maybeSingle();
			if (error) throw error;
			order = data;
		}
		// In-house: who has it is the trip's employee until "delivered" records the name.
		if (order?.delivery_trip_id && !order.delivered_by_name) {
			const { data } = await db.from("delivery_trips").select("employees(name)").eq("id", order.delivery_trip_id).maybeSingle();
			order.delivered_by_name = data?.employees?.name ?? null;
		}
		// The photo itself goes to Telegram (not a link): no link to expire, and it works from the local stack too.
		const file =
			event.kind === "proof" ? ["order-proofs", order?.proof_path] : event.kind === "refund" ? ["refund-photos", order?.refund_photo_path] : [];
		if (file[1] && ownPhoto(order?.id, file[1])) {
			const { data, error } = await db.storage.from(file[0]).download(file[1]);
			if (error) console.error("telegram: photo", event.kind, error.message);
			photo = data ?? null;
		}

		// Wording and switches from Settings › Bot alerts; the defaults in templates.ts when nothing is saved.
		const { data: saved } = await db.from("app_settings").select("value").eq("key", "telegram").maybeSingle();
		// A send that fails is recorded (the day report counts them), never retried: a retry could post it twice.
		const failed = (m: { bot: string; chat: string }, error: string) =>
			db.from("telegram_failures").insert({ kind: event.kind, bot: m.bot, chat: m.chat, error: error.slice(0, 500) }).then(({ error: e }) => {
				if (e) console.error("telegram: failure log", e.message);
			});

		let sent = 0;
		for (const m of buildMessages({ kind: event.kind, extra: event.extra ?? {} }, order, photo ? "attached" : null, saved?.value ?? {})) {
			const token = Deno.env.get(TOKENS[m.bot]);
			const chat = Deno.env.get(CHATS[m.chat]);
			if (!token || !chat) {
				console.warn("telegram: missing secret for", m.bot, m.chat);
				await failed(m, "missing secret");
				continue;
			}
			const fields: Record<string, string> = { chat_id: chat, parse_mode: "HTML" };
			if (m.photo) fields.caption = m.text;
			else Object.assign(fields, { text: m.text, disable_web_page_preview: "true" });
			if (m.button) fields.reply_markup = JSON.stringify({ inline_keyboard: [[m.button]] });
			const form = new FormData();
			for (const [k, v] of Object.entries(fields)) form.append(k, v);
			if (m.photo && photo) form.append("photo", photo, "photo.jpg");
						try {
				const res = await fetch(`https://api.telegram.org/bot${token}/${m.photo ? "sendPhoto" : "sendMessage"}`, {
					method: "POST",
					body: form,
				});
				const out = await res.json().catch(() => ({}));
				if (!out.ok) {
					console.error("telegram", event.kind, m.bot, out.description ?? res.status);
					await failed(m, String(out.description ?? res.status));
				} else sent++;
			} catch (e) {
				console.error("telegram", event.kind, m.bot, redact(e));
				await failed(m, redact(e));
			}
		}
		return json({ sent });
	} catch (e) {
		console.error("telegram", redact(e));
		return json({ sent: 0, error: "Send failed" });
	}
});
