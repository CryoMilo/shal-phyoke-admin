// Meta's Messenger webhook for the Shal Phyoke Page, plus the flow test's two internal routes:
//   /messenger           GET: Meta checks the address. POST: messages, signed with the app secret.
//   /messenger/telegram  The Pillow Telegram bot's webhook: button taps and replies in the Admins group (Telegram secret-token header).
//   /messenger/event     From the database (pg_net): an order's status, proof photo or delivery (x-telegram-secret).
// Pillow is no longer an AI: customers order in the Order App (/page), the shop acts in the POS (/pos).
import { cors, json, rateOk, serviceClient } from "../_shared/pin.ts";
import { capped } from "../_shared/body.ts";
import { sameSecret } from "../_shared/secret.ts";
import { language } from "./shop.ts";
import { closedMessage } from "../../../src/utils/closedDays.js";
import { hoursOf, isAnswering } from "../../../src/utils/pillowHours.js";
import { parseEvents, verifySignature, type BotEvent } from "./bot.ts";
import { statusPlan, parseCallback, tapPlan, greetingPicture, followUps, addonStillOpen, isHandsFree, parseFeedback, chatFor, deliveredPlan, countApplies, type Draft, type Item, type PayWay } from "./flow.ts";
import { SAY, backLine, placed, type Lang } from "./lines.ts";
import { adminChat, staffChat, tg, profileName, sendButton, sendCard, sendImage, sendQuickReplies, sendText } from "./services.ts";
import { batchShort, customerName, sentName, keepsMatches, customerPlan, requestPing, matchOpen, samePlace, nearbyAddress, pausedNow, type Place, approvable, asks, buttonPlan, cartBlock, clockActions, editingOrder, keptLinks, remindDue, sourceNeeds, takingOrders, slipType, switchedOff, type DishRow, newToken, notesText, overCount, pageStatus, PageError, toItems, type MenuItem, type StoredAsk, type PageItem, type PageLine, type SafeRow, type Source, type StockRow } from "./page.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const groups = () => ({ admins: adminChat(), staff: staffChat() });
const OPEN = ["collecting", "approval_wait", "stock_wait", "fee_wait", "pay_wait", "slip_wait"];
type Db = ReturnType<typeof serviceClient>;
type Row = Draft & { psid: string; fee_message_id: number | null; order_id: string | null; lang: Lang; pay: string; pay_way: string | null; addon_to: string | null };

// Every customer line lives in lines.ts, in the language the draft was started in.
const T = (_d?: unknown) => SAY.my; // Burmese only (Damian, 2026-12-21)

// One row per thing Pillow does, for the admin page's numbers.
const logEvent = (db: Db, psid: string, kind: string, extra: Record<string, unknown> = {}) =>
	db.from("bot_events").insert({ psid, kind, ...extra }).then(({ error }) => error && console.error("messenger event", error.message));

Deno.serve(async (req) => {
	const url = new URL(req.url);
	const run = (p: Promise<unknown>) =>
		// @ts-ignore EdgeRuntime is the Supabase edge runtime global
		EdgeRuntime.waitUntil(p.catch((e) => console.error("messenger", String(e))));

	if (url.pathname.endsWith("/telegram")) {
		if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), env("TELEGRAM_WEBHOOK_SECRET"))) return json({ error: "Not allowed" }, 401);
		run(onTelegram(await req.json()));
		return json({ ok: true });
	}
	const page = /\/page\/([a-z]+)$/.exec(url.pathname)?.[1];
	if (page && PAGE_ROUTES.includes(page)) {
		if (req.method === "OPTIONS") return new Response(null, { headers: cors });
		if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
		return onPage(req, page);
	}
	const pos = /\/pos\/([a-z]+)$/.exec(url.pathname)?.[1];
	if (pos && POS_ROUTES.includes(pos)) {
		if (req.method === "OPTIONS") return new Response(null, { headers: cors });
		if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
		return onPos(req, pos);
	}
	if (url.pathname.endsWith("/event")) {
		if (!sameSecret(req.headers.get("x-telegram-secret"), env("TELEGRAM_SECRET"))) return json({ error: "Not allowed" }, 401);
		run(onEvent(await req.json()));
		return json({ ok: true });
	}

	if (req.method === "GET") {
		const ok = url.searchParams.get("hub.mode") === "subscribe" && sameSecret(url.searchParams.get("hub.verify_token"), env("META_VERIFY_TOKEN"));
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
	run(Promise.all(parseEvents(body).map((ev) => onCustomer(ev))));
	return new Response("EVENT_RECEIVED", { status: 200 });
});

// ---- helpers
async function say(db: Db, psid: string, text: string) {
	if (!text?.trim()) return;
	const mid = await sendText(psid, text);
	if (mid) await db.from("bot_messages").insert({ psid, role: "bot", mid, text });
}

// The PromptPay / TrueMoney QR from the private "pillow" bucket, uploaded to Messenger once per server start.
// No picture (not set up, or the download failed): admins send a way to pay by hand. Never a stand-in picture.
const qrIds: Record<string, string | null> = {};
const asDraft = (r: Row): Row => ({ ...r, fee: r.fee == null ? null : Number(r.fee), items: (r.items ?? []) as Item[] });

// Writes only if the draft is still at the step it was read at: a customer message and an admin tap racing
// can't overwrite each other (e.g. change the dishes after the slip was posted for Paid).
async function save(db: Db, d: Row, patch: Partial<Row>) {
	const { data, error } = await db
		.from("bot_orders")
		.update({ ...patch, updated_at: new Date().toISOString() })
		.eq("id", d.id)
		.eq("status", d.status)
		.select("id");
	if (error) throw error;
	if (!data?.length) throw new Error(`draft ${d.id} moved on from ${d.status}; change dropped`);
	Object.assign(d, patch);
}

// Like save(), but also only if nobody else wrote the draft since it was read. False: re-read and try again.
// The payment accounts the Order App shows on its pay screen.
const payWays = async (db: Db): Promise<PayWay[]> => ((await db.from("payment_ways").select("*")).data ?? []) as PayWay[];

async function saveIfUnchanged(db: Db, d: Row, patch: Partial<Row>) {
	const { data, error } = await db
		.from("bot_orders")
		.update({ ...patch, updated_at: new Date().toISOString() })
		.eq("id", d.id)
		.eq("status", d.status)
		.eq("updated_at", d.updated_at)
		.select("updated_at");
	if (error) throw error;
	if (!data?.length) return false;
	Object.assign(d, patch, { updated_at: data[0].updated_at });
	return true;
}

