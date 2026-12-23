// Meta's Messenger webhook for the Shal Phyoke Page, plus the flow test's two internal routes:
//   /messenger           GET: Meta checks the address. POST: messages, signed with the app secret.
//   /messenger/telegram  The Pillow Telegram bot's webhook: button taps and replies in the Admins group (Telegram secret-token header).
//   /messenger/event     From the database (pg_net): an order was delivered (x-telegram-secret).
// The code drives the steps (flow.ts); Gemini only reads the customer and phrases replies (services.ts).
import { cors, json, serviceClient } from "../_shared/pin.ts";
import { feeFor, menuPart } from "./shop.ts";
import { hoursOf, isAnswering } from "../../../src/utils/pillowHours.js";
import { humanIsHere, menuText, parseEvents, sameSecret, verifySignature, type BotEvent } from "./bot.ts";
import { greetingPicture, slipButtons, addonStillOpen, addonTarget, isHandsFree, placePatch, parseFeedback, buttonChat, chatFor, decide, summaryPlan, pickWay, langOf, waitOnce, adminNote, orderActive, quietFor, followPatch, newItemsOnly, deliveredPlan, isStale, needsAddressAsk, parseAddressAnswer, paidSince, handover, matchItems, nextStep, parseCallback, preRead, feeQuestion, slipCaption, stockQuestion, summaryText, unavailableText, goneText, keepMarks, needsAddonQuestion, sameItems, foldAddons, countApplies, countQuestion, parseCount, type Action, type Ctx, type Draft, type Item, type LastOrder, type PayWay } from "./flow.ts";
import { SAY, addonNote, feedbackDownNote, notNowText, placed, type Lang, wayText, kpayNote, addonText } from "./lines.ts";
import { adminChat, staffChat, tg, profileName, readMessage, sendButton, sendCard, sendImage, sendQuickReplies, sendText } from "./services.ts";
import { customerName, nearbyAddress, pausedNow, type Place, approvable, asks, buttonPlan, cartBlock, clockActions, editingOrder, remindDue, sourceNeeds, takingOrders, slipType, newToken, notesText, overCount, overStockLine, pageStatus, PageError, toItems, type Ask, type MenuItem, type StoredAsk, type PageItem, type PageLine, type Source, type StockRow } from "./page.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const groups = () => ({ admins: adminChat(), staff: staffChat() });
const OPEN = ["collecting", "approval_wait", "stock_wait", "fee_wait", "pay_wait", "slip_wait"];
type Db = ReturnType<typeof serviceClient>;
type Row = Draft & { psid: string; fee_message_id: number | null; order_id: string | null; lang: Lang; pay: string; pay_way: string | null; addon_to: string | null };

// Every customer line lives in lines.ts, in the language the draft was started in.
const T = (_d?: unknown) => SAY.my; // Burmese only (Damian, 2026-12-21)
const ASK = (d: Row, step: string) => ({ need_items: T(d).needItems, need_fulfilment: T(d).needFulfilment, need_address: T(d).needAddress })[step] ?? T(d).waiting;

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
async function sendQr(db: Db, psid: string, path: string) {
	if (qrIds[path]) return void (await sendImage(psid, qrIds[path]!));
	const { data: file } = await db.storage.from("pillow").download(path);
	if (file) return void (qrIds[path] = await sendImage(psid, file));
	await tg("sendMessage", { chat_id: chatFor("handover", groups()), text: `Pillow has no QR picture (${path}) to send. Please send this customer a way to pay by hand.\nChat: ${psid}` });
}

// Settings › Pillow › Payment methods. Read on each message, so an admin's change reaches the next one.
const payWays = async (db: Db): Promise<PayWay[]> => ((await db.from("payment_ways").select("*")).data ?? []) as PayWay[];

// The Gemini key admins set from the panel (Vault), else the env key. Kept a minute per server.
let keyCache: { key: string | null; at: number } = { key: null, at: 0 };
async function geminiKey(db: Db) {
	if (Date.now() - keyCache.at > 60_000) keyCache = { key: ((await db.rpc("pillow_gemini_key")).data as string | null) ?? null, at: Date.now() };
	return keyCache.key;
}

// Send one way to pay: a QR image or the typed details. Before any way is set up, the old QR files stand in.
// A replaced QR gets a new path, so the Messenger upload cache never sends the old picture.
async function sendWay(db: Db, d: Row, method: string, kind: string, ways?: PayWay[]) {
	const list = ways ?? (await payWays(db));
	const w = pickWay(list, method, kind || undefined) ?? pickWay(list, "promptpay", "qr");
	if (!w) return sendQr(db, d.psid, `${method === "truemoney" ? "truemoney" : "promptpay"}.jpg`);
	if (w.kind === "qr" && w.image_path) return sendQr(db, d.psid, w.image_path);
	return say(db, d.psid, wayText("my", w));
}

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

// The menu with what Gemini needs to match it: tags (day/night), add-ons and set contents, as names.
const dishes = async (db: Db) => {
	const [items, extras, steps, uses] = await Promise.all([
		db.from("menu_items").select("id, name_burmese, name_english, price, category, aliases, is_active, requires_stock_check, requires_addon, tags, suggest_id").is("archived_at", null).order("category"),
		db.from("menu_item_extras").select("menu_item_id, additional_price, extra:extra_item_id(id, name_burmese, is_active, archived_at)").eq("is_active", true).order("sort_order"),
		db.from("combo_steps").select("combo_id, position, combo_step_options(position, item:menu_item_id(name_burmese))").order("position"),
		db.from("menu_item_shared_items").select("menu_item_id, shared:shared_item_id(name_burmese, in_stock)"),
	]);
	for (const r of [items, extras, steps, uses]) if (r.error) throw r.error;

	const outBy: Record<string, string[]> = {};
	// deno-lint-ignore no-explicit-any
	for (const u of (uses.data ?? []) as any[]) if (u.shared && !u.shared.in_stock) (outBy[u.menu_item_id] ||= []).push(u.shared.name_burmese.trim());
	// The add-ons POS would offer: active, not archived, not held out by a shared item; the link's price.
	const extrasOf: Record<string, { id: string; name: string; price: number }[]> = {};
	// deno-lint-ignore no-explicit-any
	for (const l of (extras.data ?? []) as any[])
		if (l.extra?.is_active && !l.extra.archived_at && !outBy[l.extra.id]) (extrasOf[l.menu_item_id] ||= []).push({ id: l.extra.id, name: l.extra.name_burmese.trim(), price: Number(l.additional_price ?? 0) });
	const setOf: Record<string, string[]> = {};
	// deno-lint-ignore no-explicit-any
	for (const st of (steps.data ?? []) as any[]) for (const o of st.combo_step_options ?? []) if (o.item) (setOf[st.combo_id] ||= []).push(o.item.name_burmese.trim());
	return (items.data ?? []).map((d) => ({ ...d, extras: extrasOf[d.id], set: setOf[d.id], out_by: outBy[d.id] }));
};

