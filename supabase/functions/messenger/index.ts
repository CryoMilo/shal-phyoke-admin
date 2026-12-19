// Meta's Messenger webhook for the Shal Phyoke Page. GET: Meta checks the address. POST: messages, signed with the app secret.
// First working test: replies with Gemini from the live menu; goes quiet while a person handles the chat. No orders yet.
import { json, serviceClient } from "../_shared/pin.ts";
import { humanIsHere, menuText, parseEvents, systemPrompt, toHistory, verifySignature, type BotEvent } from "./bot.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const GRAPH = "https://graph.facebook.com/v21.0/me/messages";

Deno.serve(async (req) => {
	const url = new URL(req.url);
	if (req.method === "GET") {
		const ok = url.searchParams.get("hub.mode") === "subscribe" && env("META_VERIFY_TOKEN") && url.searchParams.get("hub.verify_token") === env("META_VERIFY_TOKEN");
		return ok ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 }) : json({ error: "Not allowed" }, 403);
	}
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

	const raw = await req.text();
	if (!(await verifySignature(raw, req.headers.get("x-hub-signature-256"), env("META_APP_SECRET")))) return json({ error: "Not allowed" }, 401);
	let body;
	try {
		body = JSON.parse(raw);
	} catch {
		return json({ error: "Bad body" }, 400);
	}
	// Answer Meta at once (it retries slow webhooks); the replies happen after.
	// @ts-ignore EdgeRuntime is the Supabase edge runtime global
	EdgeRuntime.waitUntil(Promise.all(parseEvents(body).map((ev) => handle(ev).catch((e) => console.error("messenger", String(e))))));
	return new Response("EVENT_RECEIVED", { status: 200 });
});

async function handle(ev: BotEvent) {
	const db = serviceClient();
	// A retried delivery has the same mid: the unique index stores it once and we stop there.
	const { data: stored, error } = await db
		.from("bot_messages")
		.upsert({ psid: ev.psid, role: ev.kind, mid: ev.mid, text: ev.text }, { onConflict: "mid", ignoreDuplicates: true })
		.select("id");
	if (error) throw error;
	if (!stored?.length || ev.kind === "human") return;

	const { data: lastHuman } = await db
		.from("bot_messages")
		.select("created_at")
		.eq("psid", ev.psid)
		.eq("role", "human")
		.order("created_at", { ascending: false })
		.limit(1)
		.maybeSingle();
	if (humanIsHere(lastHuman?.created_at ?? null)) return;

	const [{ data: history, error: e1 }, { data: dishes, error: e2 }] = await Promise.all([
		db.from("bot_messages").select("role, text").eq("psid", ev.psid).order("created_at", { ascending: false }).limit(20),
		db.from("menu_items").select("name_burmese, name_english, price, category, aliases, is_active").is("archived_at", null).order("category"),
	]);
	if (e1 || e2) throw e1 ?? e2;

	const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
	const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
		body: JSON.stringify({
			systemInstruction: { parts: [{ text: systemPrompt(menuText(dishes ?? [])) }] },
			contents: toHistory((history ?? []).reverse()),
		}),
		// A hung call would otherwise leave the customer unanswered with nothing in the log.
		signal: AbortSignal.timeout(30_000),
	}).catch((e) => new Response(JSON.stringify({ error: { message: String(e) } }), { status: 599 }));
	const out = await res.json().catch(() => ({}));
	const reply = (out.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
	const usage = out.usageMetadata ?? {};
	const tokensOut = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
	console.log("messenger tokens", model, "in", usage.promptTokenCount, "cached", usage.cachedContentTokenCount ?? 0, "out", tokensOut);
	// No reply on a Gemini failure: the message stays in the Page inbox for staff.
	if (!res.ok || !reply) return console.error("messenger gemini", res.status, out.error?.message ?? "empty reply");

	const sent = await fetch(GRAPH, {
		method: "POST",
		headers: { "content-type": "application/json", authorization: `Bearer ${env("META_PAGE_TOKEN")}` },
		body: JSON.stringify({ recipient: { id: ev.psid }, messaging_type: "RESPONSE", message: { text: reply.slice(0, 2000) } }),
	});
	const sentOut = await sent.json().catch(() => ({}));
	if (!sent.ok) return console.error("messenger send", sent.status, sentOut.error?.message);

	const { error: e3 } = await db.from("bot_messages").insert({
		psid: ev.psid,
		role: "bot",
		mid: sentOut.message_id ?? null,
		text: reply,
		tokens_in: usage.promptTokenCount ?? null,
		tokens_out: tokensOut,
	});
	if (e3) console.error("messenger log", e3.message);
}