async function onCustomer(ev: BotEvent) {
	const db = serviceClient();
	// A retried delivery has the same mid: the unique index stores it once and we stop there.
	const { data: stored, error } = await db
		.from("bot_messages")
		.upsert({ psid: ev.psid, role: ev.kind, mid: ev.mid, text: ev.text }, { onConflict: "mid", ignoreDuplicates: true })
		.select("id");
	if (error) throw error;
	if (!stored?.length || ev.kind === "human") return;
	const vote = parseFeedback(ev.payload ?? "");
	if (vote) return onFeedback(db, ev.psid, vote); // works even when Pillow is switched off

	// Pillow only greets now (Damian, 2026-12-24): no chat ordering, no silence for an admin who is chatting.
	const { data: s } = await db.from("app_settings").select("value").eq("key", "pillow").maybeSingle();
	const pillow = s?.value ?? {};
	const reopen = await rpc<string | null>(db, "shop_reopens", { p_day: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10) });
	const plan = customerPlan({ enabled: pillow.enabled !== false, closed: !!reopen, open: isAnswering(new Date(), hoursOf(pillow)), thai: language(ev.text ?? "") === "th" });
	if (plan === "silent") return;
	if (plan === "thai") {
		const { data: named } = await db.from("bot_orders").select("messenger_name").eq("psid", ev.psid).not("messenger_name", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
		await notice(`💬 Wrote in Thai · ${who({ messenger_name: named?.messenger_name ?? null })}`);
		return logEvent(db, ev.psid, "handover", { reason: "thai" });
	}
	const { data: open } = await db.from("bot_orders").select("source, status").eq("psid", ev.psid).in("status", OPEN).maybeSingle();
	if (open?.source === "page" && open.status !== "collecting") return; // the page is mid-order: stay quiet
	if (reopen && plan === "closed") return closedMode(db, ev, closedMessage(pillow.closed_text, reopen, pillow.hours));
	return pageMode(db, ev, greetingPicture(pillow), followUps(pillow));
}

// ---- a Telegram button: Approve or ✅ Paid, from the Admins group only. A tap does what the POS button does.
// deno-lint-ignore no-explicit-any
async function onTelegram(update: any) {
	const cq = update.callback_query;
	if (!cq) return;
	await tg("answerCallbackQuery", { callback_query_id: cq.id });
	const tap = parseCallback(String(cq.data ?? ""));
	const msg = cq.message;
	if (!tap || !msg || tapPlan(tap, String(msg.chat?.id), adminChat(), null) === "ignore") return;
	const db = serviceClient();
	const by = String(cq.from?.first_name ?? "Telegram").slice(0, 40);
	const { data } = await db.from("bot_orders").select("*").eq("id", tap.draft).eq("source", "page").maybeSingle();
	const d = data ? (asDraft(data as Row) as PageRow) : null;
	const plan = tapPlan(tap, String(msg.chat.id), adminChat(), d?.status ?? null);
	let done = false;
	let short: Short | null = null;
	if (d && plan === "approve") {
		const r = await approveDraft(db, d, by);
		done = r === true;
		short = Array.isArray(r) ? r : null;
	}
	if (d && plan === "paid") done = !!(await placeDraft(db, d as Row, by));
	const mark = short ? `${short.some((s) => s.off) ? `Switched off: ${short.map((s) => s.name).join(", ")}` : "Not enough left"}. The customer is choosing again` : !done ? (d && matchOpen(d) ? "Decide the match in the POS" : "Already handled") : tap.kind === "approve" ? `👍 Approved by ${by}` : `✅ Paid by ${by}`;
	const photo = !!msg.photo;
	const text = `${(photo ? msg.caption : msg.text) ?? ""}\n${mark}`.slice(0, photo ? 1024 : 4096);
	await tg(photo ? "editMessageCaption" : "editMessageText", { chat_id: msg.chat.id, message_id: msg.message_id, [photo ? "caption" : "text"]: text, reply_markup: { inline_keyboard: [] } });
}

// ---- the database says an order was delivered
async function onEvent(ev: { kind: string; order_id: string; draft_id?: string; names?: string[] }) {
	// Safe to sell first: that many are sold (stock_tick).
	if (ev.kind === "stock_safe") return notice(`🔢 Stock count needed · ${(ev.names ?? []).join(", ")}`, "stock");
	if (ev.kind === "request_clock") return requestClock(serviceClient());
	if (!["delivered", "status", "proof"].includes(ev.kind)) return;
	const db = serviceClient();
	const { data: d } = await db.from("bot_orders").select("*").eq("order_id", ev.order_id).maybeSingle();
	const { data: o } = await db.from("orders").select("order_number, proof_path, order_type, pos_order_status, ride_link, created_at, customer_id, customers(messenger_psid)").eq("id", ev.order_id).maybeSingle();
	if (!o) return;
	// deno-lint-ignore no-explicit-any
	const psid: string | null = d?.psid ?? (o as any).customers?.messenger_psid ?? null;
	if (!psid) return;
	// Status lines and the proof photo go even when Pillow is switched off (Damian, 2026-12-24).
	if (ev.kind === "status") {
		for (const line of statusPlan({ order_type: o.order_type, status: o.pos_order_status, ride_link: o.ride_link })) await say(db, psid, line);
		return;
	}
	if (ev.kind === "proof") {
		const { data: photo } = o.proof_path ? await db.storage.from("order-proofs").download(o.proof_path) : { data: null };
		if (photo) await sendImage(psid, photo);
		return;
	}
	// Only after an order Pillow handled with no person: here Pillow introduces itself (Damian, 2026-12-24).
	const { data: placedEv } = d ? await db.from("bot_events").select("hands_free").eq("draft_id", d.id).eq("kind", "placed").limit(1).maybeSingle() : { data: null };
	// Their first order ever? POS orders of a linked customer count, cancelled ones don't. Not sure (no customer, or the
	// count failed): not asked.
	const { count: earlier } = d && o.customer_id
		? await db.from("orders").select("id", { count: "exact", head: true }).eq("customer_id", o.customer_id).lt("created_at", o.created_at).neq("pos_order_status", "cancelled")
		: { count: null };
	const L = SAY.my;
	// Sent even when Pillow is switched off; Meta refuses outside 24 h of the customer's last message, and that is only logged.
	for (const step of deliveredPlan(o, d ? { hands_free: !!placedEv?.hands_free, feedback: d.feedback ?? null, first: earlier === 0 } : null)) {
		if (step === "delivered") await say(db, psid, L.delivered);
		if (step === "thanks") await say(db, psid, L.thanks);
		if (step === "feedback") {
			const mid = await sendQuickReplies(psid, L.feedbackAsk, [{ title: L.feedbackUp, payload: `fb:${d.id}:up` }, { title: L.feedbackDown, payload: `fb:${d.id}:down` }]);
			if (mid) await db.from("bot_messages").insert({ psid, role: "bot", mid, text: L.feedbackAsk });
		}
	}
	if (d) await db.from("bot_orders").update({ status: "delivered", updated_at: new Date().toISOString() }).eq("id", d.id);
}

// ---- a feedback button was tapped
async function onFeedback(db: Db, psid: string, vote: { draft: string; vote: "up" | "down" }) {
	// Saved once: a second tap (or a retried delivery) changes nothing.
	const { data: rows } = await db.from("bot_orders").update({ feedback: vote.vote }).eq("id", vote.draft).eq("psid", psid).is("feedback", null).select("*");
	const d = rows?.[0] as (Row & { order_id: string | null }) | undefined;
	if (!d) return;
	await logEvent(db, psid, "feedback", { draft_id: d.id, reason: vote.vote });
	// 👎 gets no Telegram note: admins read the suggestion in Messenger (Damian, 2026-12-24).
	return say(db, psid, vote.vote === "up" ? T(d).feedbackThanks : T(d).feedbackDownReply);
}

