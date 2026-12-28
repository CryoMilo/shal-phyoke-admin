// POST (from the database via public.telegram_post) { kind, order_id, extra } -> { sent }
// Says what happened in Telegram as the right bot (Latte, Cocoa, Mint, Wobble). Guarded by a shared secret, not a user JWT.
// The bot tokens and group ids live only here, as function secrets.
// /telegram/wobble is Wobble's webhook: the Approve button under a check-in, guarded by Telegram's secret-token header.
import { json, serviceClient } from "../_shared/pin.ts";
import { sameSecret } from "../_shared/secret.ts";
import { approveButton, approvedId, type CheckIn, checkInText } from "./checkIn.ts";
import { buildMessages, ownPhoto, redact } from "./messages.ts";

const TOKENS = { latte: "LATTE_TOKEN", cocoa: "COCOA_TOKEN", mint: "MINT_TOKEN", wobble: "WOBBLE_TOKEN" } as const;
const CHATS = { admin: "ADMIN_CHAT_ID", staff: "STAFF_CHAT_ID" } as const;

type Db = ReturnType<typeof serviceClient>;

// One call to Telegram as Wobble. Never throws, and never logs the token.
async function wobble(method: string, fields: Record<string, unknown>, photo?: Blob) {
	const form = new FormData();
	for (const [k, v] of Object.entries(fields)) form.append(k, typeof v === "string" ? v : JSON.stringify(v));
	if (photo) form.append("photo", photo, "photo.jpg");
	try {
		const res = await fetch(`https://api.telegram.org/bot${Deno.env.get("WOBBLE_TOKEN")}/${method}`, { method: "POST", body: form });
		const out = await res.json().catch(() => ({}));
		return { id: out.result?.message_id as number | undefined, error: out.ok ? null : String(out.description ?? res.status) };
	} catch (e) {
		return { id: undefined, error: redact(e) };
	}
}

const checkIn = async (db: Db, id: string) => {
	const { data, error } = await db
		.from("staff_check_ins")
		.select("*, person:employees!employee_id(name), helper:employees!helped_by(name), owner:employees!phone_owner(name)")
		.eq("id", id)
		.maybeSingle();
	if (error) throw error;
	return data as (CheckIn & { telegram_id: number | null }) | null;
};

// Says in the group what became of a request, and takes the button away.
async function settleCheckIn(db: Db, id: string) {
	const c = await checkIn(db, id);
	if (!c?.telegram_id || c.status === "waiting") return;
	const fields = { chat_id: Deno.env.get("ADMIN_CHAT_ID"), message_id: c.telegram_id, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } };
	const asText = () => wobble("editMessageText", { ...fields, text: checkInText(c) });
	let { error } = c.photo_path ? await wobble("editMessageCaption", { ...fields, caption: checkInText(c) }) : await asText();
	if (error?.includes("no caption")) ({ error } = await asText()); // the photo hadn't loaded, so it was sent as text
	if (error && !error.includes("not modified")) console.error("telegram: check-in edit", error);
}

async function askCheckIn(db: Db, id: string) {
	const c = await checkIn(db, id);
	if (!c || c.status !== "waiting" || c.telegram_id) return 0;
	const { data: photo } = c.photo_path ? await db.storage.from("check-in-photos").download(c.photo_path) : { data: null };
	const lost = !!c.photo_path && !photo;
	const text = checkInText(c, lost);
	// No button until the webhook is set up (release runbook): a tap would do nothing.
	const canTap = !lost && !!Deno.env.get("WOBBLE_WEBHOOK_SECRET");
	const fields = { chat_id: Deno.env.get("ADMIN_CHAT_ID"), parse_mode: "HTML", ...(!canTap ? {} : { reply_markup: { inline_keyboard: [[approveButton(id)]] } }) };
	const sent = photo ? await wobble("sendPhoto", { ...fields, caption: text }, photo) : await wobble("sendMessage", { ...fields, text });
	if (!sent.id) {
		console.error("telegram: check-in", sent.error);
		await db.from("telegram_failures").insert({ kind: "check_in", bot: "wobble", chat: "admin", error: String(sent.error).slice(0, 500) });
		return 0;
	}
	const { error } = await db.from("staff_check_ins").update({ telegram_id: sent.id }).eq("id", id);
	if (error) throw error;
	await settleCheckIn(db, id); // an admin may have decided in the app while this was sending
	return 1;
}