// ---- the customer wrote
const WAIT_MS = 4000;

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

	// Customers often send one order as several lines ("ဖက်တီး", then "ကြက် ၁ ဝက် ၁"). Wait a moment;
	// if another line came in, its own run answers them all (Gemini reads the recent messages) (Damian, 2026-12-20).
	await new Promise((r) => setTimeout(r, WAIT_MS));
	// Only a newer typed line takes over: a sticker, voice note or photo ("[image]" etc.) can't carry the order on.
	const { data: newer, error: e2 } = await db.from("bot_messages").select("id").eq("psid", ev.psid).eq("role", "customer").gt("id", stored[0].id).not("text", "like", "[%").limit(1);
	if (e2) throw e2;
	if (newer?.length) return;

	const [{ data: lastHuman }, { data: open }, { data: settings }, lastOrder, { data: taken }, { data: paidRow }, { data: before }] = await Promise.all([
		db.from("bot_messages").select("created_at").eq("psid", ev.psid).eq("role", "human").order("created_at", { ascending: false }).limit(1).maybeSingle(),
		// The draft being built; a paid one waiting for Paid is loaded apart (a new draft can follow it).
		db.from("bot_orders").select("*").eq("psid", ev.psid).in("status", OPEN.filter((s) => s !== "slip_wait")).maybeSingle(),
		db.from("app_settings").select("key, value").in("key", ["pillow"]),
		latestOrder(db, ev.psid),
		db.from("bot_orders").select("status, orders(pos_order_status, delivered_at)").eq("psid", ev.psid).not("taken_by", "is", null).gte("updated_at", paidSince()).order("created_at", { ascending: false }).limit(5),
		db.from("bot_orders").select("*").eq("psid", ev.psid).eq("status", "slip_wait").gte("updated_at", paidSince()).order("created_at", { ascending: false }).limit(1).maybeSingle(),
		db.from("bot_messages").select("created_at").eq("psid", ev.psid).eq("role", "customer").lt("id", stored[0].id).order("id", { ascending: false }).limit(1).maybeSingle(),
	]);
	const setting = (k: string) => (settings ?? []).find((r) => r.key === k)?.value ?? {};
	const pillow = setting("pillow");
	const now = new Date();
	let d = open ? asDraft(open as Row) : null;
	if (d && isStale(d, before?.created_at ?? null, now, ev.kinds ?? [])) {
		await save(db, d as Row, { status: "expired" });
		d = null;
	}
	const ctx: Ctx = {
		enabled: pillow.enabled !== false,
		humanHere: humanIsHere(lastHuman?.created_at ?? null),
		// deno-lint-ignore no-explicit-any
		takenOver: quietFor((taken ?? []).map((t: any) => ({ status: t.status, order_status: t.orders?.pos_order_status ?? null, delivered_at: t.orders?.delivered_at ?? null }))),
		text: ev.text,
		kinds: ev.kinds ?? ["text"],
		state: isAnswering(now, hoursOf(pillow)) ? "open" : "closed",
		part: menuPart(now),
		draft: d,
		lastOrder,
		menuLinks: { day: pillow.menuLinks?.day ?? "", night: pillow.menuLinks?.night ?? "" },
		menu: [],
		name: d?.messenger_name ?? paidRow?.messenger_name ?? null,
		ways: [],
		paid: paidRow
			? { id: paidRow.id, number: null, items: asDraft(paidRow as Row).items, fulfilment: paidRow.fulfilment, address: paidRow.address }
			: orderActive(lastOrder)
				? { id: lastOrder!.id, number: lastOrder!.number }
				: null,
	};

	const pre = preRead(ctx);
	if (pre) return act(db, ev, ctx, pre);
	// An address chip counts only for the draft being built now, after the same checks as any message.
	const moved = parseAddressAnswer(ev.payload ?? "");
	if (moved && d && d.id === moved.draft && d.address_check === "asked") return addressAnswer(db, d as Row, moved.answer);
	// Order page mode: no Gemini, the page does the ordering (a paid chat order keeps today's after-slip flow).
	if (pillow.mode === "page" && !ctx.paid) {
		if ((d as PageRow | null)?.source === "page" && d!.status !== "collecting") return; // the page is mid-order: stay quiet
		return pageMode(db, ev, ctx, greetingPicture(pillow));
	}
	if (d && d.status !== "collecting" && d.status !== "pay_wait") {
		const { data: lastBot } = await db.from("bot_messages").select("text").eq("psid", ev.psid).eq("role", "bot").order("created_at", { ascending: false }).limit(1).maybeSingle();
		const line = waitOnce(lastBot?.text ?? null, T(d).waiting);
		return line ? act(db, ev, ctx, { do: "say", text: line }) : undefined;
	}

	const [{ data: history }, menu, { data: customer }, ways, key] = await Promise.all([
		db.from("bot_messages").select("role, text").eq("psid", ev.psid).order("created_at", { ascending: false }).limit(20),
		dishes(db),
		db.from("customers").select("delivery_address").eq("messenger_psid", ev.psid).maybeSingle(),
		payWays(db),
		geminiKey(db),
	]);
	ctx.menu = menu;
	ctx.ways = ways;
	const { reading, tokensIn, tokensOut } = await readMessage((history ?? []).reverse(), menuText(menu, ctx.part), d, {
		lastAddress: customer?.delivery_address ?? null,
		images: ev.images ?? [],
		paid: ctx.paid?.items?.map((i) => `${i.name} x${i.quantity}`) ?? null,
	}, { key, personality: pillow.personality, notes: pillow.shopNotes });
	await logEvent(db, ev.psid, reading ? "gemini" : "error", { draft_id: d?.id ?? null, tokens_in: tokensIn, tokens_out: tokensOut });
	return act(db, ev, ctx, decide(ctx, reading));
}

// The customer's last placed bot order, for "where is my order" and add-ons.
async function latestOrder(db: Db, psid: string): Promise<LastOrder | null> {
	const { data } = await db
		.from("bot_orders")
		.select("order_id, fulfilment, address, orders(order_number, pos_order_status, delivered_at, ride_link, proof_path, combined_into)")
		.eq("psid", psid)
		.not("order_id", "is", null)
		.order("created_at", { ascending: false })
		.limit(1)
		.maybeSingle();
	// deno-lint-ignore no-explicit-any
	let o = (data as any)?.orders;
	if (!data?.order_id || !o) return null;
	let id = data.order_id as string;
	// An add-on an admin combined into the first order: follow the order it joined.
	if (o.combined_into) {
		const { data: joined } = await db.from("orders").select("order_number, pos_order_status, delivered_at, ride_link, proof_path").eq("id", o.combined_into).maybeSingle();
		if (joined) [o, id] = [joined, o.combined_into];
	}
	const { data: link } = await db.from("order_links").select("token").eq("order_id", id).maybeSingle();
	return {
		id,
		number: o.order_number,
		status: o.delivered_at ? "completed" : o.pos_order_status,
		ride: o.ride_link ?? null,
		track: `${env("APP_URL") || "http://localhost:5173"}/track/${link?.token ?? ""}`,
		proof: o.proof_path ?? null,
		fulfilment: data.fulfilment ?? null,
		address: data.address ?? null,
	};
}

