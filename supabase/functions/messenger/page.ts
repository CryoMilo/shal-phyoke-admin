// The order page's pure parts (design: docs/overhaul/2026-12-21-order-page-design.md). index.ts wires them to the
// database, Telegram and Messenger. Prices here are for display only: the database (quote_lines) is the authority.
import type { Item } from "./flow.ts";
import { closedNow } from "../../../src/utils/closedDays.js";
import { hoursOf, isAnswering } from "../../../src/utils/pillowHours.js";

export type PageLine = {
	menu_item_id: string;
	quantity: number;
	note?: string | null;
	extras?: { menu_item_id: string; quantity: number }[];
	choices?: { step_id: string; menu_item_id: string }[];
};
type Opt = { id: string; name_burmese: string; price: number | string; available?: boolean };
type Step = { id: string; label: string; min: number; max: number; options: Opt[] };
export type MenuItem = {
	id: string;
	name_burmese: string;
	name_english: string | null;
	price: number | string;
	is_active: boolean;
	requires_stock_check?: boolean | null;
	extras: Opt[];
	steps: Step[];
};
export type PageItem = Item & { choices?: PageLine["choices"] };
export type Source = { kind: "dish" | "shared"; source_id: string; uses: number; name: string };
export type StockRow = { kind: string; source_id: string; left: number; state: "ok" | "out" | "cooking" | "done" };
// Safe to sell first: sold of the safe number so far (stock_safe).
export type SafeRow = { kind: string; source_id: string; safe: number; sold: number };
// used: which cart lines need it, for the POS count bar (2026-12-23): a dish itself, a set's part, or an add-on.
export type Use = { as: "dish" | "set" | "addon"; line: string; qty: number; each: number };
export type Ask = { kind: "dish" | "shared"; source_id: string; name: string; need: number; parts: string; used: Use[]; numbers: number[] };

export class PageError extends Error {
	constructor(public code: string, public index?: number) {
		super(code);
	}
}

const MAX_QTY = 20;

