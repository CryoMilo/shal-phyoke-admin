// What each bot says (docs/overhaul/2026-12-15-telegram-alerts-design.md). Pure: no Deno or network, so vitest tests it.
// Latte = Bolt (a delivery with a ride link), Cocoa = in-house delivery, Mint = money, Wobble = trouble.

export type Bot = "latte" | "cocoa" | "mint" | "wobble";
export type Outgoing = { bot: Bot; chat: "admin" | "staff"; text: string; photo?: string; button?: { text: string; url: string } };
type Row = Record<string, unknown>;

const esc = (v: unknown) =>
	String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const no = (o: Row) => `#${String(o.order_number ?? "").split("-").pop()}`;
const baht = (v: unknown) => {
	const n = Number(v ?? 0);
	return `฿${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const dayName = (d: unknown) =>
	new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${d}T00:00:00Z`));
const method = (m: unknown) => (m === "qr" ? "QR" : "Cash");
// Who the order is for: the customer's name, or the order number when there isn't one.
const who = (o: Row) => (o.customer_name ? esc(o.customer_name) : no(o));
const addr = (o: Row, tail = "") => (o.delivery_address ? `လိပ်စာ - ${esc(o.delivery_address)}${tail}` : null);
// Lines are spaced like Damian's messages: a blank line between each.
const lines = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join("\n\n");