// Carry out what decide() chose, and log it.
async function act(db: Db, ev: BotEvent, ctx: Ctx, a: Action) {
	const d = ctx.draft as Row | null;
	const draft_id = d?.id ?? null;
	if (a.do === "silent") return a.log ? logEvent(db, ev.psid, "off", { draft_id }) : undefined;
	if (a.do === "handover") {
		if (d) await save(db, d, { status: "handover" });
		await tg("sendMessage", { chat_id: chatFor("handover", groups()), text: a.note });
		await say(db, ev.psid, a.say);
		return logEvent(db, ev.psid, "handover", { draft_id, reason: a.reason });
	}
	await logEvent(db, ev.psid, "reply", { draft_id, ...(a.do === "note" ? { reason: "note" } : {}) });
	if (a.do === "say") {
		await say(db, ev.psid, a.text);
		if (a.proof && ctx.lastOrder?.proof) {
			const { data: photo } = await db.storage.from("order-proofs").download(ctx.lastOrder.proof);
			if (photo) await sendImage(ev.psid, photo);
		}
		return;
	}
	if (a.do === "slip" && d) return slip(db, d, ev.images?.[0] ?? null);
	if (a.do === "slip_again" && ctx.paid) {
		const { data: row } = await db.from("bot_orders").select("*").eq("id", ctx.paid.id).maybeSingle();
		if (row) await postSlip(asDraft(row as Row), ev.images?.[0] ?? null);
		return say(db, ev.psid, SAY.my.noted);
	}
	if (a.do === "way" && d) {
		await save(db, d, { pay: a.method, pay_way: a.kind });
		await sendWay(db, d, a.method, a.kind, ctx.ways);
		if (a.method === "kpay") await tg("sendMessage", { chat_id: chatFor("kpay", groups()), text: `${kpayNote(d.messenger_name)}\n${summaryText(d)}` });
		return;
	}
	if (a.do === "note") {
		const number = ctx.paid?.number ?? (orderActive(ctx.lastOrder) ? ctx.lastOrder!.number : null);
		await tg("sendMessage", { chat_id: chatFor("handover", groups()), text: adminNote(ctx.name, number, ctx.text) });
		return say(db, ev.psid, T(d).noted);
	}
	if (a.do === "cancel" && d) {
		await save(db, d, { status: "handover" });
		return say(db, ev.psid, T(d).cancelled);
	}
	if (a.do === "order") return order(db, ev, ctx, a.reading);
}

// An add-on rides with the first order: same place, no fee, a note for admins to combine them (Task 8).
function addon(ctx: Ctx) {
	const target = addonTarget(ctx.lastOrder);
	if (!target) return {};
	return { addon_to: target, fee: 0, fulfilment: ctx.lastOrder?.fulfilment ?? null, address: ctx.lastOrder?.address ?? null };
}

// The order path: match the dishes, update the draft, then move it on.
async function order(db: Db, ev: BotEvent, ctx: Ctx, reading: NonNullable<Extract<Action, { do: "order" }>["reading"]>) {
	let d = ctx.draft as Row | null;
	const lang = langOf(ev.text);
	const found = matchItems(reading.items ?? [], ctx.menu, ctx.part);
	const following = !d && ctx.paid?.number === null && ctx.paid.items ? ctx.paid : null;
	// A following draft never repeats what was paid, on every turn; if nothing new is left, a person looks.
	let paidItems = following?.items ?? null;
	if (d?.follows) {
		const { data: first } = await db.from("bot_orders").select("items").eq("id", d.follows).maybeSingle();
		paidItems = (first?.items as Item[] | undefined) ?? null;
	}
	if (paidItems && found.items.length) {
		found.items = newItemsOnly(found.items, paidItems);
		if (!found.items.length && !d?.items.length) return act(db, ev, ctx, handover(ctx, "paid_change"));
	}
	// Payment waiting: a slip moves it on. A change to the dishes goes back to a new summary; anything else gets an answer.
	if (d?.status === "pay_wait") {
		if (!found.items.length || sameItems(d.items, foldAddons(found.items))) return say(db, ev.psid, reading.reply || T(d).pay);
		// Something came in after this line (most likely the slip): the slip wins, the change waits for a person.
		const { data: me } = await db.from("bot_messages").select("id").eq("mid", ev.mid).maybeSingle();
		const { data: later } = await db.from("bot_messages").select("id").eq("psid", ev.psid).eq("role", "customer").gt("id", me?.id ?? 0).limit(1);
		if (later?.length) return say(db, ev.psid, reading.reply || T(d).pay);
		await save(db, d, { status: "collecting" });
	}

	if (!d) {
		if (!found.items.length) {
			if (found.notNow.length) return say(db, ev.psid, notNowText(lang, found.notNow[0], ctx.part === "day" ? "night" : "day"));
			return say(db, ev.psid, goneText(found, false) || reading.reply);
		}
		const { data: row, error: e } = await db
			.from("bot_orders")
			.insert({ psid: ev.psid, messenger_name: await profileName(ev.psid), lang, ...(following ? followPatch(following) : addon(ctx)) })
			.select("*")
			.single();
		if (e) throw e;
		d = asDraft(row as Row);
	}

	const patch: Partial<Row> = {};
	if (found.items.length) {
		patch.items = foldAddons(keepMarks(d.items, found.items));
	}
	if (reading.fulfilment !== "unknown" && reading.fulfilment !== d.fulfilment) patch.fulfilment = reading.fulfilment;
	if (reading.address?.trim() && reading.address.trim() !== d.address) patch.address = reading.address.trim();
	if (["promptpay", "truemoney", "kpay", "cod"].includes(reading.pay) && reading.pay !== d.pay) patch.pay = reading.pay;
	if (reading.pay_way !== "none" && reading.pay_way !== d.pay_way) patch.pay_way = reading.pay_way;
	if (Object.keys(patch).length) await save(db, d, placePatch(d, patch) as Partial<Row>);

	// A typed answer to "has your address changed?"
	if (d.address_check === "asked" && !patch.address && (reading.address_changed === "yes" || reading.address_changed === "no"))
		return addressAnswer(db, d, reading.address_changed === "yes" ? "keep" : "once");
	if (found.notNow.length) return say(db, ev.psid, notNowText("my", found.notNow[0], ctx.part === "day" ? "night" : "day"));
	const gone = goneText(found, d.items.length > 0);
	if (gone) return say(db, ev.psid, gone);
	return advance(db, d, reading.reply);
}

// ---- move the draft on as far as it can go without a person
async function advance(db: Db, d: Row, reply?: string) {
	if (d.addon_to) {
		const { data: first } = await db.from("orders").select("pos_order_status, delivered_at, combined_into").eq("id", d.addon_to).maybeSingle();
		if (!addonStillOpen(first)) await save(db, d, { addon_to: null, fee: d.fulfilment === "pickup" ? 0 : null }); // it left: a normal order with its own fee
	}
	const step = nextStep(d);
	if (step === "need_addons") {
		// The code asks, with prices; Gemini's reply is not used here. Asked once per dish.
		const i = d.items.findIndex((x) => needsAddonQuestion(d, x));
		await save(db, d, { items: d.items.map((x, n) => (n === i ? { ...x, addons_asked: true } : x)) });
		return say(db, d.psid, addonText("my", d.items[i]));
	}
	if (step.startsWith("need_")) return say(db, d.psid, reply || ASK(d, step));

	// A bound customer giving another place: ask once whether they moved, before going on (Damian, 2026-12-21).
	if (d.fulfilment === "delivery" && d.address_check !== "keep" && d.address_check !== "once") {
		const { data: c } = await db.from("customers").select("delivery_address").eq("messenger_psid", d.psid).maybeSingle();
		if (needsAddressAsk({ bound: !!c, saved: c?.delivery_address ?? null, given: d.address })) {
			if (d.address_check !== "asked") await save(db, d, { address_check: "asked" });
			const L = T(d);
			const mid = await sendQuickReplies(d.psid, L.addressChanged, [{ title: L.addressKeep, payload: `ad:${d.id}:keep` }, { title: L.addressOnce, payload: `ad:${d.id}:once` }]);
			if (mid) await db.from("bot_messages").insert({ psid: d.psid, role: "bot", mid, text: L.addressChanged });
			return;
		}
	}

	if (step === "stock_check") {
		for (const [i, item] of d.items.entries()) {
			if (!item.stock_check || item.stock_ok !== undefined) continue;
			await tg("sendMessage", {
				chat_id: chatFor("stock", groups()),
				text: stockQuestion(item.name, d.messenger_name),
				reply_markup: { inline_keyboard: [[{ text: "✅ Yes", callback_data: `s:${d.id}:${i}:y` }, { text: "❌ No", callback_data: `s:${d.id}:${i}:n` }]] },
			});
		}
		await save(db, d, { status: "stock_wait" });
		return say(db, d.psid, T(d).checkingStock);
	}

	if (step === "fee") {
		if (d.fulfilment === "pickup") {
			await save(db, d, { fee: 0 });
			return advance(db, d);
		}
		// The nearby list: Pillow knows the fee itself (Damian, 2026-12-21).
		const known = feeFor(d.address);
		if (known) {
			await save(db, d, { fee: known.fee });
			return advance(db, d);
		}
		const msg = await tg("sendMessage", {
			chat_id: chatFor("fee", groups()),
			text: feeQuestion(d),
			reply_markup: { inline_keyboard: [[{ text: "฿20", callback_data: `f:${d.id}:20` }, { text: "฿29", callback_data: `f:${d.id}:29` }]] },
		});
		await save(db, d, { status: "fee_wait", fee_message_id: msg?.message_id ?? null });
		return say(db, d.psid, T(d).checkingFee);
	}

	return summary(db, d);
}