// ---- the order page (docs/overhaul/2026-12-21-order-page-design.md)
// The page reads and acts through /messenger/page/<route> with its link token. Every route answers with the fresh state.
type PageRow = Row & {
	source: string;
	stock_done: boolean | null;
	fee_done: boolean | null;
	discount?: number;
	wait_started_at: string | null;
	notes: string | null;
	sold_out: number[];
	phone: string | null;
	coupon: boolean;
	asks: StoredAsk[];
	updated_at: string;
	stage_at: string | null;
	reminded_at: string | null;
	count_at: string | null;
	sounded: number;
	nudged_at: string | null;
	ask_cancel: boolean;
	extended: boolean;
	matches: string[];
	match_done: boolean;
	given_coupon: string | null;
};
class Http extends Error {
	constructor(public status: number, public body: Record<string, unknown>) {
		super(String(body.code));
	}
}
const PAGE_ROUTES = ["state", "cart", "place", "coupon", "slip", "notes", "kpay", "remind", "cancel", "extend"];
const rpc = async <T,>(db: Db, fn: string, args: Record<string, unknown>) => {
	const { data, error } = await db.rpc(fn, args);
	if (error) throw error;
	return data as T;
};
// Order App limits per customer: [tries, seconds]. Each request pings Telegram and each slip stores a photo.
const LIMITS: Record<string, [number, number]> = { place: [10, 3600], slip: [10, 3600] };
const ANY_ACTION: [number, number] = [40, 60];
const lineIds = (items: PageItem[]) => [...new Set(items.flatMap((i) => [i.menu_item_id, ...(i.extras ?? []).map((e) => e.menu_item_id), ...(i.choices ?? []).map((c) => c.menu_item_id)]))];
// Before the customer picked pickup or delivery there is nothing to wait for but stock.
const statusOf = (d: Pick<PageRow, "fulfilment" | "stock_done" | "fee_done">) =>
	d.stock_done !== true ? "stock_wait" : d.fulfilment ? pageStatus(d) : "collecting";

async function onPage(req: Request, route: string) {
	const db = serviceClient();
	// A slip is at most 8 MB, everything else is small; a bigger body is refused and never kept in memory.
	const input = await capped(req, route === "slip" ? 9 * 1024 * 1024 : 100_000).catch(() => null); // null too when the phone drops off
	if (!input) return json({ code: "file" }, 413);
	let body: Record<string, unknown> = {};
	let file: File | null = null;
	if (route === "slip") {
		const form = await input.formData().catch(() => null);
		body = { token: form?.get("token"), pay: form?.get("pay") };
		const f = form?.get("file");
		file = f instanceof File ? f : null;
	} else body = await input.json().catch(() => ({}));
	const token = typeof body.token === "string" ? body.token : "";
	const psid = token ? await rpc<string | null>(db, "order_page_psid", { p_token: token }) : null;
	if (!psid) return json({ code: "link" }, 401);
	if (route !== "state") {
		const own = LIMITS[route];
		if (!(await rateOk(db, `page:${psid}`, ...ANY_ACTION)) || (own && !(await rateOk(db, `${route}:${psid}`, ...own)))) return json({ code: "slow" }, 429);
	}
	try {
		if (route === "cart") await pageCart(db, token, psid, body.lines as PageLine[]);
		if (route === "place") await pagePlace(db, psid, body);
		if (route === "coupon") await pageCoupon(db, psid, body.on === true, typeof body.given === "string" ? body.given : null);
		if (route === "slip") await pageSlip(db, token, psid, file, String(body.pay ?? ""));
		if (route === "notes") await pageNotes(db, psid, body);
		if (route === "kpay") await pageKpay(db, psid);
		if (route === "remind") await pageRemind(db, psid);
		if (route === "cancel") await pageCancel(db, psid);
		if (route === "extend") await pageExtend(db, psid);
		return json(await pageState(db, token));
	} catch (e) {
		if (e instanceof Http) return json(e.body, e.status);
		if (e instanceof PageError) return json({ code: e.code, index: e.index }, 422);
		console.error("messenger page", route, String((e as Error)?.message ?? e));
		return json({ code: "server" }, 500);
	}
}

// Links to the private QR pictures: good for 2 hours, handed out for 1, so each has at least an hour left.
const qrLink = keptLinks(3600_000);
// The state, plus the ways to pay.
async function pageState(db: Db, token: string) {
	const state = await rpc<Record<string, unknown>>(db, "order_page_state", { p_token: token });
	const ways = await Promise.all(
		(await payWays(db))
			.filter((w) => (w as PayWay & { enabled?: boolean }).enabled !== false)
			.map(async ({ image_path, ...w }: PayWay & { image_path?: string | null }) => ({
				...w,
				qr_url: image_path ? await qrLink(image_path, async () => (await db.storage.from("pillow").createSignedUrl(image_path, 7200)).data?.signedUrl ?? null) : null,
			})),
	);
	const psid = await rpc<string | null>(db, "order_page_psid", { p_token: token });
	const block = psid && !editingOrder(await openDraft(db, psid)) ? await pageBlock(db, psid) : null;
	const draft = state?.draft as { id: string; status: string } | null;
	if (draft?.status === "cancelled") {
		const { data: c } = await db.from("bot_orders").select("cancel_reason").eq("id", draft.id).maybeSingle();
		state.draft = { ...draft, cancelled: true, cancel_reason: c?.cancel_reason ?? null };
	}
	return { ...state, block, ways };
}

async function openDraft(db: Db, psid: string) {
	const { data } = await db.from("bot_orders").select("*").eq("psid", psid).in("status", OPEN).order("created_at", { ascending: false }).limit(1).maybeSingle();
	return data ? (asDraft(data as Row) as PageRow) : null;
}
async function pageDraft(db: Db, psid: string, steps: string[]) {
	const d = await openDraft(db, psid);
	if (!d || d.source !== "page") throw new Http(409, { code: "no_draft" });
	if (!steps.includes(d.status)) throw new Http(409, { code: "step", status: d.status });
	return d;
}

// Continue on the cart: save the lines, cap them to what is left, and ask the kitchen about counts nobody knows.
// This customer's page orders for the 2-order cap (cartBlock in page.ts).
async function pageBlock(db: Db, psid: string) {
	// bot_orders links to orders twice (order_id, addon_to): name the link, or the select fails.
	const { data, error } = await db
		.from("bot_orders")
		.select("status, orders!bot_orders_order_id_fkey(pos_order_status, delivered_at)")
		.eq("psid", psid)
		.eq("source", "page")
		.in("status", ["approval_wait", "pay_wait", "slip_wait", "placed"]);
	if (error) throw error;
	// deno-lint-ignore no-explicit-any
	return cartBlock(((data ?? []) as any[]).map((r) => ({ status: r.status, order_status: r.orders?.pos_order_status ?? null, delivered_at: r.orders?.delivered_at ?? null })));
}

async function pageCart(db: Db, token: string, psid: string, lines: PageLine[]) {
	const menu = await rpc<{ items: (MenuItem & { requires_stock_check: boolean })[]; pillow_on?: boolean; hours?: unknown; pause?: { until?: string | null } | null }>(db, "order_page_menu", { p_token: token });
	const items = toItems(lines, menu.items);
	const d = await openDraft(db, psid);
	// An order already started is finished after hours (as in the chat); a new one is not started.
	if (!(d?.source === "page") && !takingOrders(menu)) throw new Http(409, { code: pausedNow(menu) ? "paused" : "closed" });
	if (d && d.source !== "page" && d.status !== "collecting") throw new Http(409, { code: "in_chat" });
	// A new page order (not the cart being built) meets the 2-order cap.
	if (!editingOrder(d)) {
		const block = await pageBlock(db, psid);
		if (block) throw new Http(409, { code: block });
	}
	const sources = await rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(items) });
	const over = overCount(items, sources, await rpc<StockRow[]>(db, "stock_left", { p_draft: d?.id ?? null }));
	if (over.length) throw new Http(422, { code: "over", over });
	// The cart only: nothing goes to the shop until Request order.
	// A changed cart is a new request: an admin's earlier discount does not carry over.
	const patch = { source: "page", items, sold_out: [], stock_done: null, asks: [], discount: 0 };
	if (d) return save(db, d, patch as Partial<Row>);
	const { data: known } = await db.from("customers").select("messenger_name, name").eq("messenger_psid", psid).maybeSingle();
	const name = known?.messenger_name ?? (await profileName(psid));
	const { error } = await db.from("bot_orders").insert({ psid, messenger_name: name, ...patch, status: "collecting" });
	if (error) throw error;
}