// The page's cart as Pillow draft items, in the shape write_order_lines reads.
export function toItems(lines: PageLine[], menu: MenuItem[]): PageItem[] {
	if (!Array.isArray(lines) || lines.length === 0 || lines.length > 30) throw new PageError("empty");
	const byId = new Map(menu.map((m) => [m.id, m]));
	return lines.map((l, i) => {
		const m = byId.get(l?.menu_item_id);
		const qty = Number(l?.quantity);
		if (!m || !m.is_active || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new PageError("bad_line", i);
		const extras = (l.extras ?? []).map((e) => {
			const x = m.extras.find((o) => o.id === e?.menu_item_id);
			const n = Number(e?.quantity);
			if (!x || !Number.isInteger(n) || n < 1 || n > 9) throw new PageError("bad_line", i);
			return { menu_item_id: x.id, quantity: n };
		});
		const choices = (l.choices ?? []).map((c) => {
			const st = m.steps.find((s) => s.id === c?.step_id);
			const o = st?.options.find((op) => op.id === c?.menu_item_id);
			if (!st || !o || o.available === false) throw new PageError("bad_line", i);
			return { step_id: st.id, menu_item_id: o.id };
		});
		for (const st of m.steps) {
			const n = choices.filter((c) => c.step_id === st.id).length;
			if (n < st.min || n > st.max) throw new PageError("bad_line", i);
		}
		const extraPrice = extras.reduce((s, e) => s + Number(m.extras.find((o) => o.id === e.menu_item_id)!.price) * e.quantity, 0);
		const pickPrice = choices.reduce((s, c) => s + Number(m.steps.find((st) => st.id === c.step_id)!.options.find((o) => o.id === c.menu_item_id)!.price), 0);
		const note = typeof l.note === "string" ? l.note.trim().slice(0, 200) : "";
		return {
			menu_item_id: m.id,
			name: m.name_burmese,
			english: m.name_english,
			quantity: qty,
			price: Number(m.price) + extraPrice + pickPrice,
			note: note || null,
			stock_check: !!m.requires_stock_check,
			...(extras.length ? { extras } : {}),
			...(choices.length ? { choices } : {}),
		} as PageItem;
	});
}

// Every menu item a line uses, with how many: the dish, its extras (per dish) and its combo picks.
const uses = (it: PageItem) => [
	{ id: it.menu_item_id, qty: it.quantity, as: "dish" as const },
	...(it.extras ?? []).map((e) => ({ id: e.menu_item_id, qty: e.quantity * it.quantity, as: "addon" as const })),
	...(it.choices ?? []).map((c) => ({ id: c.menu_item_id, qty: it.quantity, as: "set" as const })),
];
const key = (s: { kind: string; source_id: string }) => `${s.kind}:${s.source_id}`;

// The stock questions for this cart: one per source whose count is unknown, for lines that need a check.
// One with a safe number is asked about only when this cart would pass it (Damian, 2026-12-27).
export function asks(items: PageItem[], sources: Record<string, Source[]>, left: StockRow[], safe: SafeRow[] = []): Ask[] {
	const known = new Set(left.map(key));
	const room = new Map(safe.map((r) => [key(r), r.safe - r.sold]));
	const out = new Map<string, Ask & { bits: string[] }>();

	for (const it of items) {
		for (const u of uses(it)) {
			for (const s of sources[u.id] ?? []) {
				if (known.has(key(s))) continue;
				const a = out.get(key(s)) ?? { kind: s.kind, source_id: s.source_id, name: s.name, need: 0, parts: "", used: [], numbers: [], bits: [] };
				a.need += u.qty * s.uses;
				const name = u.id === it.menu_item_id ? it.name : `${it.name} +`;
				a.bits.push(s.uses > 1 ? `${u.qty} ${name} ×${s.uses}` : `${u.qty} ${name}`);
				a.used.push({ as: u.as, line: it.name, qty: u.qty, each: s.uses });
				out.set(key(s), a);
			}
		}
	}
	return [...out.values()].filter((a) => a.need > (room.get(key(a)) ?? 0)).map(({ bits, ...a }) => ({ ...a, parts: bits.join(", "), numbers: Array.from({ length: Math.min(a.need - 1, 6) }, (_, i) => i + 1) }));
}

export type StoredAsk = Ask & { message_id: number | null; answer: null | "yes" | number | "dropped" };

// Pause app orders (Settings › Pillow): until its end time, or until turned off (until: null). Same rule as logic.js.
export const pausedNow = (menu: { pause?: { until?: string | null } | null }, now = new Date()) =>
	!!menu.pause && (!menu.pause.until || Date.parse(menu.pause.until) > now.getTime());

// A new order only while Pillow is on, within its hours and not paused: the same rule the page shows (logic.js isOpen).
export const takingOrders = (menu: { pillow_on?: boolean; hours?: unknown; closed?: { from: string; reopen: string } | null; pause?: { until?: string | null } | null }, now = new Date()) =>
	menu.pillow_on !== false && !closedNow(menu, now) && isAnswering(now, hoursOf({ hours: menu.hours ?? undefined })) && !pausedNow(menu, now);

// The 2-order cap (Damian, 2026-12-21, updated 2026-12-22): a new order waits while an earlier one is anywhere
// before Paid, and never makes a third unfinished one. Only the cart being built is edited in place; a sent request
// is locked once sent.
export const editingOrder = (d: { source?: string | null; status: string } | null) => d?.source === "page" && d.status === "collecting";
type CapRow = { status: string; order_status: string | null; delivered_at: string | null };
const BEFORE_PAID = ["approval_wait", "pay_wait", "slip_wait"];
const unfinished = (r: CapRow) =>
	BEFORE_PAID.includes(r.status) || (r.status === "placed" && !r.delivered_at && !["completed", "cancelled"].includes(r.order_status ?? ""));
// Signed links kept by path: a new link each time makes the phone download the same QR picture again.
export function keptLinks(ms: number, now: () => number = Date.now) {
	const kept = new Map<string, { url: string; until: number }>();
	return async (path: string, sign: () => Promise<string | null>) => {
		const old = kept.get(path);
		if (old && now() < old.until) return old.url;
		const url = await sign();
		if (url) kept.set(path, { url, until: now() + ms });
		return url;
	};
}

export const cartBlock = (rows: CapRow[]): null | "first_waiting" | "two_open" =>
	rows.some((r) => BEFORE_PAID.includes(r.status)) ? "first_waiting" : rows.filter(unfinished).length >= 2 ? "two_open" : null;

// The request clock (spec: the shop clock, the staff speaker, the 30 minutes to pay). Run once a minute per request.
export type ClockAction = "sound" | "nudge" | "ask_cancel" | "timeout" | "expire";
export type ClockDraft = {
	status: string;
	stage_at: string | null;
	count_at: string | null;
	counting: boolean;
	sounded: number;
	nudged_at: string | null;
	ask_cancel: boolean;
};
const MIN = 60_000;
// The shop's clock times (Settings › Pillow): nudge admins every `nudge` minutes, ask the customer at `ask`;
// the request is cancelled 5 minutes after asking, as the page's "wait 5 more minutes" says.
export type Clock = { nudge?: number; ask?: number };
export function clockActions(d: ClockDraft, now: Date, clock: Clock = {}): ClockAction[] {
	if (!d.stage_at) return [];
	const nudge = clock.nudge ?? 2;
	const ask = clock.ask ?? 10;
	const inStage = now.getTime() - Date.parse(d.stage_at);
	if (d.status === "pay_wait") return inStage >= 30 * MIN ? ["expire"] : [];
	if (d.status !== "approval_wait" && d.status !== "slip_wait") return [];
	if (inStage >= (ask + 5) * MIN) return ["timeout"];
	const out: ClockAction[] = [];
	if (d.status === "approval_wait" && d.counting && d.count_at) {
		// One announcement when the count starts and one each minute, 3 in all. The card stays until answered.
		const due = Math.floor((now.getTime() - Date.parse(d.count_at)) / MIN) + 1;
		if (d.sounded < Math.min(due, 3)) out.push("sound");
	}
	if (inStage >= nudge * MIN && now.getTime() - Date.parse(d.nudged_at ?? d.stage_at) >= nudge * MIN) out.push("nudge");
	if (inStage >= ask * MIN && !d.ask_cancel) out.push("ask_cancel");
	return out;
}

// Approve is on once every count is in, stock isn't short, and the fee is set (or pickup, or a nearby place).
// Sent again after a stock check with the details it had: pickup again, or delivery to the same address whose fee
// is already set, so the shop is not asked for the fee (or a phone) again (mockup section 4, 2026-12-24).
export const samePlace = (d: { fulfilment: string | null; address: string | null; fee_done: boolean | null }, fulfilment: string, address: string | null) =>
	d.fulfilment === fulfilment && (fulfilment === "pickup" || (d.fee_done === true && !!address && d.address === address));

// Only the stock count puts a sent request back in the cart, so a cart with a fulfilment was sent before. Its name is
// kept: an admin may be matching it to an old customer (Damian, 2026-12-24).
export const sentName = (d: { status: string; fulfilment: string | null; messenger_name: string | null }) => (d.status === "collecting" && d.fulfilment ? d.messenger_name : null);

// The matches already listed stay once an admin decided, or while the address is the same; a new address looks again.
export const keepsMatches = (d: { matches?: string[] | null; match_done?: boolean | null; address: string | null }, address: string | null) =>
	(d.matches ?? []).length > 0 && (d.match_done === true || d.address === address);

// An old customer this chat may be, waiting for an admin's Link or New customer (2026-12-24).
export const matchOpen = (d: { matches?: string[] | null; match_done?: boolean | null }) => (d.matches ?? []).length > 0 && d.match_done === false;

export const approvable = (d: { asks: StoredAsk[]; fulfilment: string | null; fee_done: boolean | null; stock_done: boolean | null; matches?: string[] | null; match_done?: boolean | null }) =>
	!(d.asks ?? []).some((a) => a.answer === null) && d.stock_done !== false && (d.fulfilment === "pickup" || d.fee_done === true) && !matchOpen(d);

// How much of each source a cart uses (what a request holds).
export function sourceNeeds(items: PageItem[], sources: Record<string, Source[]>): { kind: string; source_id: string; qty: number }[] {
	const out = new Map<string, { kind: string; source_id: string; qty: number }>();
	for (const it of items) for (const u of uses(it)) for (const s of sources[u.id] ?? []) {
		const n = out.get(key(s)) ?? { kind: s.kind, source_id: s.source_id, qty: 0 };
		n.qty += u.qty * s.uses;
		out.set(key(s), n);
	}
	return [...out.values()];
}

// Lines that want more than is left, in cart order, with the most each can still have.
export function overCount(items: PageItem[], sources: Record<string, Source[]>, left: StockRow[]): { index: number; max: number }[] {
	// A cooking item is taken from the batch to come: nothing is over until that batch is counted.
	const remaining = new Map(left.filter((r) => r.state !== "cooking").map((r) => [key(r), r.left]));
	const out: { index: number; max: number }[] = [];
	items.forEach((it, index) => {
		let max = it.quantity;
		for (const u of uses(it)) {
			for (const s of sources[u.id] ?? []) {
				const r = remaining.get(key(s));
				if (r === undefined) continue;
				const perDish = (u.qty / it.quantity) * s.uses;
				max = Math.min(max, Math.floor(r / perDish));
			}
		}
		for (const u of uses(it)) for (const s of sources[u.id] ?? []) {
			const r = remaining.get(key(s));
			if (r !== undefined) remaining.set(key(s), r - (u.qty / it.quantity) * s.uses * max);
		}
		if (max < it.quantity) out.push({ index, max });
	});
	return out;
}

// Dishes of this order switched off since it was sent (the rule of order_page_menu): the lines using them, and what Approve says.
export type DishRow = { id: string; name_burmese: string; is_active: boolean | null; archived_at: string | null; menu_item_shared_items: { shared_items: { in_stock: boolean } | null }[] };
export function switchedOff(items: PageItem[], rows: DishRow[]): { lines: number[]; dishes: { name: string; need: number; left: number; off: true }[] } {
	const on = new Set(rows.filter((r) => r.is_active && !r.archived_at && r.menu_item_shared_items.every((l) => l.shared_items?.in_stock !== false)).map((r) => r.id));
	const names = new Map(rows.map((r) => [r.id, r.name_burmese]));
	const lines = new Set<number>();
	const need = new Map<string, { name: string; need: number; left: number; off: true }>();
	items.forEach((it, i) => {
		for (const u of uses(it)) {
			if (on.has(u.id)) continue;
			lines.add(i);
			const d = need.get(u.id) ?? { name: names.get(u.id) ?? it.name, need: 0, left: 0, off: true as const };
			d.need += u.qty;
			need.set(u.id, d);
		}
	});
	return { lines: [...lines], dishes: [...need.values()] };
}

// The new batch is smaller than what was ordered from it: approved orders with no slip go back to the cart, newest
// approval first, until the rest fits. A slip, a paid order or a POS order is never touched, so some may stay missing.
export function batchShort(missing: number, drafts: { id: string; status: string; stage_at: string | null; need: number }[]): { back: string[]; missing: number } {
	const back: string[] = [];
	for (const d of drafts.filter((x) => x.status === "pay_wait" && x.need > 0).sort((a, b) => Date.parse(b.stage_at ?? "") - Date.parse(a.stage_at ?? ""))) {
		if (missing <= 0) break;
		back.push(d.id);
		missing -= d.need;
	}
	return { back, missing: Math.max(0, missing) };
}

// Where a page draft goes once a check answers. Pickup needs no fee.
export function pageStatus(d: { fulfilment: string | null; stock_done: boolean | null; fee_done: boolean | null }): "stock_wait" | "fee_wait" | "pay_wait" {
	if (d.stock_done !== true) return "stock_wait";
	if (d.fulfilment !== "pickup" && d.fee_done !== true) return "fee_wait";
	return "pay_wait";
}

// Page mode: the button on the first message, once more, then quiet for 12 hours.
// The second greeting waits 3 minutes: customers often send two or three messages at once (Damian, 2026-12-24).
export function buttonPlan(sent: { at: string }[], now: Date): "first" | "second" | "quiet" {
	const recent = sent.filter((s) => now.getTime() - new Date(s.at).getTime() < 12 * 3600_000);
	if (recent.length === 0) return "first";
	return recent.length === 1 && now.getTime() - new Date(recent[0].at).getTime() >= 3 * 60_000 ? "second" : "quiet";
}

// What a customer's message gets: a Thai message pings the admins only, at any hour (Damian, 2026-12-24).
// closed: a day set in Settings > Closed days. A normal Sunday stays silent.
export function customerPlan(c: { enabled: boolean; open: boolean; thai: boolean; closed?: boolean }): "greet" | "thai" | "closed" | "silent" {
	if (!c.enabled) return "silent";
	if (c.thai) return "thai";
	if (c.closed) return "closed";
	return c.open ? "greet" : "silent";
}

// The special request, as it lands in the POS General notes.
export function notesText(ticks: string[], usual: string[], text: string): string {
	const parts = [...ticks, ...usual, (text ?? "").trim()].map((s) => s.trim()).filter(Boolean);
	return [...new Set(parts)].join(" · ").slice(0, 300);
}


// 32 random characters for a page link.
export function newToken(): string {
	const a = new Uint8Array(24);
	crypto.getRandomValues(a);
	return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_");
}

// What a slip really is, from its first bytes. Only photos are kept: never an SVG or a page someone renamed.
export function slipType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "image/heic" | null {
	const at = (i: number, ...n: number[]) => n.every((x, k) => b[i + k] === x);
	if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
	if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
	if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
	if (at(4, 0x66, 0x74, 0x79, 0x70) && ["heic", "heix", "mif1", "msf1"].includes(String.fromCharCode(...b.slice(8, 12)))) return "image/heic";
	return null;
}

// The customer may ask the shop to look 3 minutes into a stage, then once every 3 minutes.
export const REMIND_MS = 3 * 60_000;
export const remindDue = (stageAt: string | null, remindedAt: string | null, now = new Date()) =>
	!!stageAt && now.getTime() - Date.parse(stageAt) >= REMIND_MS && (!remindedAt || now.getTime() - Date.parse(remindedAt) >= REMIND_MS);

// A nearby place and, if it has buildings, one of them; we deliver to the building, not a room (Damian, 2026-12-22).
export type Place = { place: string; fee: number; buildings?: string[] };
// The name typed on the order page (Meta gives no names for new customers): one line, at most 40 characters.
export function customerName(v: unknown): string | null {
	if (typeof v !== "string") return null;
	return v.trim().replace(/\s+/g, " ").slice(0, 40) || null;
}

export function nearbyAddress(places: Place[], name: unknown, building: unknown): { place: Place; address: string } | null {
	const place = places.find((p) => p.place === name);
	if (!place) return null;
	if (!place.buildings?.length) return { place, address: place.place };
	const b = place.buildings.find((x) => x === building);
	return b ? { place, address: `${place.place}, ${b}` } : null;
}

// The Admins ping for a new request (Damian, 2026-12-24): only the name until stock and fee are settled; then the
// details and an Approve button.
export function requestPing(
	d: { id: string; name: string; items: { name: string; quantity: number }[]; fulfilment: "delivery" | "pickup"; address: string | null; fee: number | null; total: number },
	ready: boolean,
	match: string | null = null,
): { text: string; buttons: { text: string; callback_data: string }[][] | null } {
	const head = `🆕 New request · ${d.name}`;
	// A possible old customer is settled in the POS first: no details, no Approve (mockup M3).
	if (match) return { text: `${head}\n🔗 Possible match · ${match}`, buttons: null };
	if (!ready) return { text: head, buttons: null };
	const way = d.fulfilment === "pickup" ? "Pickup" : `Delivery · ${d.address ?? ""} · ฿${d.fee ?? 0}`;
	const text = [head, ...d.items.map((i) => `${i.name} ×${i.quantity}`), way, `Total ฿${d.total}`].join("\n");
	return { text, buttons: [[{ text: "Approve", callback_data: `a:${d.id}` }]] };
}