// The summary: the POS receipt, then the QR and payment line, or for COD a Place button for admins.
async function summary(db: Db, d: Row) {
	const plan = summaryPlan(d);
	// The step changes first, so a slip sent right after the QR is already expected.
	await save(db, d, { status: plan.includes("admin_place") ? "slip_wait" : "pay_wait" });
	for (const step of plan) {
		if (step === "receipt") await say(db, d.psid, summaryText(d));
		else if (step === "ai_line") await say(db, d.psid, T(d).aiNote);
		else if (step === "pay_line") await say(db, d.psid, T(d).pay);
		else if (step.startsWith("way:")) {
			const [, method, kind] = step.split(":");
			await sendWay(db, d, method, kind);
		} else if (step === "kpay_admin") await tg("sendMessage", { chat_id: chatFor("kpay", groups()), text: `${kpayNote(d.messenger_name)}\n${summaryText(d)}` });
		else if (step === "cod_no") {
			await save(db, d, { pay: "promptpay" });
			await say(db, d.psid, T(d).codNo);
		} else if (step === "cod_note") await say(db, d.psid, T(d).codNote);
		else if (step === "admin_place") {
			await tg("sendMessage", {
				chat_id: chatFor("cod", groups()),
				text: `[COD] ${d.messenger_name || "A Messenger customer"}\n${summaryText(d)}\nTap Place to put it on the POS.`,
				reply_markup: { inline_keyboard: [[{ text: "✅ Place (COD)", callback_data: `c:${d.id}` }, { text: "❌ Cancel", callback_data: `x:${d.id}` }]] },
			});
		}
	}
}

async function slip(db: Db, d: Row, image: string | null) {
	try {
		await save(db, d, { status: "slip_wait", slip_url: image } as Partial<Row>);
	} catch {
		// The order changed at the same moment: never lose a slip. Admins check it against the chat.
		await tg("sendMessage", { chat_id: chatFor("handover", groups()), text: `A payment slip came in while ${d.messenger_name || "a Messenger customer"} was changing the order. Please check the chat.${image ? `\nSlip: ${image}` : ""}` });
		return say(db, d.psid, T(d).slip);
	}
	await postSlip(d, image);
	return say(db, d.psid, T(d).slip);
}

async function postSlip(d: Row, image: string | null, extra = "") {
	const markup = slipButtons(d);
	const sent = image ? await tg("sendPhoto", { chat_id: chatFor("slip", groups()), photo: image, caption: `${slipCaption(d)}${extra}`.slice(0, 1024), reply_markup: markup }) : null;
	if (!sent) await tg("sendMessage", { chat_id: chatFor("slip", groups()), text: `${slipCaption(d)}${extra}${image ? `\nSlip: ${image}` : "\n(Paid through Messenger: check the chat)"}`, reply_markup: markup });
}

// "Has your address changed?" answered: keep saves it on the customer; either way this order uses it.
async function addressAnswer(db: Db, d: Row, answer: "keep" | "once") {
	if (answer === "keep" && d.address) await db.from("customers").update({ delivery_address: d.address }).eq("messenger_psid", d.psid);
	await save(db, d, { address_check: answer });
	return advance(db, d);
}