// ---- order requests (docs/overhaul/2026-12-22-order-requests-design.md): one request, decided in the POS.
const BEFORE_PAID = ["approval_wait", "pay_wait", "slip_wait"];
const who = (d: { messenger_name: string | null }) => d.messenger_name || "A Messenger customer";
// Telegram only tells people to look: no buttons, no replies (stock notices go to Staff once Pillow is there).
const notice = (text: string, kind: "handover" | "stock" = "handover") => tg("sendMessage", { chat_id: chatFor(kind, groups()), text });
const live = (d: PageRow) => d.items.filter((_, i) => !(d.sold_out ?? []).includes(i)) as PageItem[];
const totalOf = async (db: Db, d: PageRow) => (await rpc<{ total?: number } | null>(db, "draft_quote", { p_draft: d.id }))?.total ?? null;
// The loser of two taps at once gets "no longer" and sends nothing (Review Focus 1, 3).
async function guarded(db: Db, d: PageRow, patch: Partial<PageRow>) {
	if (!(await saveIfUnchanged(db, d as Row, patch as Partial<Row>))) throw new Http(409, { code: "no_longer" });
}
const sourcesOf = (db: Db, items: PageItem[]) => rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(items) });
// Lines wanting more than is left now, seen from this request (its own kept food counts as free).
const overOf = async (db: Db, d: { id: string }, items: PageItem[]) => overCount(items, await sourcesOf(db, items), await rpc<StockRow[]>(db, "stock_left", { p_draft: d.id }));
const backPatch = (over: { index: number; max: number }[]) =>
	({ stock_done: false, sold_out: over.filter((o) => o.max === 0).map((o) => o.index), status: "collecting", stage_at: null, count_at: null, discount: 0 }) as Partial<PageRow>;
// Short on stock, or dishes switched off (off: their lines): back to the cart, where the page shows what is gone and the
// most each line can have.
async function backToCart(db: Db, d: PageRow, off: number[] = []) {
	const over = (await overOf(db, d, d.items as PageItem[])).filter((o) => !off.includes(o.index));
	if (!(await saveIfUnchanged(db, d as Row, backPatch([...over, ...off.map((index) => ({ index, max: 0 }))]) as Partial<Row>))) return false;
	await rpc(db, "release_holds", { p_draft: d.id });
	return true;
}

// Request order: pickup or delivery, then one request. Counted items nobody has counted yet
// go to the shop; an address that isn't a nearby place needs a fee from an admin. With neither, Approve is on at once.
async function pagePlace(db: Db, psid: string, body: Record<string, unknown>) {
	const d = await pageDraft(db, psid, ["collecting"]);
	// Paused app orders: a cart not yet sent waits; requests already sent carry on.
	const { data: op } = await db.from("app_settings").select("value").eq("key", "order_page").maybeSingle();
	if (pausedNow({ pause: op?.value?.pause })) throw new Http(409, { code: "paused" });
	if (!d.items?.length) throw new Http(409, { code: "no_draft" });
	const fulfilment = body.fulfilment === "pickup" ? "pickup" : body.fulfilment === "delivery" ? "delivery" : null;
	if (!fulfilment) throw new Http(422, { code: "fulfilment" });
	const phone = String(body.phone ?? "").trim().slice(0, 20) || null;
	// A page opened before the name field keeps the name we already have.
	const name = sentName(d) ?? customerName(body.name) ?? d.messenger_name;
	if (!name) throw new Http(422, { code: "name" });
	const { data: s } = await db.from("app_settings").select("value").eq("key", "order_page").maybeSingle();
	const places = (s?.value?.places ?? []) as Place[];
	const picked = fulfilment === "delivery" && body.nearby != null ? nearbyAddress(places, body.nearby, body.building) : null;
	// A nearby place sent without one of its buildings is refused, not taken as a typed address.
	if (body.nearby != null && fulfilment === "delivery" && !picked) throw new Http(422, { code: "building" });
	const near = picked?.place;
	const address = fulfilment === "pickup" ? null : picked ? picked.address : String(body.address ?? "").trim().slice(0, 300);
	if (fulfilment === "delivery" && !address) throw new Http(422, { code: "address" });
	const again = samePlace(d as PageRow, fulfilment, address);
	// Phone is needed for anywhere but our own nearby places (Damian, 2026-12-21).
	if (fulfilment === "delivery" && !near && !again && !(phone && /^[+\d][\d\s-]{7,18}$/.test(phone))) throw new Http(422, { code: "phone" });
	const fee = fulfilment === "pickup" ? 0 : near ? Number(near.fee) : again ? d.fee : null;
	const fee_done = fulfilment === "pickup" || !!near || again ? true : null;
	const items = d.items as PageItem[];
	const sources = await sourcesOf(db, items);
	const left = await rpc<StockRow[]>(db, "stock_left", { p_draft: d.id });
	const over = overCount(items, sources, left);
	if (over.length) throw new Http(422, { code: "over", over });
	const list: StoredAsk[] = asks(items, sources, left, await rpc<SafeRow[]>(db, "stock_safe", {})).map((a) => ({ ...a, message_id: null, answer: null }));
	const now = new Date().toISOString();
	const counting = list.length > 0;
	// A chat with no customer yet: old customers it may be, for an admin to settle before Approve (2026-12-24).
	const pd = d as PageRow;
	const { data: known } = await db.from("customers").select("id").eq("messenger_psid", psid).maybeSingle();
	const keep = keepsMatches(pd, address);
	const matches = keep ? pd.matches : known ? [] : ((await rpc<string[]>(db, "customer_matches", { p_name: name, p_address: near?.place ?? address ?? "", p_phone: phone ?? "" })) ?? []);
	const match_done = keep ? pd.match_done : matches.length === 0;
	const first = !match_done && matches.length ? (await db.from("customers").select("name, delivery_address").eq("id", matches[0]).maybeSingle()).data : null;
	// A given coupon is checked again when the request is sent: one past its end date (or used) comes off here,
	// since after this the end date no longer counts (the customer sees the discounted total).
	let given_coupon = pd.given_coupon ?? null;
	if (given_coupon) {
		const free = known ? ((await rpc<{ id: string }[]>(db, "coupons_free", { p_customer: known.id })) ?? []) : [];
		if (!free.some((c) => c.id === given_coupon)) given_coupon = null;
	}
	await guarded(db, d, {
		matches, match_done, given_coupon,
		messenger_name: name, fulfilment, address, phone, fee, fee_done, asks: list, stock_done: counting ? null : true,
		status: "approval_wait", stage_at: now, count_at: counting ? now : null,
		sounded: counting ? 1 : 0, nudged_at: null, ask_cancel: false, extended: false, reminded_at: null, cancel_reason: null, cancelled_by: null,
	} as Partial<PageRow>);
	if (counting) await rpc(db, "shop_sound", { p_sound: "stock_check", p_title: "Stock check" });
	// Admins get the details and Approve only when nothing is left to settle (Damian, 2026-12-24).
	const ping = requestPing(
		{ id: d.id, name, items: items.map((i) => ({ name: i.name, quantity: i.quantity })), fulfilment, address: near?.place ?? address, fee, total: (await totalOf(db, d)) ?? 0 },
		!counting && !!fee_done && match_done,
		first ? `${first.name}${first.delivery_address ? ` (${first.delivery_address})` : ""}` : null,
	);
	await tg("sendMessage", { chat_id: adminChat(), text: ping.text, ...(ping.buttons ? { reply_markup: { inline_keyboard: ping.buttons } } : {}) });
	if (counting) await notice(`🔢 Stock count needed · ${list.map((a) => `${a.name} (${a.need})`).join(", ")} · ${name}`, "stock");
	await logEvent(db, psid, "request", { draft_id: d.id });
}