// Tonight's leftovers: one message a day in Staff. A correction changes that message instead of posting another.
async function closingStock(db: Db, day: string, first: boolean) {
	const read = async () => {
		const [report, saved] = await Promise.all([
			db.rpc("closing_report", { p_day: day }),
			db.from("app_settings").select("value").eq("key", "telegram").maybeSingle(),
		]);
		if (report.error) throw report.error;
		const [m] = report.data ? buildMessages({ kind: "closing_stock", extra: report.data }, null, null, saved.data?.value ?? {}) : [];
		return { report: report.data, text: m?.text };
	};
	const chat_id = Deno.env.get("STAFF_CHAT_ID");
	const edit = async (message_id: number, text: string) => {
		const { error } = await wobble("editMessageText", { chat_id, message_id, parse_mode: "HTML", text });
		if (error && !error.includes("not modified")) console.error("telegram: closing stock edit", error);
	};
	const { report, text } = await read();
	if (!text) return 0; // switched off
	if (report.telegram_id) {
		await edit(report.telegram_id, text);
		return 0;
	}
	if (!first) return 0; // the first message is still sending (it checks for corrections below), or never went out
	const sent = await wobble("sendMessage", { chat_id, parse_mode: "HTML", text });
	if (!sent.id) {
		console.error("telegram: closing stock", sent.error);
		await db.from("telegram_failures").insert({ kind: "closing_stock", bot: "wobble", chat: "staff", error: String(sent.error).slice(0, 500) });
		return 0;
	}
	const { error } = await db.from("closing_reports").update({ telegram_id: sent.id }).eq("day", day);
	if (error) throw error;
	const now = await read(); // corrected while this was sending
	if (now.text && now.text !== text) await edit(sent.id, now.text);
	return 1;
}

// deno-lint-ignore no-explicit-any
async function onTap(update: any) {
	const tap = update.callback_query;
	const id = approvedId(tap, Deno.env.get("ADMIN_CHAT_ID"));
	if (!id) return;
	let answer = "Approved";
	try {
		const db = serviceClient();
		const { data: first, error } = await db.rpc("approve_check_in_telegram", { p_id: id, p_name: String(tap.from?.first_name || "Telegram").slice(0, 40) });
		if (error) throw error;
		// First: the database's own message updates the group. Otherwise the button was still there, so update it here.
		if (!first) {
			answer = "Already decided";
			await settleCheckIn(db, id);
		}
	} catch (e) {
		console.error("telegram: approve", redact(e));
		answer = "Couldn’t save it. Try again";
	}
	await wobble("answerCallbackQuery", { callback_query_id: tap.id, text: answer });
}

Deno.serve(async (req) => {
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
	if (new URL(req.url).pathname.endsWith("/wobble")) {
		if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), Deno.env.get("WOBBLE_WEBHOOK_SECRET") ?? "")) return json({ error: "Not allowed" }, 401);
		await onTap(await req.json().catch(() => ({})));
		return json({ ok: true });
	}
	if (!sameSecret(req.headers.get("x-telegram-secret"), Deno.env.get("TELEGRAM_SECRET") ?? "")) return json({ error: "Not allowed" }, 401);

	try {
		const event = await req.json();
		const db = serviceClient();
		if (event.kind === "check_in") return json({ sent: await askCheckIn(db, event.extra?.id) });
		if (event.kind === "check_in_decided") {
			await settleCheckIn(db, event.extra?.id);
			return json({ sent: 0 });
		}
		if (event.kind === "closing_stock") return json({ sent: await closingStock(db, event.extra?.day, event.extra?.first === true) });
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
