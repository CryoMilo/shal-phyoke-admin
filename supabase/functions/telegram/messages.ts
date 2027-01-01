// What each bot says (docs/overhaul/2026-12-15-telegram-alerts-design.md). Pure: no Deno or network, so vitest tests it.
// Latte = Bolt (a delivery with a ride link), Cocoa = in-house delivery, Mint = money, Wobble = trouble.
// The wording lives in templates.ts (editable in Settings); this file picks the message and fills its blanks.
import { dateMy } from "../../../src/utils/closedDays.js";
import { BOLD_LINE, type Bot, type Chat, type TelegramSettings, groupOf, isOn, render, template, textFor, unknownBlanks } from "./templates.ts";

export type { Bot };
export type Outgoing = { bot: Bot; chat: Chat; text: string; photo?: string; button?: { text: string; url: string } };
type Row = Record<string, unknown>;

const esc = (v: unknown) =>
	String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const bold = (escaped: string) => escaped.replace(BOLD_LINE, "<b>$1</b>");
const no = (o: Row) => `#${String(o.order_number ?? "").split("-").pop()}`;
const baht = (v: unknown) => {
	const n = Number(v ?? 0);
	return `฿${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
// Money that can go either way: +฿30, -฿50, ฿0.
const signed = (v: unknown) => {
	const n = Number(v ?? 0);
	return n > 0 ? `+${baht(n)}` : n < 0 ? `-${baht(-n)}` : baht(0);
};
const date = (d: unknown, opts: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(`${d}T00:00:00Z`));
const dayName = (d: unknown) => date(d, { day: "numeric", month: "short" });
const clock = (t: unknown) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }).format(new Date(str(t)));
const method = (m: unknown) => (m === "qr" ? "QR" : "Cash");
const str = (v: unknown) => (v == null ? "" : String(v));
// Who the order is for: the customer's name, or the order number when there isn't one.
const who = (o: Row) => str(o.customer_name) || no(o);
const SESSIONS: Record<string, string> = { Morning: "မနက်ပိုင်း", Evening: "ညနေပိုင်း" };

// "Drumsticks - 11 (App 3)": the app's number only when it doesn't match what staff wrote (ran out or not made = 0).
type Line = { name: string; state: "out" | "left" | "none"; amount: string | null; unit: string; app: number | null };
const closingLine = (l: Line) => {
	const same = l.app == null || (l.state === "left" ? l.amount != null && Number(l.amount) === l.app : l.app === 0);
	return `${l.name}${l.amount ? ` - ${l.amount}${l.unit ? ` ${l.unit}` : ""}` : ""}${same ? "" : ` (App ${l.app})`}`;
};

// Which template an event uses, and its blanks. Values are raw: the whole message is escaped once filled.
const pick = (kind: string, o: Row, x: Row): { key: string; values: Record<string, string> } | null => {
	const bolt = Boolean(o.ride_link);
	const order = { customer: who(o), address: str(o.delivery_address), order_no: no(o) };
	switch (kind) {
		case "ride_link":
			return { key: `ride_${x.change === "removed" ? "removed" : x.change === "updated" ? "updated" : "added"}`, values: { ...order, fee: baht(o.ride_cost) } };
		case "ready":
			return { key: bolt ? "bolt_ready" : "home_ready", values: order };
		case "out":
			// In-house: the delivered photo is enough (Damian: one order shouldn't ping three times).
			return bolt ? { key: "bolt_out", values: order } : null;
		case "proof":
			return { key: bolt ? "bolt_proof" : "home_proof", values: { ...order, driver: str(o.delivered_by_name) } };
		case "refund":
			return {
				key: "refund",
				values: { ...order, amount: baht(o.total_amount), method: method(o.payment_method), reason: str(o.cancel_reason), by: str(o.cancelled_by_name) },
			};
		case "payment":
			return { key: "payment", values: { ...order, from: method(x.from), to: method(x.to), by: str(x.by) } };
		case "late":
		case "late_nudge":
			return { key: kind, values: { ...order, minutes: str(x.minutes ?? (kind === "late" ? 40 : 60)) } };
		case "printer_down":
			return { key: kind, values: { waiting: str(Number(x.waiting)), minutes: str(x.minutes ?? 2) } };
		case "printer_back":
			return { key: kind, values: {} };
		case "cash_gap": {
			const drawer = x.drawer_counted != null;
			return {
				key: kind,
				values: {
					session: SESSIONS[str(x.session)] ?? str(x.session),
					drawer_counted: drawer ? baht(x.drawer_counted) : "",
					drawer_expected: drawer ? baht(x.drawer_expected) : "",
					drawer_gap: drawer ? signed(Number(x.drawer_counted) - Number(x.drawer_expected)) : "",
					bag_counted: baht(x.bag_counted),
					bag_target: baht(x.bag_target),
					bag_gap: signed(Number(x.bag_counted) - Number(x.bag_target)),
					by: str(x.by),
				},
			};
		}
		case "bag_low":
			return { key: kind, values: { small_notes: baht(x.small_notes), level: baht(x.level), by: str(x.by) } };
		case "day_report": {
			const bolt = Number(x.bolt_count ?? 0) > 0;
			const home = Number(x.home_count ?? 0) > 0;
			const when = (on: boolean, v: string) => (on ? v : "");
			return {
				key: kind,
				values: {
					day: dayName(x.day),
					sales: baht(x.sales),
					cash: baht(x.cash),
					qr: baht(x.qr),
					refunds: baht(x.refunds),
					refund_count: str(Number(x.refund_count ?? 0)),
					deliveries: str(Number(x.deliveries ?? 0)),
					expenses: baht(x.expenses),
					bolt_count: when(bolt, str(x.bolt_count)),
					bolt_fees: when(bolt, baht(x.bolt_fees)),
					bolt_rides: when(bolt, baht(x.bolt_rides)),
					bolt_net: when(bolt, signed(Number(x.bolt_fees) - Number(x.bolt_rides))),
					home_count: when(home, str(x.home_count)),
					home_trips: when(home, str(Number(x.home_trips ?? 0))),
					home_fees: when(home, baht(x.home_fees)),
					home_paid: when(home, baht(x.home_paid)),
					home_net: when(home, signed(Number(x.home_fees) - Number(x.home_paid))),
					missed: Number(x.missed ?? 0) > 0 ? str(x.missed) : "",
				},
			};
		}
		case "weekly": {
			const prev = Number(x.prev_sales ?? 0);
			const change = prev > 0 ? Math.round(((Number(x.sales) - prev) / prev) * 100) : null;
			const top = Array.isArray(x.top) ? (x.top as Row[]) : [];
			return {
				key: kind,
				values: {
					week: `${dayName(x.from)} – ${dayName(x.to)}`,
					sales: baht(x.sales),
					sales_change: change == null ? "–" : `${change > 0 ? "+" : ""}${change}%`,
					orders: str(Number(x.orders ?? 0)),
					deliveries: str(Number(x.deliveries ?? 0)),
					refunds: baht(x.refunds),
					bolt_net: signed(x.bolt_net),
					home_net: signed(x.home_net),
					busiest_day: x.busiest_day ? `${date(x.busiest_day, { weekday: "short", day: "numeric", month: "short" })} (${baht(x.busiest_sales)})` : "",
					top_dishes: top.map((t, i) => `${i + 1}. ${str(t.name)} ×${Number(t.qty)}`).join("\n"),
				},
			};
		}
		case "closing_stock": {
			const part = (state: Line["state"]) => {
				const names = ((x.lines ?? []) as Line[]).filter((l) => l.state === state).map(closingLine);
				return { [state]: names.join("\n"), [`${state}_count`]: names.length ? str(names.length) : "" };
			};
			const left = part("left");
			return { key: left.left ? "closing_stock" : "closing_stock_none", values: { day: dayName(x.day), by: str(x.by), ...left, ...part("out"), ...part("none") } };
		}
		case "buy_emergency":
			return { key: kind, values: { items: ((x.lines ?? []) as Row[]).map((l) => `${str(l.name)} - ${`${Number(l.qty)} ${str(l.unit)}`}`).join("\n"), by: str(x.by) } };
		case "buy_ready":
			return { key: kind, values: { vendor: str(x.vendor), people: str(x.people), items: str(x.items) } };
		case "buy_missing": {
			// The heading travels with its list, so a part with nothing in it leaves no heading behind.
			const part = (head: string, on: (l: Row) => boolean, line: (l: Row) => string) => {
				const rows = ((x.lines ?? []) as Row[]).filter(on).map(line);
				return rows.length ? [head, ...rows].join("\n") : "";
			};
			const amount = (l: Row, n: unknown) => `${Number(n)} ${str(l.unit)}`;
			return {
				key: kind,
				values: {
					vendor: str(x.vendor),
					missing: part("မရောက်တာ", (l) => Number(l.came) === 0, (l) => `${str(l.name)} - ${amount(l, l.ordered)}`),
					short: part("လျော့နေတာ", (l) => Number(l.came) > 0, (l) => `${str(l.name)} - ${amount(l, l.ordered)} မှာထား၊ ${amount(l, l.came)}ပဲ ရောက်`),
					by: str(x.by),
				},
			};
		}
		case "buy_closed":
			return { key: kind, values: { orders: ((x.lines ?? []) as Row[]).map((l) => `${str(l.vendor)} - ${dateMy(str(l.on))}`).join("\n") } };
		case "buy_count":
			return { key: kind, values: { vendor: str(x.vendor), when: x.count_by ? `${clock(x.count_by)} မတိုင်ခင်` : "အခု" } };
		case "buy_emergency_open":
			return { key: kind, values: { items: str(x.items) } };
		default:
			return null;
	}
};

const BOTS: Bot[] = ["latte", "cocoa", "mint", "wobble"];

export const buildMessages = (
	event: { kind: string; extra: Row },
	order: Row | null,
	photoUrl?: string | null,
	settings: TelegramSettings = {},
): Outgoing[] => {
	const o = order ?? {};
	const x = event.extra ?? {};

	if (event.kind === "scheduled" || event.kind === "test") {
		// A test from Settings: a template's draft with its samples, or a scheduled message's text; always to Admins.
		const tpl = event.kind === "test" && x.key ? template(str(x.key)) : null;
		const bot = (tpl ? groupOf(tpl.key)!.bot : x.bot) as Bot;
		const chat = event.kind === "test" ? "admin" : x.chat;
		const raw = str(x.text);
		if (!BOTS.includes(bot) || (chat !== "admin" && chat !== "staff") || !raw.trim()) return [];
		if (tpl && unknownBlanks(raw, tpl.blanks).length) return [];
		const body = tpl ? bold(esc(render(raw, tpl.sample))) : esc(raw);
		if (event.kind === "scheduled") return [{ bot, chat, text: body }];
		const button = tpl && ["ride_added", "ride_updated", "bolt_out"].includes(tpl.key) ? { button: { text: "Bolt link", url: "https://bolt.eu" } } : {};
		return [{ bot, chat: "admin", text: `🧪 Test\n\n${body}`, ...button }];
	}

	const p = pick(event.kind, o, x);
	if (!p || !isOn(p.key, settings)) return [];
	const g = groupOf(p.key)!;
	const text = bold(esc(render(textFor(p.key, settings), p.values)));
	const more: Partial<Outgoing> = {};
	if (o.ride_link && ["ride_added", "ride_updated", "bolt_out"].includes(p.key)) more.button = { text: "Bolt link", url: String(o.ride_link) };
	if (photoUrl && ["bolt_proof", "home_proof", "refund"].includes(p.key)) more.photo = photoUrl;
	return g.chats.map((chat) => ({ bot: g.bot, chat, text, ...more }));
};

// Telegram's URLs carry the bot token (…/bot<token>/sendMessage); a fetch error can quote the URL, so logs get this instead.
export const redact = (e: unknown) => String(e).replace(/bot[^/\s]+\//g, "bot<redacted>/");

// The function reads storage as the service role: only ever a file directly in this order's folder.
export const ownPhoto = (orderId: unknown, path: unknown) =>
	typeof path === "string" && path.startsWith(`${orderId}/`) && /^[^/]+\/[^/]+$/.test(path) && !path.includes("..");