// Voices (from Damian's own lines, 2026-12-16):
// Latte: excited and quick: "…ပြီ! 🛵", short clipped clauses, money as "฿68 ဘတ်".
// Cocoa: warm and polite to the team: the customer's name, "နော်", "ပါနော်", "ခင်ဗျ", "✌️".
// Mint: a steady report to the owners: "ဘော့စ်", "Order နံပါတ်", money as "฿118 ဘတ်", who did it.
// Wobble: talks to itself when worried: "ဟဲ့", "…", relief with "တော်ပါသေးရဲ့".
export const buildMessages = (event: { kind: string; extra: Row }, order: Row | null, photoUrl?: string | null): Outgoing[] => {
	const o = order ?? {};
	const x = event.extra ?? {};
	const bolt = Boolean(o.ride_link);
	const button = bolt ? { text: "Bolt link", url: String(o.ride_link) } : undefined;
	const photo = photoUrl ? { photo: photoUrl } : {};
	const admin = (bot: Bot, text: string, more: Partial<Outgoing> = {}): Outgoing[] => [{ bot, chat: "admin", text, ...more }];

	switch (event.kind) {
		case "ride_link": {
			const text =
				x.change === "removed"
					? lines("Rider ဖျက်လိုက်ပြီ! 🛵", `${who(o)} အတွက် ခေါ်ထားတဲ့ ဆိုင်ကယ် မလာတော့ဘူး`)
					: lines(
							x.change === "updated" ? "Rider ပြောင်းလိုက်ပြီ! 🛵" : "Rider ခေါ်ပြီးပြီ! 🛵",
							`${who(o)} အတွက် ${x.change === "updated" ? "ဆိုင်ကယ်အသစ်ခေါ်ထား" : "ဆိုင်ကယ်ခေါ်ထား"}`,
							addr(o),
							`${baht(o.ride_cost)} ဘတ်ရှင်းပေးရန်`,
						);
			const more = x.change === "removed" ? {} : { button };
			return [
				{ bot: "latte", chat: "admin", text, ...more },
				{ bot: "latte", chat: "staff", text, ...more },
			];
		}
		case "ready":
			return bolt
				? admin("latte", lines("အသင့်ဖြစ်ပြီ! 🛵", `${who(o)} ရဲ့ order၊ Rider လာရင် ပေးလိုက်ရုံပဲ`))
				: admin("cocoa", lines(`${who(o)} ရဲ့ order ပို့ဖို့ အသင့်ဖြစ်ပါပြီ နော်ခင်ဗျ ✌️`, addr(o, " ပါနော်")));
		case "out":
			// In-house: the delivered photo is enough (Damian: one order shouldn't ping three times).
			return bolt ? admin("latte", lines("ထွက်သွားပြီ! 🛵", `${who(o)} ရဲ့ order Rider နဲ့ ပါသွားပြီ`), { button }) : [];
		case "proof":
			return bolt
				? admin("latte", lines("အပ်ပြီးပြီ! 🛵", `${who(o)} ရဲ့ order Rider လက်ထဲ ရောက်သွားပြီ`), photo)
				: admin(
						"cocoa",
						lines(
							`${who(o)} အော်ဒါ အောက်မှာထားခဲ့ပါပြီလေနော်`,
							o.delivered_by_name && `ပို့သူ - ${esc(o.delivered_by_name)} ပါနော်`,
							"Deli ခလေးရှင်းပေးလိုက်ပါဦး နော်",
						),
						photo,
					);
		case "refund":
			return admin(
				"mint",
				lines(
					`Order နံပါတ် ${no(o)} ကိုငွေပြန်အမ်းလိုက်ရပါတယ် ဘော့စ်`,
					`${baht(o.total_amount)} ဘတ် ကို ${method(o.payment_method)} နဲ့ပါ ဘော့စ်`,
					`အကြောင်းပြချက် - ${esc(o.cancel_reason)}`,
					`${esc(o.cancelled_by_name)} က refund ကို စစ်ဆေးအတည်ပြုပေးထားပါတယ် ဘော့စ်`,
				),
				photo,
			);
		case "payment":
			return admin(
				"mint",
				lines(`${no(o)} ကို staff ထဲက တစ်ယောက်`, `${method(x.from)} → ${method(x.to)} ပြောင်းသွားတယ် ဘော့စ်`, "ပြောင်းသွားတဲ့ ဆရာသမား", esc(x.by)),
			);
		case "late":
			return admin(
				"wobble",
				lines(`ဟဲ့… ${who(o)} ရဲ့ order (${no(o)}) မှာထားတာ မိနစ် 40 ကျော်ပြီ`, "မထွက်ရသေးဘူး… တစ်ယောက်ယောက် ကြည့်ပေးကြပါဦး"),
			);
		case "printer_down":
			return admin(
				"wobble",
				lines("ဟဲ့ Printer ကအလုပ်မလုပ်တော့ဘူးလား", `လက်မှတ် ${Number(x.waiting)} စောင် 2 မိနစ်ကျော် စောင့်နေရပြီ… တစ်ယောက်ယောက် ကြည့်ပေးကြပါဦး`),
			);
		case "printer_back":
			return admin("wobble", lines("ဟဲ့ Printer ကအလုပ်လုပ်ရဲ့လား", "အော်…လုပ်တယ်၊ တော်ပါသေးရဲ့"));
		case "day_report":
			return admin(
				"mint",
				lines(
					`ဒီနေ့ ${dayName(x.day)} စာရင်း တင်ပြပါတယ် ဘော့စ်`,
					[
						`ရောင်းရငွေ ${baht(x.sales)} ဘတ်`,
						`Cash ${baht(x.cash)} · QR ${baht(x.qr)}`,
						`ပြန်အမ်း ${baht(x.refunds)} (${Number(x.refund_count)} ခု)`,
						`ပို့ဆောင် ${Number(x.deliveries)} ခု`,
						`အသုံးစရိတ် ${baht(x.expenses)}`,
					].join("\n"),
					"ဒီနေ့လည်း အေးအေးဆေးဆေး ပြီးပါပြီ ဘော့စ်",
				),
			);
		case "scheduled": {
			// From public.telegram_scheduled: sent as written (escaped), only from a known bot to a known group.
			const bot = x.bot as Bot;
			const ok = ["latte", "cocoa", "mint", "wobble"].includes(bot) && (x.chat === "admin" || x.chat === "staff") && x.text;
			return ok ? [{ bot, chat: x.chat as "admin" | "staff", text: esc(x.text) }] : [];
		}
		default:
			return [];
	}
};

// Telegram's URLs carry the bot token (…/bot<token>/sendMessage); a fetch error can quote the URL, so logs get this instead.
export const redact = (e: unknown) => String(e).replace(/bot[^/\s]+\//g, "bot<redacted>/");

// The function reads storage as the service role: only ever a file directly in this order's folder.
export const ownPhoto = (orderId: unknown, path: unknown) =>
	typeof path === "string" && path.startsWith(`${orderId}/`) && /^[^/]+\/[^/]+$/.test(path) && !path.includes("..");