// ---- an admin answered in Telegram
// deno-lint-ignore no-explicit-any
async function onTelegram(update: any) {
	const db = serviceClient();
	const cq = update.callback_query;
	if (cq) {
		await tg("answerCallbackQuery", { callback_query_id: cq.id });
		const p = parseCallback(cq.data ?? "");
		const chatId = String(cq.message?.chat?.id);
		if (p?.kind === "stock_pick" && [adminChat(), staffChat()].includes(chatId)) {
			const { data: src } = await db.from(p.sourceKind === "shared" ? "shared_items" : "menu_items").select("name_burmese").eq("id", p.source).maybeSingle();
			if (!src) return;
			return tg("sendMessage", { chat_id: chatId, text: `How many ${src.name_burmese} left? (0 = sold out, - = not counted)\n#${p.sourceKind === "shared" ? "s" : "d"}:${p.source}`, reply_markup: { force_reply: true } });
		}
		if (!p || chatId !== buttonChat(p.kind, groups())) return;
		if (p.kind === "count") {
			const note = await countAnswer(db, p.draft, p.ask, p.n, cq.from?.first_name ?? "admin");
			if (note) await tg("editMessageText", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: `${cq.message.text}\n\n${note}`, reply_markup: { inline_keyboard: [] } });
			return;
		}
		const { data } = await db.from("bot_orders").select("*").eq("id", p.draft).maybeSingle();
		if (!data) return;
		const d = asDraft(data as Row);
		const by = cq.from?.first_name ?? "admin";
		const done = (note: string) =>
			cq.message.photo
				? tg("editMessageCaption", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, caption: `${cq.message.caption}\n\n${note}`, reply_markup: { inline_keyboard: [] } })
				: tg("editMessageText", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: `${cq.message.text}\n\n${note}`, reply_markup: { inline_keyboard: [] } });

		// Cancel (Damian, 2026-12-21): the admin who taps it types the reason as a reply, then confirms it.
		const fromId = String(cq.from?.id ?? "");
		if (p.kind === "cancel") {
			if (d.status !== "slip_wait") return;
			await save(db, d, { cancel_by: Number(fromId), cancel_text: null } as Partial<Row>);
			return tg("sendMessage", {
				chat_id: chatFor("slip", groups()),
				text: `Why is this order cancelled? Reply here, ${by}.\n${d.messenger_name || "A Messenger customer"}: ${summaryText(d)}\n#x:${d.id}`,
				reply_markup: { force_reply: true },
			});
		}
		if (p.kind === "cancel_reason") {
			const c = data as Row & { cancel_by: number | null; cancel_text: string | null };
			if (String(c.cancel_by ?? "") !== fromId) return; // only the admin who tapped Cancel
			if (p.answer === "no") return done("Not this one: reply to the question again");
			if (d.status !== "slip_wait") return done("Already paid or closed: not cancelled");
			const reason = p.answer === "yes" ? (c.cancel_text?.trim() || null) : null;
			if (!(await cancelDraft(db, d as PageRow, by, reason, reason ? `${T(d).cancelledByShop}\n${reason}` : T(d).cancelNoReason))) return done("Already paid or closed: not cancelled");
			return done(`❌ Cancelled (${by})`);
		}
		if (p.kind === "stock" && d.status === "stock_wait" && d.items[p.index]) {
			if (!p.ok) await db.from("menu_items").update({ is_active: false }).eq("id", d.items[p.index].menu_item_id);
			await done(p.ok ? `✅ In stock (${by})` : `❌ Sold out, dish switched off (${by})`);
			// Two taps at once both read the same draft: each writes only if nobody wrote in between, else re-reads.
			for (let cur = d, tries = 0; tries < 5; tries++) {
				cur.items[p.index].stock_ok = p.ok;
				const waiting = cur.items.some((i) => i.stock_check && i.stock_ok === undefined);
				const gone = cur.items.filter((i) => i.stock_ok === false);
				const patch = waiting ? { items: cur.items } : { items: cur.items.filter((i) => i.stock_ok !== false), status: "collecting" };
				if (await saveIfUnchanged(db, cur, patch)) {
					if (waiting) return;
					return gone.length ? say(db, cur.psid, unavailableText(gone.map((i) => i.name), cur.items.length > 0)) : advance(db, cur);
				}
				const { data: again } = await db.from("bot_orders").select("*").eq("id", d.id).maybeSingle();
				if (!again || again.status !== "stock_wait") return;
				cur = asDraft(again as Row);
			}
			throw new Error(`stock answer for draft ${d.id} not saved after 5 tries`);
		}
		// Take over: Pillow goes quiet on this chat until the order is delivered; Paid stays for the admin.
		// Wrong amount: Pillow says so (no amount), then goes quiet like Take over.
		if ((p.kind === "take" || p.kind === "wrong_amount") && !(data as Row & { taken_by: string | null }).taken_by) {
			// Two quick taps: only the one that set taken_by goes on.
			const { data: won } = await db.from("bot_orders").update({ taken_by: by, updated_at: new Date().toISOString() }).eq("id", d.id).is("taken_by", null).select("id");
			if (!won?.length) return;
			if (p.kind === "wrong_amount") await say(db, d.psid, T(d).wrongAmount);
			const keep = d.status === "slip_wait" ? { inline_keyboard: [[{ text: "✅ Paid", callback_data: `p:${d.id}` }]] } : { inline_keyboard: [] };
			const note = p.kind === "wrong_amount" ? `❗ Wrong amount, taken over by ${by}` : `🙋 Taken over by ${by}`;
			return cq.message.photo
				? tg("editMessageCaption", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, caption: `${cq.message.caption}\n\n${note}`, reply_markup: keep })
				: tg("editMessageText", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: `${cq.message.text}\n\n${note}`, reply_markup: keep });
		}
		if (p.kind === "fee" && (data as PageRow).source === "page") {
			if (!countApplies(d as PageRow)) return done("No longer waiting");
			await done(`Fee ฿${p.fee} (${by})`);
			return save(db, d, { fee: p.fee, fee_done: true, status: statusOf({ ...(d as PageRow), fee_done: true }) } as Partial<Row>);
		}
		if (p.kind === "fee" && d.status === "fee_wait") {
			await done(`Fee ฿${p.fee} (${by})`);
			await save(db, d, { fee: p.fee, status: "collecting" });
			return advance(db, d);
		}
		if ((p.kind === "paid" && d.status === "slip_wait" && d.pay !== "cod") || (p.kind === "cod" && d.status === "slip_wait" && d.pay === "cod")) {
			const res = await placeDraft(db, d, by);
			if (res) await done(`✅ ${p.kind === "cod" ? "Placed (COD)" : "Paid"}, order ${res.order_number} (${by})`);
			return;
		}
		return; // a tap on something already handled
	}

	const m = update.message;
	const reply = m?.reply_to_message?.message_id;
	const chat = String(m?.chat?.id ?? "");
	const inGroup = chat === adminChat() || chat === staffChat();
	if (inGroup && /^\/stock(@\w+)?$/.test((m?.text ?? "").trim())) return stockList(db, chat);
	// A number as a reply to a /stock prompt or to a stock question.
	const tag = /#([ds]):([\w-]+)$/.exec(m?.reply_to_message?.text ?? "");
	if (inGroup && tag) {
		const n = parseCount(m.text);
		if (n === undefined) return;
		await rpc(db, "set_stock", { p_kind: tag[1] === "s" ? "shared" : "dish", p_id: tag[2], p_count: n });
		return tg("sendMessage", { chat_id: chat, reply_to_message_id: m.message_id, text: n === null ? "Not counted now" : `Set: ${n} left` });
	}
	// The cancel reason: a reply to "Why is this order cancelled?", from the admin who tapped Cancel.
	const cancelTag = /#x:([\w-]+)$/.exec(m?.reply_to_message?.text ?? "");
	if (chat === adminChat() && cancelTag && m?.text) {
		const { data } = await db.from("bot_orders").select("*").eq("id", cancelTag[1]).maybeSingle();
		const c = data as (Row & { cancel_by: number | null }) | null;
		if (!c || c.status !== "slip_wait" || String(c.cancel_by ?? "") !== String(m.from?.id ?? "")) return;
		await save(db, asDraft(c), { cancel_text: String(m.text).slice(0, 500) } as Partial<Row>);
		const id = c.id;
		return tg("sendMessage", {
			chat_id: chat,
			reply_to_message_id: m.message_id,
			text: `Is this the cancellation reason?\n“${String(m.text).slice(0, 500)}”`,
			reply_markup: { inline_keyboard: [[{ text: "Yes", callback_data: `xr:${id}:y` }, { text: "No", callback_data: `xr:${id}:n` }, { text: "No Reason", callback_data: `xr:${id}:0` }]] },
		});
	}
	if (inGroup && reply) {
		const { data: asked } = await db.from("bot_orders").select("id, asks").contains("asks", [{ message_id: reply }]).maybeSingle();
		if (asked) {
			const n = parseCount(m.text);
			if (typeof n !== "number") return;
			const note = await countAnswer(db, asked.id, (asked.asks as StoredAsk[]).findIndex((a) => a.message_id === reply), n, m.from?.first_name ?? "admin");
			if (note) await tg("sendMessage", { chat_id: chat, reply_to_message_id: m.message_id, text: note });
			return;
		}
	}
	// A typed price, as a reply to the fee question.
	const fee = Number(/\d{1,4}/.exec(m?.text ?? "")?.[0]);
	if (!reply || String(m.chat?.id) !== adminChat() || !Number.isFinite(fee)) return;
	const { data } = await db.from("bot_orders").select("*").eq("fee_message_id", reply).in("status", ["fee_wait", "stock_wait"]).maybeSingle();
	if (!data) return;
	const d = asDraft(data as Row);
	if ((data as PageRow).source === "page") return save(db, d, { fee, fee_done: true, status: statusOf({ ...(d as PageRow), fee_done: true }) } as Partial<Row>);
	if (d.status !== "fee_wait") return;
	await save(db, d, { fee, status: "collecting" });
	return advance(db, d);
}

