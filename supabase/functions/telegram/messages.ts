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
const time = () =>
	new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
const dayName = (d: unknown) =>
	new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${d}T00:00:00Z`));
const method = (m: unknown) => (m === "qr" ? "QR" : "ငွေသား");
const customer = (o: Row) =>
	[o.customer_name && `Customer - ${esc(o.customer_name)}`, o.delivery_address && `လိပ်စာ - ${esc(o.delivery_address)}`].filter(Boolean) as string[];
const lines = (...parts: (string | string[] | false | null | undefined)[]) => parts.flat().filter(Boolean).join("\n");

export const buildMessages = (event: { kind: string; extra: Row }, order: Row | null, photoUrl?: string | null): Outgoing[] => {
	const o = order ?? {};
	const x = event.extra ?? {};
	const bolt = Boolean(o.ride_link);
	const button = bolt ? { text: "Bolt link", url: String(o.ride_link) } : undefined;
	const admin = (bot: Bot, text: string, more: Partial<Outgoing> = {}): Outgoing[] => [{ bot, chat: "admin", text, ...more }];

	switch (event.kind) {
		case "ride_link": {
			const text =
				x.change === "removed"
					? `${no(o)} Rider ခေါ်ထားတာ ဖျက်လိုက်ပါပြီ`
					: lines(
							x.change === "updated" ? `Rider ပြောင်းထားပါတယ်! ${no(o)} အတွက် link အသစ်ပါ` : `Rider ခေါ်ပြီးပြီ! ${no(o)} အတွက် ကားလာနေပြီနော်`,
							customer(o),
							`fee - ${baht(o.ride_cost)}`,
						);
			const more = x.change === "removed" ? {} : { button };
			return [
				{ bot: "latte", chat: "admin", text, ...more },
				{ bot: "latte", chat: "staff", text, ...more },
			];
		}
		case "ready":
			return bolt
				? admin("latte", `${no(o)} အသင့်ဖြစ်ပြီ! Rider လာရင် ပေးလိုက်ရုံပဲ`)
				: admin("cocoa", lines(`${no(o)} ပို့ဖို့ အသင့်ဖြစ်ပါပြီ`, customer(o)));
		case "out":
			return bolt
				? admin("latte", `${no(o)} Rider နဲ့ ထွက်သွားပြီ!`, { button })
				: admin(
						"cocoa",
						lines(
							o.delivered_by_name
								? `${esc(o.delivered_by_name)} က ${no(o)} ကို ယူသွားပါပြီ။ ဂရုစိုက်ပြီး သွားနော်`
								: `${no(o)} ထွက်သွားပါပြီ။ ဂရုစိုက်ပြီး သွားနော်`,
							customer(o),
						),
					);
		case "proof":
			return bolt
				? admin("latte", `${no(o)} Rider ဆီ အပ်ပြီးပြီ! · ${time()}`, { photo: photoUrl ?? undefined })
				: admin("cocoa", [`${no(o)} ဝယ်သူဆီ ရောက်ပါပြီ`, o.delivered_by_name && esc(o.delivered_by_name), time()].filter(Boolean).join(" · "), {
						photo: photoUrl ?? undefined,
					});
		case "refund":
			return admin(
				"mint",
				lines(
					`${no(o)} ငွေပြန်အမ်းထားပါတယ်`,
					`${baht(o.total_amount)} · ${method(o.payment_method)}`,
					`အကြောင်းပြချက် - ${esc(o.cancel_reason)}`,
					esc(o.cancelled_by_name),
				),
				photoUrl ? { photo: photoUrl } : {},
			);
		case "payment":
			return admin("mint", lines(`${no(o)} ငွေချေပုံ ပြောင်းထားပါတယ်`, `${method(x.from)} → ${method(x.to)} · ${baht(o.total_amount)} · ${esc(x.by)}`));
		case "late":
			return admin("wobble", `အို... ${no(o)} မှာထားတာ မိနစ် 40 ကျော်ပြီ၊ မထွက်ရသေးဘူး။ တစ်ယောက်ယောက် ကြည့်ပေးပါနော်`);
		case "printer_down":
			return admin("wobble", `Printer က အသံမကြားရတော့ဘူး... လက်မှတ် ${Number(x.waiting)} စောင် 2 မိနစ်ကျော် စောင့်နေတယ်`);
		case "printer_back":
			return admin("wobble", "Printer ပြန်ရပြီ။ စိတ်အေးသွားပြီ");
		case "day_report":
			return admin(
				"mint",
				lines(
					`${dayName(x.day)} ဒီနေ့စာရင်းပါ`,
					`ရောင်းရငွေ ${baht(x.sales)}`,
					`ငွေသား ${baht(x.cash)} · QR ${baht(x.qr)}`,
					`ပြန်အမ်း ${baht(x.refunds)} (${Number(x.refund_count)}) · ပို့ဆောင် ${Number(x.deliveries)}`,
					`အသုံးစရိတ် ${baht(x.expenses)}`,
					"ဒီနေ့လည်း အေးအေးဆေးဆေး ပြီးပါပြီ",
				),
			);
		default:
			return [];
	}
};

// Telegram's URLs carry the bot token (…/bot<token>/sendMessage); a fetch error can quote the URL, so logs get this instead.
export const redact = (e: unknown) => String(e).replace(/bot[^/\s]+\//g, "bot<redacted>/");

// The function reads storage as the service role: only ever a file directly in this order's folder.
export const ownPhoto = (orderId: unknown, path: unknown) =>
	typeof path === "string" && path.startsWith(`${orderId}/`) && /^[^/]+\/[^/]+$/.test(path) && !path.includes("..");