// The customer's own Cancel, any time before Paid.
async function pageCancel(db: Db, psid: string) {
	const d = await pageDraft(db, psid, BEFORE_PAID);
	if (!(await cancelDraft(db, d, "customer", null, null))) throw new Http(409, { code: "no_longer" });
}

// "Wait 5 more minutes", once, after the 10-minute question.
async function pageExtend(db: Db, psid: string) {
	const d = (await pageDraft(db, psid, ["approval_wait", "slip_wait"])) as PageRow & { ask_cancel: boolean; extended: boolean };
	if (!d.ask_cancel || d.extended) throw new Http(409, { code: "no_longer" });
	await guarded(db, d, { extended: true } as Partial<PageRow>);
}

// Cancel: an admin (with or without a reason), the customer, or the clock. Exactly one cancel or Paid wins.
async function cancelDraft(db: Db, d: PageRow, by: string, reason: string | null, tell: string | null) {
	if (!BEFORE_PAID.includes(d.status)) return false;
	if (!(await saveIfUnchanged(db, d as Row, { status: "cancelled", cancel_reason: reason, cancelled_by: by } as Partial<Row>))) return false;
	await rpc(db, "release_holds", { p_draft: d.id });
	if (tell) await say(db, d.psid, tell);
	await logEvent(db, d.psid, "cancelled", { draft_id: d.id, reason: by === "customer" ? "customer" : reason ? "typed" : "none" });
	return true;
}