// ---- the database says an order was delivered
async function onEvent(ev: { kind: string; order_id: string; draft_id?: string }) {
	if (ev.kind === "request_clock") return requestClock(serviceClient());
	if (ev.kind !== "delivered") return;
	const db = serviceClient();
	const { data: d } = await db.from("bot_orders").select("*").eq("order_id", ev.order_id).maybeSingle();
	const { data: o } = await db.from("orders").select("order_number, proof_path, order_type, customers(messenger_psid)").eq("id", ev.order_id).maybeSingle();
	if (!o) return;
	// deno-lint-ignore no-explicit-any
	const psid: string | null = d?.psid ?? (o as any).customers?.messenger_psid ?? null;
	if (!psid) return;
	// Only after an order Pillow handled with no person: here it says it's an AI (Damian, 2026-12-21).
	const { data: placedEv } = d ? await db.from("bot_events").select("hands_free").eq("draft_id", d.id).eq("kind", "placed").limit(1).maybeSingle() : { data: null };
	const L = SAY.my;
	// Sent even when Pillow is switched off; Meta refuses outside 24 h of the customer's last message, and that is only logged.
	for (const step of deliveredPlan(o, d ? { hands_free: !!placedEv?.hands_free, feedback: d.feedback ?? null } : null)) {
		if (step === "delivered") await say(db, psid, L.delivered);
		if (step === "thanks") await say(db, psid, L.thanks);
		if (step === "photo") {
			const { data: photo } = await db.storage.from("order-proofs").download(o.proof_path!);
			if (photo) await sendImage(psid, photo);
		}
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
	if (vote.vote === "up") return say(db, psid, T(d).feedbackThanks);
	const { data: o } = await db.from("orders").select("order_number").eq("id", d.order_id ?? "").maybeSingle();
	await tg("sendMessage", { chat_id: chatFor("feedback", groups()), text: feedbackDownNote(d.messenger_name, o?.order_number ?? "?") });
	return say(db, psid, T(d).handover);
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
	count_with: "staff" | "admin" | null;
	count_at: string | null;
	sounded: number;
	nudged_at: string | null;
	ask_cancel: boolean;
	extended: boolean;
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
const lineIds = (items: PageItem[]) => [...new Set(items.flatMap((i) => [i.menu_item_id, ...(i.extras ?? []).map((e) => e.menu_item_id), ...(i.choices ?? []).map((c) => c.menu_item_id)]))];
// Before the customer picked pickup or delivery there is nothing to wait for but stock.
const statusOf = (d: Pick<PageRow, "fulfilment" | "stock_done" | "fee_done">) =>
	d.stock_done !== true ? "stock_wait" : d.fulfilment ? pageStatus(d) : "collecting";

async function onPage(req: Request, route: string) {
	const db = serviceClient();
	let body: Record<string, unknown> = {};
	let file: File | null = null;
	if (route === "slip") {
		const form = await req.formData().catch(() => null);
		body = { token: form?.get("token"), pay: form?.get("pay") };
		const f = form?.get("file");
		file = f instanceof File ? f : null;
	} else body = await req.json().catch(() => ({}));
	const token = typeof body.token === "string" ? body.token : "";
	const psid = token ? await rpc<string | null>(db, "order_page_psid", { p_token: token }) : null;
	if (!psid) return json({ code: "link" }, 401);
	try {
		if (route === "cart") await pageCart(db, token, psid, body.lines as PageLine[]);
		if (route === "place") await pagePlace(db, psid, body);
		if (route === "coupon") await pageCoupon(db, psid, body.on === true);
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

// The state, plus the ways to pay with short-lived links to the private QR pictures.
async function pageState(db: Db, token: string) {
	const state = await rpc<Record<string, unknown>>(db, "order_page_state", { p_token: token });
	const ways = await Promise.all(
		(await payWays(db))
			.filter((w) => (w as PayWay & { enabled?: boolean }).enabled !== false)
			.map(async ({ image_path, ...w }: PayWay & { image_path?: string | null }) => ({
				...w,
				qr_url: image_path ? ((await db.storage.from("pillow").createSignedUrl(image_path, 3600)).data?.signedUrl ?? null) : null,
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
const STAGE: Record<string, string> = { approval_wait: "To approve", pay_wait: "Waiting for payment", slip_wait: "Slip to check" };
const who = (d: { messenger_name: string | null }) => d.messenger_name || "A Messenger customer";
// Telegram only tells people to look: no buttons, no replies (stock notices go to Staff once Pillow is there).
const notice = (text: string, kind: "handover" | "stock" = "handover") => tg("sendMessage", { chat_id: chatFor(kind, groups()), text });
const live = (d: PageRow) => d.items.filter((_, i) => !(d.sold_out ?? []).includes(i)) as PageItem[];
const totalOf = async (db: Db, d: PageRow) => (await rpc<{ total?: number } | null>(db, "draft_quote", { p_draft: d.id }))?.total ?? null;
const money = (n: number | null) => (n == null ? "" : ` · ฿${n}`);
// The loser of two taps at once gets "no longer" and sends nothing (Review Focus 1, 3).
async function guarded(db: Db, d: PageRow, patch: Partial<PageRow>) {
	if (!(await saveIfUnchanged(db, d as Row, patch as Partial<Row>))) throw new Http(409, { code: "no_longer" });
}
async function holdFor(db: Db, d: PageRow, minutes: number) {
	const items = live(d);
	const sources = await rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(items) });
	await rpc(db, "keep_holds", { p_draft: d.id, p_needs: sourceNeeds(items, sources), p_minutes: minutes });
}

// Request order: pickup or delivery, then one request. Dishes marked for a stock check that nobody has counted
// go to staff; an address that isn't a nearby place needs a fee from an admin. With neither, Approve is on at once.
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
	const name = customerName(body.name) ?? d.messenger_name;
	if (!name) throw new Http(422, { code: "name" });
	const { data: s } = await db.from("app_settings").select("value").eq("key", "order_page").maybeSingle();
	const places = (s?.value?.places ?? []) as Place[];
	const picked = fulfilment === "delivery" && body.nearby != null ? nearbyAddress(places, body.nearby, body.building) : null;
	// A nearby place sent without one of its buildings is refused, not taken as a typed address.
	if (body.nearby != null && fulfilment === "delivery" && !picked) throw new Http(422, { code: "building" });
	const near = picked?.place;
	const address = fulfilment === "pickup" ? null : picked ? picked.address : String(body.address ?? "").trim().slice(0, 300);
	if (fulfilment === "delivery" && !address) throw new Http(422, { code: "address" });
	// Phone is needed for anywhere but our own nearby places (Damian, 2026-12-21).
	if (fulfilment === "delivery" && !near && !(phone && /^[+\d][\d\s-]{7,18}$/.test(phone))) throw new Http(422, { code: "phone" });
	const fee = fulfilment === "pickup" ? 0 : near ? Number(near.fee) : null;
	const fee_done = fulfilment === "pickup" || !!near ? true : null;
	const items = d.items as PageItem[];
	const menu = await db.from("menu_items").select("id").in("id", lineIds(items)).eq("requires_stock_check", true);
	const checked = new Set((menu.data ?? []).map((m) => m.id));
	const sources = await rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(items) });
	const left = await rpc<StockRow[]>(db, "stock_left", { p_draft: d.id });
	const over = overCount(items, sources, left);
	if (over.length) throw new Http(422, { code: "over", over });
	const list: StoredAsk[] = asks(items, Object.fromEntries(Object.entries(sources).filter(([id]) => checked.has(id))), left).map((a) => ({ ...a, message_id: null, answer: null }));
	const now = new Date().toISOString();
	const counting = list.length > 0;
	await guarded(db, d, {
		messenger_name: name, fulfilment, address, phone, fee, fee_done, asks: list, stock_done: counting ? null : true,
		status: "approval_wait", stage_at: now, count_with: counting ? "staff" : null, count_at: counting ? now : null,
		sounded: counting ? 1 : 0, nudged_at: null, ask_cancel: false, extended: false, reminded_at: null, cancel_reason: null, cancelled_by: null,
	} as Partial<PageRow>);
	if (counting) await rpc(db, "shop_sound", { p_sound: "stock_check", p_title: "Stock check" });
	const needs = [counting ? "stock check" : null, fee_done ? null : "fee needed"].filter(Boolean).join(", ");
	await notice(`🆕 New order request · ${name}${money(await totalOf(db, d))}${needs ? ` · ${needs}` : ""}\nOpen Order requests in the POS.`);
	if (counting) await notice(`Stock check: ${list.map((a) => `${a.name} (${a.need})`).join(", ")}`, "stock");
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
	await notice(`⏳ Customer chose to wait 5 more minutes · ${who(d)} · ${STAGE[d.status]}`);
}

// Cancel: an admin (with or without a reason), the customer, or the clock. Exactly one cancel or Paid wins.
async function cancelDraft(db: Db, d: PageRow, by: string, reason: string | null, tell: string | null) {
	if (!BEFORE_PAID.includes(d.status)) return false;
	if (!(await saveIfUnchanged(db, d as Row, { status: "cancelled", cancel_reason: reason, cancelled_by: by } as Partial<Row>))) return false;
	await rpc(db, "release_holds", { p_draft: d.id });
	if (tell) await say(db, d.psid, tell);
	await notice(`❌ Cancelled (${by}) · ${who(d)}${reason ? `: ${reason}` : ""}`);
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
		await tg("sendMessage", { chat_id: adminChat(), text: `Could not create the order: ${error.message}` });
		return null;
	}
	const created = (d as Row & { created_at: string }).created_at;
	const { data: humans } = await db.from("bot_messages").select("created_at").eq("psid", d.psid).eq("role", "human").gte("created_at", created);
	await logEvent(db, d.psid, "placed", { draft_id: d.id, hands_free: isHandsFree(created, new Date().toISOString(), (humans ?? []).map((h) => h.created_at)) });
	if (res.addon_to_number) await tg("sendMessage", { chat_id: chatFor("addon", groups()), text: addonNote(res.addon_to_number) });
	// Drafts that followed this one and were placed first (Paid tapped out of order): tell admins to combine.
	const { data: early } = await db.from("bot_orders").select("order_id, orders!bot_orders_order_id_fkey(order_number)").eq("follows", d.id).eq("status", "placed");
	// deno-lint-ignore no-explicit-any
	for (const f of (early ?? []) as any[]) if (f.orders?.order_number) await tg("sendMessage", { chat_id: chatFor("addon", groups()), text: `${addonNote(res.order_number)} (order ${f.orders.order_number})` });
	if ((d as PageRow).source === "page") await notice(`✅ Paid, order ${res.order_number} (${by}) · ${who(d)}`);
	await say(db, d.psid, placed("my"));
	await say(db, d.psid, `${env("APP_URL") || "http://localhost:5173"}/track/${res.token}`);
	return res as { order_number: string };
}

// A stock count, from staff or an admin in the POS (or an old Telegram button). Returns the note, or null when the
// question is no longer open.
async function countAnswer(db: Db, draftId: string, index: number, n: "yes" | number, by: string): Promise<string | null> {
	for (let tries = 0; tries < 5; tries++) {
		const { data } = await db.from("bot_orders").select("*").eq("id", draftId).maybeSingle();
		if (!data) return null;
		const d = asDraft(data as Row) as PageRow;
		if (!countApplies(d)) return null;
		const a = d.asks?.[index];
		if (!a || a.answer !== null) return null;
		if (n !== "yes") await rpc(db, "set_stock", { p_kind: a.kind, p_id: a.source_id, p_count: n, p_draft: n > 0 ? d.id : null, p_need: n > 0 ? a.need : null });
		const list = d.asks.map((x, i) => (i === index ? { ...x, answer: n } : x));
		let patch: Partial<PageRow> = { asks: list };
		let short = false;
		if (!list.some((x) => x.answer === null)) {
			const sources = await rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(d.items as PageItem[]) });
			const over = overCount(d.items as PageItem[], sources, await rpc<StockRow[]>(db, "stock_left", { p_draft: d.id }));
			short = over.length > 0;
			// Short on stock: back to the cart, where the page shows what is gone and the most each line can have.
			patch = short
				? { ...patch, stock_done: false, sold_out: over.filter((o) => o.max === 0).map((o) => o.index), status: "collecting", stage_at: null, count_with: null, count_at: null, discount: 0 }
				: { ...patch, stock_done: true, ...(d.status === "approval_wait" ? {} : { status: statusOf({ ...d, stock_done: true }) }) };
		}
		if (await saveIfUnchanged(db, d as Row, patch as Partial<Row>)) {
			if (short) {
				await rpc(db, "release_holds", { p_draft: d.id });
			} else if (d.status === "approval_wait") await holdFor(db, d, 20);
			return n === "yes" ? `✅ Enough (${by})` : n === 0 ? `❌ None left, set to 0 (${by})` : `${n} left (${by})`;
		}
	}
	throw new Error(`count answer for draft ${draftId} not saved after 5 tries`);
}

// One coupon, only while the chat has one (bot_place_order checks again when placing).
async function pageCoupon(db: Db, psid: string, on: boolean) {
	const d = await pageDraft(db, psid, ["collecting"]);
	if (on && (((await rpc<{ coupons: number }>(db, "stamp_status", { p_psid: psid })).coupons ?? 0) < 1)) throw new Http(422, { code: "no_coupon" });
	await db.from("bot_orders").update({ coupon: on, updated_at: new Date().toISOString() }).eq("id", d.id);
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
	await holdFor(db, d, 20);
	const items = live(d);
	const sources = await rpc<Record<string, Source[]>>(db, "order_page_sources", { p_ids: lineIds(items) });
	const short = overCount(items, sources, await rpc<StockRow[]>(db, "stock_left", { p_draft: d.id })).map((o) => items[o.index].name);
	const q = (await rpc<{ quote: { total: number; discount: number } | null }>(db, "order_page_state", { p_token: token })).quote;
	const caption = `🧾 Slip to check · ${who(d)}${q ? ` · ฿${q.total}${Number(q.discount) > 0 ? ` (stamp coupon −฿${q.discount})` : ""}` : ""}${overStockLine(short)}\nConfirm payment in the POS (Order requests).`;
	const sent = url ? await tg("sendPhoto", { chat_id: chatFor("slip", groups()), photo: url, caption: caption.slice(0, 1024) }) : null;
	if (!sent) await notice(caption);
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
	await tg("sendMessage", { chat_id: chatFor("kpay", groups()), text: `${kpayNote(d.messenger_name)} (Order page)\n${summaryText(d)}` });
	await say(db, psid, SAY.my.kpayPage);
	await logEvent(db, psid, "handover", { draft_id: d.id, reason: "kpay" });
}

// The customer asks the shop to look, 3 minutes into a shop stage, then once every 3 minutes.
async function pageRemind(db: Db, psid: string) {
	const d = await pageDraft(db, psid, ["approval_wait", "slip_wait"]);
	if (!remindDue(d.stage_at, d.reminded_at)) throw new Http(409, { code: "early" });
	await guarded(db, d, { reminded_at: new Date().toISOString() } as Partial<PageRow>);
	await notice(`⏰ Customer is waiting · ${STAGE[d.status]} · ${who(d)}`);
}

// ---- the request clock: once a minute while any request is in a timed stage (order_page_timeouts).
async function requestClock(db: Db) {
	const [{ data: rows }, { data: s }] = await Promise.all([
		db.from("bot_orders").select("*").eq("source", "page").in("status", BEFORE_PAID),
		db.from("app_settings").select("value").eq("key", "pillow").maybeSingle(),
	]);
	const { data: op } = await db.from("app_settings").select("value").eq("key", "order_page").maybeSingle();
	const handover = s?.value?.stock_handover !== false;
	const clock = (op?.value?.clock ?? {}) as { nudge?: number; ask?: number };
	const now = new Date();
	for (const row of rows ?? []) {
		const d = asDraft(row as Row) as PageRow;
		const todo = clockActions({ ...d, counting: (d.asks ?? []).some((a) => a.answer === null) }, now, handover, clock);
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
	if (a === "handover") {
		await guarded(db, d, { count_with: "admin" } as Partial<PageRow>);
		return notice(`Stock check passed to admins · ${who(d)}: count it in Order requests`);
	}
	if (a === "nudge") {
		await guarded(db, d, { nudged_at: now.toISOString() } as Partial<PageRow>);
		return notice(`${d.status === "slip_wait" ? "Payment waiting to check" : "Order request waiting to approve"} · ${mins} min · ${who(d)}`);
	}
	if (a === "ask_cancel") {
		// The customer is asked on the page; no Telegram for it (Damian, 2026-12-22).
		return guarded(db, d, { ask_cancel: true } as Partial<PageRow>);
	}
	if (a === "timeout") {
		if (await cancelDraft(db, d, "Pillow", SAY.en.notServing, SAY.my.notServing)) await logEvent(db, d.psid, "timed_out", { draft_id: d.id });
		return;
	}
	if (a === "expire") {
		await guarded(db, d, { status: "expired" } as Partial<PageRow>);
		await rpc(db, "release_holds", { p_draft: d.id });
		await say(db, d.psid, SAY.my.payExpired);
		await notice(`Expired: no payment in 30 minutes · ${who(d)}`);
		return logEvent(db, d.psid, "expired", { draft_id: d.id });
	}
}

// ---- the POS (Order requests page, staff Stock Check Request): /messenger/pos/<route> with the user's session.
const POS_ROUTES = ["count", "fee", "discount", "approve", "remind", "paid", "cancel"];
async function posUser(req: Request): Promise<{ role: "admin" | "staff"; by: string } | null> {
	const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
	if (!jwt) return null;
	const { data } = await serviceClient().auth.getUser(jwt);
	const meta = data?.user?.app_metadata ?? {};
	// The role comes from app_metadata only (never user_metadata), as jwt_role() reads it.
	if (meta.must_change_pin || (meta.role !== "admin" && meta.role !== "staff")) return null;
	return { role: meta.role, by: String(meta.username ?? data!.user!.email ?? meta.role).split("@")[0] };
}

async function onPos(req: Request, route: string) {
	const user = await posUser(req);
	if (!user) return json({ code: "auth" }, 401);
	if (route !== "count" && user.role !== "admin") return json({ code: "admin_only" }, 403);
	const body = await req.json().catch(() => ({}));
	const db = serviceClient();
	try {
		const { data } = await db.from("bot_orders").select("*").eq("id", String(body.draft ?? "")).eq("source", "page").maybeSingle();
		if (!data) throw new Http(404, { code: "no_draft" });
		const d = asDraft(data as Row) as PageRow;
		const need = (...st: string[]) => {
			if (!st.includes(d.status)) throw new Http(409, { code: "no_longer" });
		};
		if (route === "count") {
			need("approval_wait");
			if (d.count_with !== user.role) throw new Http(409, { code: "not_yours" });
			const n = body.n === "yes" ? "yes" : Number(body.n);
			if (n !== "yes" && !(Number.isInteger(n) && n >= 0 && n <= 999)) throw new Http(422, { code: "count" });
			if (!(await countAnswer(db, d.id, Number(body.index), n, user.by))) throw new Http(409, { code: "no_longer" });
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
		if (route === "approve") {
			need("approval_wait");
			if (!approvable(d)) throw new Http(409, { code: "not_ready" });
			await guarded(db, d, { status: "pay_wait", stage_at: new Date().toISOString(), approved_by: user.by, count_with: null, nudged_at: null, ask_cancel: false, extended: false } as Partial<PageRow>);
			// Stock counted earlier is held from approval too: 30 minutes to pay, plus slack.
			await holdFor(db, d, 35);
			await say(db, d.psid, SAY.my.approved);
			await notice(`👍 Approved (${user.by}) · ${who(d)}${money(await totalOf(db, d))}`);
			await logEvent(db, d.psid, "approved", { draft_id: d.id });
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

// /stock: every counted thing as a button; a tap asks how many are left.
async function stockList(db: Db, chat: string) {
	const [{ data: shared }, { data: dishes }, left] = await Promise.all([
		db.from("shared_items").select("id, name_burmese").order("name_burmese"),
		db.from("menu_items").select("id, name_burmese, menu_item_shared_items(shared_item_id)").eq("requires_stock_check", true).is("archived_at", null).order("name_burmese"),
		rpc<StockRow[]>(db, "stock_left", { p_draft: null }),
	]);
	const count = (kind: string, id: string) => left.find((r) => r.kind === kind && r.source_id === id)?.left ?? "?";
	const buttons = [
		...(shared ?? []).map((s) => ({ text: `${s.name_burmese} · ${count("shared", s.id)}`, callback_data: `k:s:${s.id}` })),
		// deno-lint-ignore no-explicit-any
		...((dishes ?? []) as any[]).filter((m) => !m.menu_item_shared_items?.length).map((m) => ({ text: `${m.name_burmese} · ${count("dish", m.id)}`, callback_data: `k:d:${m.id}` })),
	];
	const rows = buttons.reduce<(typeof buttons)[]>((r, b, i) => (i % 2 ? r[r.length - 1].push(b) : r.push([b]), r), []);
	return tg("sendMessage", { chat_id: chat, text: buttons.length ? "Stock counts (? = not counted). Tap one to set it." : "Nothing is set up for stock checks.", reply_markup: { inline_keyboard: rows } });
}

// Page mode: no Gemini. The button on the first message, once more, then a person.
async function pageMode(db: Db, ev: BotEvent, ctx: Ctx, picture: string | null) {
	const { data: sent } = await db.from("bot_events").select("created_at").eq("psid", ev.psid).eq("kind", "page_button").gte("created_at", new Date(Date.now() - 12 * 3600_000).toISOString());
	const plan = buttonPlan((sent ?? []).map((s) => ({ at: s.created_at })), new Date());
	if (plan === "quiet") return act(db, ev, ctx, handover(ctx, "typed instead of using the order page"));
	const token = newToken();
	const { error } = await db.from("order_page_links").insert({ token, psid: ev.psid, expires_at: new Date(Date.now() + 12 * 3600_000).toISOString() });
	if (error) throw error;
	const text = plan === "first" ? SAY.my.pageFirst : SAY.my.pageSecond;
	const url = `${env("ORDER_PAGE_URL") || "http://localhost:5173"}/o/${token}`;
	// The first greeting carries the promo picture when one is on; if the card fails, the plain greeting still goes.
	const card = plan === "first" && picture ? await sendCard(ev.psid, `${env("SUPABASE_URL")}/storage/v1/object/public/order-page/${picture}`, text, SAY.my.pageButton, url) : null;
	const mid = card ?? (await sendButton(ev.psid, text, SAY.my.pageButton, url));
	if (mid) await db.from("bot_messages").insert({ psid: ev.psid, role: "bot", mid, text });
	return logEvent(db, ev.psid, "page_button");
}