// Paid / Confirm payment: the POS order is made (prints), the customer gets the tracking link. The status moves
// first, so a cancel at the same moment loses (Review Focus 1).
async function placeDraft(db: Db, d: Row, by: string) {
	if (!(await saveIfUnchanged(db, d, { status: "placed" } as Partial<Row>))) return null;
	// A draft that followed a paid one becomes its add-on once that one is placed.
	if (d.follows && !d.addon_to) {
		const { data: first } = await db.from("bot_orders").select("order_id").eq("id", d.follows).maybeSingle();
		const { data: o } = first?.order_id ? await db.from("orders").select("pos_order_status, delivered_at, combined_into").eq("id", first.order_id).maybeSingle() : { data: null };
		if (first?.order_id && addonStillOpen(o)) await db.from("bot_orders").update({ addon_to: first.order_id }).eq("id", d.id);
	}
	const { data: res, error } = await db.rpc("bot_place_order", { p_draft: d.id });
	if (error) {
		console.error("messenger place", error.message);
		await db.from("bot_orders").update({ status: "slip_wait", updated_at: new Date().toISOString() }).eq("id", d.id).is("order_id", null);
		await tg("sendMessage", { chat_id: adminChat(), text: `⚠️ Could not create order: ${error.message}` });
		return null;
	}
	const created = (d as Row & { created_at: string }).created_at;
	const { data: humans } = await db.from("bot_messages").select("created_at").eq("psid", d.psid).eq("role", "human").gte("created_at", created);
	await logEvent(db, d.psid, "placed", { draft_id: d.id, hands_free: isHandsFree(created, new Date().toISOString(), (humans ?? []).map((h) => h.created_at)) });
	await say(db, d.psid, placed("my"));
	await say(db, d.psid, `${env("ORDER_PAGE_URL") || "http://localhost:5173"}/track/${res.token}`);
	return res as { order_number: string };
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 999;

// One answer settles the same question in every waiting request: each goes on, or back to the cart when it wants more
// than was counted. "yes": Still plenty.
async function answerAsks(db: Db, kind: string, id: string, n: number | "yes") {
	const { data: rows, error } = await db.from("bot_orders").select("id").eq("source", "page").in("status", ["approval_wait", "stock_wait", "fee_wait"]);
	if (error) throw error;
	for (const { id: draft } of rows ?? []) {
		for (let tries = 0; ; tries++) {
			if (tries === 5) throw new Error(`count answer for draft ${draft} not saved after 5 tries`);
			const { data } = await db.from("bot_orders").select("*").eq("id", draft).maybeSingle();
			const d = data ? (asDraft(data as Row) as PageRow) : null;
			const open = (x: StoredAsk) => x.kind === kind && x.source_id === id && x.answer === null;
			if (!d || !countApplies(d) || !(d.asks ?? []).some(open)) break;
			const list = d.asks.map((x) => (open(x) ? { ...x, answer: n } : x));
			let patch: Partial<PageRow> = { asks: list };
			if (!list.some((x) => x.answer === null)) {
				const over = await overOf(db, d, d.items as PageItem[]);
				patch = over.length ? { ...patch, ...backPatch(over) } : { ...patch, stock_done: true, ...(d.status === "approval_wait" ? {} : { status: statusOf({ ...d, stock_done: true }) }) };
			}
			if (await saveIfUnchanged(db, d as Row, patch as Partial<Row>)) break;
		}
	}
}

// The Stock Check card and Menu management: ran out, cooking, ready, or a new count of a shared item. The first answer wins.
const STOCK_ACTIONS = ["cook", "done", "more", "ready", "count", "set"];
async function stockAnswer(db: Db, body: Record<string, unknown>) {
	const { action, n } = body;
	const item = String(body.item ?? "");
	// At the safe number: a count, or n null for Still plenty.
	if (action === "safe") {
		const kind = body.kind === "dish" ? "dish" : "shared";
		if (!/^[0-9a-f-]{36}$/i.test(item)) throw new Http(422, { code: "action" });
		if (n !== null && !isCount(n)) throw new Http(422, { code: "count" });
		if (!(await rpc<boolean>(db, "stock_safe_answer", { p_kind: kind, p_id: item, p_n: n }))) throw new Http(409, { code: "no_longer" });
		await answerAsks(db, kind, item, n ?? "yes");
		if (kind === "shared") await settleBatch(db, item);
		return;
	}
	if (!STOCK_ACTIONS.includes(String(action)) || !/^[0-9a-f-]{36}$/i.test(item)) throw new Http(422, { code: "action" });
	if (action === "cook" && ![5, 10, 15, 20, 30, 45, 60].includes(n as number)) throw new Http(422, { code: "minutes" });
	if ((action === "count" || action === "set") && !isCount(n) && !(action === "set" && n === null)) throw new Http(422, { code: "count" });
	if (!(await rpc<boolean>(db, "stock_answer", { p_id: item, p_action: action, p_n: n ?? null }))) throw new Http(409, { code: "no_longer" });
	if ((action !== "count" && action !== "set") || !isCount(n)) return;
	await answerAsks(db, "shared", item, n);
	await settleBatch(db, item);
}

// More was ordered or kept than was counted: some approved orders go back to the cart, and Admins hear who.
async function settleBatch(db: Db, item: string) {
	const { data: s } = await db.from("shared_items").select("name_burmese, stock_count, stock_set_at").eq("id", item).maybeSingle();
	if (!s || s.stock_count === null) return;
	const { data: holds, error } = await db.from("stock_holds").select("draft_id, qty").eq("kind", "shared").eq("source_id", item).eq("old_batch", false).gt("until", new Date().toISOString());
	if (error) throw error;
	const sold = await rpc<number>(db, "stock_sold", { p_kind: "shared", p_id: item, p_since: s.stock_set_at });
	const total = sold + (holds ?? []).reduce((t, h) => t + h.qty, 0) - s.stock_count;
	if (total <= 0) return;
	const { data: rows } = await db.from("bot_orders").select("*").in("id", (holds ?? []).map((h) => h.draft_id));
	const drafts = (rows ?? []).map((r) => asDraft(r as Row) as PageRow);
	const need = new Map((holds ?? []).map((h) => [h.draft_id, h.qty]));
	const plan = batchShort(total, drafts.map((d) => ({ id: d.id, status: d.status, stage_at: d.stage_at, need: need.get(d.id) ?? 0 })));
	const back: string[] = [];
	let missing = total;
	for (const id of plan.back) {
		const d = drafts.find((x) => x.id === id)!;
		// A slip or a cancel at the same moment wins: that order is left alone.
		if (!(await backToCart(db, d))) continue;
		back.push(who(d));
		missing -= need.get(id) ?? 0;
	}
	const stay = drafts.filter((d) => d.status === "slip_wait").map(who);
	await notice([
		`⚠️ ${s.name_burmese}: ${total} short`,
		back.length ? `Sent back to choose again: ${back.join(", ")}. Check they have not just paid.` : null,
		missing > 0 ? `Still ${missing} short for orders already taken${stay.length ? ` (slip sent: ${stay.join(", ")})` : ""}.` : null,
	].filter(Boolean).join("\n"));
}

// One coupon, only while the chat has one (bot_place_order checks again when placing).
// A given coupon must be this customer's and still free (bot_place_order checks both again when placing).
async function pageCoupon(db: Db, psid: string, on: boolean, given: string | null) {
	const d = await pageDraft(db, psid, ["collecting"]);
	if (given) {
		const { data: c } = await db.from("customers").select("id").eq("messenger_psid", psid).maybeSingle();
		const free = c ? ((await rpc<{ id: string }[]>(db, "coupons_free", { p_customer: c.id })) ?? []) : [];
		if (!free.some((x) => x.id === given)) throw new Http(422, { code: "no_coupon" });
	} else if (on && (((await rpc<{ coupons: number }>(db, "stamp_status", { p_psid: psid })).coupons ?? 0) < 1)) throw new Http(422, { code: "no_coupon" });
	await db.from("bot_orders").update({ coupon: !given && on, given_coupon: given, updated_at: new Date().toISOString() }).eq("id", d.id);
}

// The slip, uploaded in the page: stored privately; admins confirm it in the POS (Order requests).
async function pageSlip(db: Db, token: string, psid: string, file: File | null, pay: string) {
	const d = await pageDraft(db, psid, ["pay_wait", "slip_wait"]);
	if (!file || file.size > 8 * 1024 * 1024) throw new Http(422, { code: "file" });
	const bytes = new Uint8Array(await file.arrayBuffer());
	const type = slipType(bytes); // from the bytes, never the name or the browser's word
	if (!type) throw new Http(422, { code: "file" });
	const path = `${d.id}/${Date.now()}.${type.split("/")[1]}`;
	const { error } = await db.storage.from("order-slips").upload(path, bytes, { contentType: type });
	if (error) throw error;
	const url = (await db.storage.from("order-slips").createSignedUrl(path, 24 * 3600)).data?.signedUrl ?? null;
	const now = new Date().toISOString();
	// A second slip replaces the first and keeps the shop clock running.
	if (d.status === "pay_wait") {
		await guarded(db, d, { status: "slip_wait", slip_url: url, pay: pay === "truemoney" ? "truemoney" : "promptpay", slip_at: now, stage_at: now, nudged_at: null, ask_cancel: false, extended: false } as Partial<PageRow>);
	} else await guarded(db, d, { slip_url: url, slip_at: now } as Partial<PageRow>);
	// The kept food stays kept while the slip is checked; nothing is checked again after paying.
	await db.from("stock_holds").update({ until: new Date(Date.now() + 20 * 60_000).toISOString() }).eq("draft_id", d.id);
	const q = (await rpc<{ quote: { total: number } | null }>(db, "order_page_state", { p_token: token })).quote;
	// The slip and ✅ Paid in Telegram, no other buttons (Damian, 2026-12-24).
	const caption = `🧾 Slip to check · ${who(d)}${q ? ` · ฿${q.total}` : ""}`;
	const reply_markup = { inline_keyboard: [[{ text: "✅ Paid", callback_data: `p:${d.id}` }]] };
	const sent = url ? await tg("sendPhoto", { chat_id: adminChat(), photo: url, caption, reply_markup }) : null;
	if (!sent) await tg("sendMessage", { chat_id: adminChat(), text: caption, reply_markup });
}

// The special request. After Paid it is added to the POS order's notes, no Telegram (Damian, 2026-12-22).
async function pageNotes(db: Db, psid: string, body: Record<string, unknown>) {
	const { data: s } = await db.from("app_settings").select("value").eq("key", "order_page").maybeSingle();
	const ticks = ((s?.value?.ticks ?? []) as { key: string; my: string }[]).filter((t) => (body.ticks as string[] | undefined)?.includes(t.key)).map((t) => t.my);
	const usual = ((body.usual as string[] | undefined) ?? []).filter((u) => typeof u === "string").map((u) => u.slice(0, 80)).slice(0, 6);
	const notes = notesText(ticks, usual, String(body.text ?? ""));
	const { data } = await db.from("bot_orders").select("*").eq("psid", psid).eq("source", "page").order("created_at", { ascending: false }).limit(1).maybeSingle();
	if (!data) throw new Http(409, { code: "no_draft" });
	const d = data as PageRow;
	const toAdmins = async () => {
		const { data: o } = await db.from("orders").select("id, notes").eq("id", d.order_id ?? "").maybeSingle();
		if (notes && o) await db.from("orders").update({ notes: [o.notes, notes].filter(Boolean).join(" · ") }).eq("id", o.id);
	};
	// After Paid: once only, never after delivery, and claimed on the draft first so a replay can't append again.
	if (d.status === "placed") {
		if (!notes || d.notes) throw new Http(409, { code: "step" });
		const { data: kept } = await db.from("bot_orders").update({ notes }).eq("id", d.id).eq("status", "placed").is("notes", null).select("id");
		if (!kept?.length) throw new Http(409, { code: "step" });
		return toAdmins();
	}
	// A sent order is locked: one special request, before Paid, never rewritten (Damian, 2026-12-22).
	if (!["approval_wait", "pay_wait", "slip_wait"].includes(d.status) || d.notes) throw new Http(409, { code: "step" });
	if (notes) {
		const { data: kept } = await db.from("bot_orders").update({ notes }).eq("id", d.id).in("status", ["approval_wait", "pay_wait", "slip_wait"]).is("notes", null).select("id");
		if (!kept?.length) throw new Http(409, { code: "step" });
	}
	// Paid tapped at the same moment: the order was written without the notes, so Admins get them.
	const { data: after } = await db.from("bot_orders").select("status, order_id").eq("id", d.id).single();
	if (after?.status === "placed") return toAdmins();
}

// KPay needs a person: hand over with the order, and say so in the chat.
async function pageKpay(db: Db, psid: string) {
	const d = await pageDraft(db, psid, ["pay_wait"]);
	await save(db, d, { status: "handover", pay: "kpay" } as Partial<Row>);
	await rpc(db, "release_holds", { p_draft: d.id });
	await notice(`💬 KPay: send the kyat amount in Messenger · ${who(d)}`);
	await say(db, psid, SAY.my.kpayPage);
	await logEvent(db, psid, "handover", { draft_id: d.id, reason: "kpay" });
}

// The customer asks the shop to look, 3 minutes into a shop stage, then once every 3 minutes.
async function pageRemind(db: Db, psid: string) {
	const d = await pageDraft(db, psid, ["approval_wait", "slip_wait"]);
	if (!remindDue(d.stage_at, d.reminded_at)) throw new Http(409, { code: "early" });
	await guarded(db, d, { reminded_at: new Date().toISOString() } as Partial<PageRow>);
	await notice(`⏰ Customer is waiting · ${who(d)}`);
}

// ---- the request clock: once a minute while any request is in a timed stage (order_page_timeouts).
async function requestClock(db: Db) {
	const [{ data: rows }, { data: op }] = await Promise.all([
		db.from("bot_orders").select("*").eq("source", "page").in("status", BEFORE_PAID),
		db.from("app_settings").select("value").eq("key", "order_page").maybeSingle(),
	]);
	const clock = (op?.value?.clock ?? {}) as { nudge?: number; ask?: number };
	const now = new Date();
	for (const row of rows ?? []) {
		const d = asDraft(row as Row) as PageRow;
		const todo = clockActions({ ...d, counting: (d.asks ?? []).some((a) => a.answer === null) }, now, clock);
		try {
			for (const a of todo) await clockStep(db, d, a, now);
		} catch (e) {
			// Someone acted on it this minute: the next minute reads it again.
			if (!(e instanceof Http)) console.error("messenger clock", d.id, String((e as Error)?.message ?? e));
		}
	}
}

async function clockStep(db: Db, d: PageRow, a: string, now: Date) {
	const mins = Math.floor((now.getTime() - Date.parse(d.stage_at!)) / 60_000);
	if (a === "sound") {
		await guarded(db, d, { sounded: d.sounded + 1 } as Partial<PageRow>);
		return rpc(db, "shop_sound", { p_sound: "stock_check", p_title: "Stock check" });
	}
	if (a === "nudge") {
		await guarded(db, d, { nudged_at: now.toISOString() } as Partial<PageRow>);
		return notice(`⏰ Waiting ${mins} min to ${d.status === "slip_wait" ? "check the slip" : "approve"} · ${who(d)}`);
	}
	if (a === "ask_cancel") {
		// The customer is asked on the page; no Telegram for it (Damian, 2026-12-22).
		return guarded(db, d, { ask_cancel: true } as Partial<PageRow>);
	}
	if (a === "timeout") {
		if (await cancelDraft(db, d, "Pillow", "Sorry we are not able to serve now", SAY.my.notServing)) await logEvent(db, d.psid, "timed_out", { draft_id: d.id });
		return;
	}
	if (a === "expire") {
		await guarded(db, d, { status: "expired" } as Partial<PageRow>);
		await rpc(db, "release_holds", { p_draft: d.id });
		await say(db, d.psid, SAY.my.payExpired);
		return logEvent(db, d.psid, "expired", { draft_id: d.id });
	}
}

// ---- the POS (Order requests page, staff Stock Check Request): /messenger/pos/<route> with the user's session.
const POS_ROUTES = ["count", "stock", "fee", "discount", "approve", "revise", "remind", "paid", "cancel", "match"];
async function posUser(req: Request): Promise<{ role: "admin" | "staff"; by: string } | null> {
	const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
	if (!jwt) return null;
	const { data } = await serviceClient().auth.getUser(jwt);
	const meta = data?.user?.app_metadata ?? {};
	// The role comes from app_metadata only (never user_metadata), as jwt_role() reads it.
	if (meta.must_change_pin || (meta.role !== "admin" && meta.role !== "staff")) return null;
	return { role: meta.role, by: String(meta.username ?? data!.user!.email ?? meta.role).split("@")[0] };
}

// The order is back in the cart: Pillow says why, with a button to the app. A message that fails never undoes it.
async function tellBack(db: Db, psid: string, foods: { name: string; left: number }[]) {
	try {
		const text = backLine(foods);
		const mid = await sendButton(psid, text, SAY.my.openApp, await pageUrl(db, psid));
		if (mid) await db.from("bot_messages").insert({ psid, role: "bot", mid, text });
	} catch (e) {
		console.error("messenger back", String((e as Error)?.message ?? e));
	}
}
// Dishes of this order that are off now.
async function offNow(db: Db, d: PageRow) {
	const { data: rows, error } = await db.from("menu_items").select("id, name_burmese, is_active, archived_at, menu_item_shared_items(shared_items(in_stock))").in("id", lineIds(live(d)));
	if (error) throw error;
	return switchedOff(d.items as PageItem[], rows as unknown as DishRow[]);
}
// Revise: the foods an admin says ran out go off everywhere, then the order goes back to the cart (Damian, 2026-12-30).
// Off comes first, so the customer can never send the same food again.
async function reviseDraft(db: Db, d: PageRow, keys: string[]): Promise<boolean> {
	const names = await rpc<string[]>(db, "foods_off", { p_draft: d.id, p_keys: keys });
	if (!names?.length) throw new Http(422, { code: "foods" });
	if (!(await backToCart(db, d, (await offNow(db, d)).lines))) return false;
	await tellBack(db, d.psid, names.map((name) => ({ name, left: 0 })));
	return true;
}

// Approve, from the POS or the Telegram button: false when the request has moved on or isn't ready, or what is short.
// The line between tables and app orders: food is checked and kept here, never before (Damian, 2026-12-25).
type Short = { name: string; need: number; left: number; off?: true }[];
async function approveDraft(db: Db, d: PageRow, by: string): Promise<boolean | Short> {
	if (d.status !== "approval_wait" || !approvable(d)) return false;
	const patch = { status: "pay_wait", stage_at: new Date().toISOString(), approved_by: by, nudged_at: null, ask_cancel: false, extended: false };
	const items = live(d);
	// Switched off while it waited: the customer must not be asked to pay for it (Damian, 2026-12-29).
	const off = await offNow(db, d);
	if (off.lines.length) {
		if (!(await backToCart(db, d, off.lines))) return false;
		await tellBack(db, d.psid, off.dishes);
		return off.dishes;
	}
	// 30 minutes to pay, plus slack.
	const short = await rpc<Short>(db, "hold_stock", { p_draft: d.id, p_needs: sourceNeeds(items, await sourcesOf(db, items)), p_minutes: 35 });
	if (short.length) {
		if (!(await backToCart(db, d))) return false;
		await tellBack(db, d.psid, short);
		return short.map(({ name, need, left }) => ({ name, need, left }));
	}
	if (!(await saveIfUnchanged(db, d as Row, patch as Partial<Row>))) {
		// Someone else was first: approved keeps the food, cancelled gives it back.
		const { data: now } = await db.from("bot_orders").select("status").eq("id", d.id).maybeSingle();
		if (!["pay_wait", "slip_wait", "placed"].includes(now?.status)) await rpc(db, "release_holds", { p_draft: d.id });
		return false;
	}
	await say(db, d.psid, SAY.my.approved);
	await logEvent(db, d.psid, "approved", { draft_id: d.id });
	return true;
}

async function onPos(req: Request, route: string) {
	const user = await posUser(req);
	if (!user) return json({ code: "auth" }, 401);
	if (route !== "count" && route !== "stock" && user.role !== "admin") return json({ code: "admin_only" }, 403);
	const body = await req.json().catch(() => ({}));
	const db = serviceClient();
	try {
		if (route === "stock") {
			await stockAnswer(db, body);
			return json({ ok: true });
		}
		const { data } = await db.from("bot_orders").select("*").eq("id", String(body.draft ?? "")).eq("source", "page").maybeSingle();
		if (!data) throw new Http(404, { code: "no_draft" });
		const d = asDraft(data as Row) as PageRow;
		const need = (...st: string[]) => {
			if (!st.includes(d.status)) throw new Http(409, { code: "no_longer" });
		};
		if (route === "count") {
			need("approval_wait");
			const a = d.asks?.[Number(body.index)];
			if (!isCount(body.n)) throw new Http(422, { code: "count" });
			if (!a || a.answer !== null) throw new Http(409, { code: "no_longer" });
			await rpc(db, "set_stock", { p_kind: a.kind, p_id: a.source_id, p_count: body.n });
			await answerAsks(db, a.kind, a.source_id, body.n);
		}
		if (route === "fee") {
			need("approval_wait");
			const fee = Number(body.fee);
			if (!Number.isInteger(fee) || fee < 0 || fee > 999) throw new Http(422, { code: "fee" });
			await guarded(db, d, { fee, fee_done: true } as Partial<PageRow>);
		}
		// The admin's discount on the request, before approving (Damian, 2026-12-23); capped at the food when placed.
		if (route === "discount") {
			need("approval_wait");
			const amount = Number(body.amount);
			if (!Number.isInteger(amount) || amount < 0 || amount > 9999) throw new Http(422, { code: "discount" });
			await guarded(db, d, { discount: amount } as Partial<PageRow>);
		}
		// Merge with an old customer (keep_old: their saved name stays) or New customer; then the Approve ping, if nothing else is open.
		if (route === "match") {
			need("approval_wait");
			if (!matchOpen(d)) throw new Http(409, { code: "no_longer" });
			const customer = typeof body.customer === "string" ? body.customer : null;
			if (customer && !d.matches.includes(customer)) throw new Http(422, { code: "match" });
			const { error } = await db.rpc("match_decide", { p_draft: d.id, p_customer: customer, p_keep_old: body.keep_old === true });
			if (error) throw /name_taken/.test(error.message) ? new Http(409, { code: "name_taken" }) : /taken/.test(error.message) ? new Http(409, { code: "taken" }) : error;
			const { data: fresh } = await db.from("bot_orders").select("*").eq("id", d.id).maybeSingle();
			const f = fresh ? (asDraft(fresh as Row) as PageRow) : null;
			if (f && f.status === "approval_wait" && approvable(f)) {
				const ping = requestPing(
					{ id: f.id, name: f.messenger_name ?? "Customer", items: live(f).map((i) => ({ name: i.name, quantity: i.quantity })), fulfilment: f.fulfilment as "delivery" | "pickup", address: f.address, fee: f.fee, total: (await totalOf(db, f)) ?? 0 },
					true,
				);
				await tg("sendMessage", { chat_id: adminChat(), text: ping.text, ...(ping.buttons ? { reply_markup: { inline_keyboard: ping.buttons } } : {}) });
			}
		}
		if (route === "approve") {
			need("approval_wait");
			if (matchOpen(d)) throw new Http(409, { code: "match_open" });
			if (!approvable(d)) throw new Http(409, { code: "not_ready" });
			const done = await approveDraft(db, d, user.by);
			if (Array.isArray(done)) throw new Http(409, { code: "short", short: done });
			if (!done) throw new Http(409, { code: "no_longer" });
		}
		if (route === "revise") {
			need("approval_wait");
			const foods = Array.isArray(body.foods) ? body.foods.filter((f: unknown): f is string => typeof f === "string").slice(0, 100) : [];
			if (!(await reviseDraft(db, d, foods))) throw new Http(409, { code: "no_longer" });
		}
		// Remind on a paying order's card: one message per approval (pay_wait's clock never reads nudged_at).
		if (route === "remind") {
			need("pay_wait");
			if (d.nudged_at) throw new Http(409, { code: "reminded" });
			await guarded(db, d, { nudged_at: new Date().toISOString() } as Partial<PageRow>);
			await say(db, d.psid, SAY.my.payRemind);
		}
		if (route === "paid") {
			need("slip_wait");
			if (!(await placeDraft(db, d as Row, user.by))) throw new Http(409, { code: "no_longer" });
		}
		if (route === "cancel") {
			need(...BEFORE_PAID);
			const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : null;
			if (!(await cancelDraft(db, d, user.by, reason, reason ? `${SAY.my.cancelledByShop}\n${reason}` : SAY.my.cancelNoReason))) throw new Http(409, { code: "no_longer" });
		}
		return json({ ok: true });
	} catch (e) {
		if (e instanceof Http) return json(e.body, e.status);
		console.error("messenger pos", route, String((e as Error)?.message ?? e));
		return json({ code: "server" }, 500);
	}
}

// A new Order App link for this chat, good for 12 hours.
async function pageUrl(db: Db, psid: string) {
	const token = newToken();
	const { error } = await db.from("order_page_links").insert({ token, psid, expires_at: new Date(Date.now() + 12 * 3600_000).toISOString() });
	if (error) throw error;
	return `${env("ORDER_PAGE_URL") || "http://localhost:5173"}/o/${token}`;
}

// A closed day: no link, picture or follow-ups, once in 12 hours for each customer.
async function closedMode(db: Db, ev: BotEvent, text: string) {
	const { count } = await db.from("bot_events").select("id", { count: "exact", head: true }).eq("psid", ev.psid).eq("kind", "page_closed").gte("created_at", new Date(Date.now() - 12 * 3600_000).toISOString());
	if (count) return;
	await logEvent(db, ev.psid, "page_closed"); // first: a second message meanwhile must not get it again
	await say(db, ev.psid, text);
}

async function pageMode(db: Db, ev: BotEvent, picture: string | null, more: string[]) {
	const { data: sent } = await db.from("bot_events").select("created_at").eq("psid", ev.psid).eq("kind", "page_button").gte("created_at", new Date(Date.now() - 12 * 3600_000).toISOString());
	const plan = buttonPlan((sent ?? []).map((s) => ({ at: s.created_at })), new Date());
	if (plan === "quiet") return;
	const url = await pageUrl(db, ev.psid);
	const text = plan === "first" ? SAY.my.pageFirst : SAY.my.pageSecond;
	// The first greeting carries the promo picture when one is on; if the card fails, the plain greeting still goes.
	const card = plan === "first" && picture ? await sendCard(ev.psid, `${env("SUPABASE_URL")}/storage/v1/object/public/order-page/${picture}`, text, SAY.my.pageButton, url) : null;
	const mid = card ?? (await sendButton(ev.psid, text, SAY.my.pageButton, url));
	if (mid) await db.from("bot_messages").insert({ psid: ev.psid, role: "bot", mid, text });
	await logEvent(db, ev.psid, "page_button"); // before the follow-ups: a second message meanwhile must not greet again
	if (plan === "first" && mid) for (const line of more) await say(db, ev.psid, line);
}
