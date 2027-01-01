// Every bot message as a template (docs/overhaul/2026-12-19-settings-telegram-design.md). Pure: the telegram function
// renders with real values, the app's Settings previews with the samples. Admins edit the texts in Settings; saved texts
// and switches live in app_settings.telegram as { texts: { key: text }, off: [groupKey], lateMinutes, nudgeMinutes, printerMinutes }.
// Voices: Latte "…ပြီ! 🛵"; Cocoa "နော် / ခင်ဗျ ✌️" and the customer's name; Mint "ဘော့စ်"; Wobble "ဟဲ့ / …".

export type Bot = "latte" | "cocoa" | "mint" | "wobble";
export type Chat = "admin" | "staff";
export type Tpl = { key: string; label: string; blanks: string[]; text: string; sample: Record<string, string> };
export type Group = { key: string; label: string; sub: string; bot: Bot; chats: Chat[]; isNew?: boolean; offByDefault?: boolean; keys: string[] };
export type TelegramSettings = { texts?: Record<string, string>; off?: string[]; lateMinutes?: number; nudgeMinutes?: number; printerMinutes?: number };

const ORDER = { customer: "Minzayya Latt", address: "The Base Rama 9", order_no: "#013" };

export const TEMPLATES: Tpl[] = [
	{
		key: "ride_added",
		label: "New link",
		blanks: ["customer", "address", "fee", "order_no"],
		text: "Rider ခေါ်ပြီးပြီ! 🛵\n\n{customer} အတွက် ဆိုင်ကယ်ခေါ်ထား\n\nလိပ်စာ - {address}\n\n{fee} ဘတ်ရှင်းပေးရန်",
		sample: { ...ORDER, fee: "฿68" },
	},
	{
		key: "ride_updated",
		label: "Changed",
		blanks: ["customer", "address", "fee", "order_no"],
		text: "Rider ပြောင်းလိုက်ပြီ! 🛵\n\n{customer} အတွက် ဆိုင်ကယ်အသစ်ခေါ်ထား\n\nလိပ်စာ - {address}\n\n{fee} ဘတ်ရှင်းပေးရန်",
		sample: { ...ORDER, fee: "฿74" },
	},
	{
		key: "ride_removed",
		label: "Removed",
		blanks: ["customer", "order_no"],
		text: "Rider ဖျက်လိုက်ပြီ! 🛵\n\n{customer} အတွက် ခေါ်ထားတဲ့ ဆိုင်ကယ် မလာတော့ဘူး",
		sample: ORDER,
	},
	{ key: "bolt_ready", label: "Ready", blanks: ["customer", "order_no"], text: "အသင့်ဖြစ်ပြီ! 🛵\n\n{customer} ရဲ့ order၊ Rider လာရင် ပေးလိုက်ရုံပဲ", sample: ORDER },
	{ key: "bolt_out", label: "Out", blanks: ["customer", "order_no"], text: "ထွက်သွားပြီ! 🛵\n\n{customer} ရဲ့ order Rider နဲ့ ပါသွားပြီ", sample: ORDER },
	{
		key: "bolt_proof",
		label: "Handed over",
		blanks: ["customer", "order_no"],
		text: "အပ်ပြီးပြီ! 🛵\n\n{customer} ရဲ့ order Rider လက်ထဲ ရောက်သွားပြီ",
		sample: ORDER,
	},
	{
		key: "home_ready",
		label: "Ready",
		blanks: ["customer", "address", "order_no"],
		text: "{customer} ရဲ့ order ပို့ဖို့ အသင့်ဖြစ်ပါပြီ နော်ခင်ဗျ ✌️\n\nလိပ်စာ - {address} ပါနော်",
		sample: { customer: "Ma Thandar", address: "Lumpini Place Rama 4", order_no: "#002" },
	},
	{
		key: "home_proof",
		label: "Delivered photo",
		blanks: ["customer", "driver", "order_no"],
		text: "{customer} အော်ဒါ အောက်မှာထားခဲ့ပါပြီလေနော်\n\nပို့သူ - {driver} ပါနော်\n\nDeli ခလေးရှင်းပေးလိုက်ပါဦး နော်",
		sample: { customer: "Ma Thandar", driver: "Ko Thu", order_no: "#002" },
	},
	{
		key: "refund",
		label: "Staff refund",
		blanks: ["order_no", "amount", "method", "reason", "by", "customer"],
		text:
			"Order နံပါတ် {order_no} ကိုငွေပြန်အမ်းလိုက်ရပါတယ် ဘော့စ်\n\n{amount} ဘတ် ကို {method} နဲ့ပါ ဘော့စ်\n\nအကြောင်းပြချက် - {reason}\n\n{by} က refund ကို စစ်ဆေးအတည်ပြုပေးထားပါတယ် ဘော့စ်",
		sample: { order_no: "#005", amount: "฿118", method: "Cash", reason: "Customer Asked to Cancel", by: "Su Su", customer: "Ko Min" },
	},
	{
		key: "payment",
		label: "Payment switch",
		blanks: ["order_no", "from", "to", "by", "customer"],
		text: "{order_no} ကို staff ထဲက တစ်ယောက်\n\n{from} → {to} ပြောင်းသွားတယ် ဘော့စ်\n\nပြောင်းသွားတဲ့ ဆရာသမား\n\n{by}",
		sample: { order_no: "#002", from: "QR", to: "Cash", by: "Su Su", customer: "Ko Min" },
	},
	{
		key: "cash_gap",
		label: "Cash count gap",
		blanks: ["session", "drawer_counted", "drawer_expected", "drawer_gap", "bag_counted", "bag_target", "bag_gap", "by"],
		text:
			"*⚠️ {session} ငွေစာရင်း မကိုက်ဘူး ဘော့စ်*\n\n*💵 အံဆွဲ · {drawer_gap}*\nရေတွက် - {drawer_counted}\nရှိရမှာ - {drawer_expected}\n\n" +
			"*👛 အကြွေအိတ် · {bag_gap}*\nရေတွက် - {bag_counted}\nရှိရမှာ - {bag_target}\n\nရေတွက်သူ - {by}",
		sample: {
			session: "ညနေပိုင်း",
			drawer_counted: "฿9,020",
			drawer_expected: "฿9,140",
			drawer_gap: "-฿120",
			bag_counted: "฿2,200",
			bag_target: "฿2,200",
			bag_gap: "฿0",
			by: "Su Su",
		},
	},
	{
		key: "day_report",
		label: "Day report",
		blanks: [
			"day", "sales", "cash", "qr", "refunds", "refund_count", "deliveries", "expenses",
			"bolt_count", "bolt_fees", "bolt_rides", "bolt_net", "home_count", "home_trips", "home_fees", "home_paid", "home_net", "missed",
		],
		text:
			"*📊 ဒီနေ့ {day} စာရင်း တင်ပြပါတယ် ဘော့စ်*\n\n*💰 ရောင်းရငွေ · {sales}*\nCash - {cash}\nQR - {qr}\nပြန်အမ်း - {refunds} ({refund_count} ခု)\nအသုံးစရိတ် - {expenses}\n\n" +
			"*🛵 ပို့ဆောင် · {deliveries} ခု*\n\n*Bolt {bolt_count} ခု · {bolt_net}*\nပို့ခရ - {bolt_fees}\nကားခပေး - {bolt_rides}\n\n" +
			"*ဆိုင်ကပို့ {home_count} ခု ({home_trips} ခေါက်) · {home_net}*\nပို့ခရ - {home_fees}\nပို့သူပေး - {home_paid}\n\n" +
			"⚠️ ပို့မရလိုက်တဲ့ alert {missed} ခု ရှိတယ် ဘော့စ်\n\nဒီနေ့လည်း အေးအေးဆေးဆေး ပြီးပါပြီ ဘော့စ်",
		sample: {
			day: "15 Dec", sales: "฿18,420", cash: "฿9,100", qr: "฿9,320", refunds: "฿296", refund_count: "1", deliveries: "23", expenses: "฿2,150",
			bolt_count: "9", bolt_fees: "฿450", bolt_rides: "฿612", bolt_net: "-฿162",
			home_count: "14", home_trips: "6", home_fees: "฿700", home_paid: "฿120", home_net: "+฿580", missed: "",
		},
	},
	{
		key: "weekly",
		label: "Weekly summary",
		blanks: ["week", "sales", "sales_change", "orders", "deliveries", "refunds", "bolt_net", "home_net", "busiest_day", "top_dishes"],
		text:
			"*📊 ဒီအပတ် ({week}) စာရင်း တင်ပြပါတယ် ဘော့စ်*\n\n*💰 ရောင်းရငွေ · {sales}*\nအရင်အပတ်ထက် - {sales_change}\nအော်ဒါ - {orders} ခု\nပြန်အမ်း - {refunds}\nအရောင်းရဆုံးနေ့ - {busiest_day}\n\n" +
			"*🛵 ပို့ဆောင် · {deliveries} ခု*\nBolt · {bolt_net}\nဆိုင်ကပို့ · {home_net}\n\n*🍜 အရောင်းရဆုံး ဟင်းလျာ*\n{top_dishes}\n\nနောက်အပတ်လည်း အားလုံး ကြိုးစားကြရအောင် ဘော့စ်",
		sample: {
			week: "14–20 Dec", sales: "฿121,300", sales_change: "+8%", orders: "512", deliveries: "148", refunds: "฿890",
			bolt_net: "-฿1,040", home_net: "+฿3,620", busiest_day: "Sat 19 Dec (฿21,450)", top_dishes: "1. မုန့်ဟင်းခါး ×96\n2. ရှမ်းခေါက်ဆွဲ ×71\n3. ကြက်ဆီထမင်း ×55",
		},
	},
	{
		key: "bag_low",
		label: "Change bag running low",
		blanks: ["small_notes", "level", "by"],
		text: "*👛 အကြွေအိတ်ထဲ ငွေစက္ကူအသေး နည်းနေပြီ ဘော့စ်*\n\n100 / 50 / 20 စုစုပေါင်း {small_notes} ပဲ ကျန်တယ် (အနည်းဆုံး {level})\n\nရေတွက်သူ - {by}",
		sample: { small_notes: "฿640", level: "฿1,000", by: "Su Su" },
	},
	{
		key: "printer_down",
		label: "Printer down",
		blanks: ["waiting", "minutes"],
		text: "ဟဲ့ Printer ကအလုပ်မလုပ်တော့ဘူးလား\n\nလက်မှတ် {waiting} စောင် {minutes} မိနစ်ကျော် စောင့်နေရပြီ… တစ်ယောက်ယောက် ကြည့်ပေးကြပါဦး",
		sample: { waiting: "3", minutes: "2" },
	},
	{ key: "printer_back", label: "Printer back", blanks: [], text: "ဟဲ့ Printer ကအလုပ်လုပ်ရဲ့လား\n\nအော်…လုပ်တယ်၊ တော်ပါသေးရဲ့", sample: {} },
	{
		key: "late",
		label: "Delivery late",
		blanks: ["customer", "order_no", "minutes"],
		text: "ဟဲ့… {customer} ရဲ့ order ({order_no}) မှာထားတာ မိနစ် {minutes} ကျော်ပြီ\n\nမထွက်ရသေးဘူး… တစ်ယောက်ယောက် ကြည့်ပေးကြပါဦး",
		sample: { customer: "Ko Zaw", order_no: "#003", minutes: "40" },
	},
	{
		key: "late_nudge",
		label: "Second nudge",
		blanks: ["customer", "order_no", "minutes"],
		text: "ဟဲ့ ဟဲ့… {customer} ရဲ့ order ({order_no}) မိနစ် {minutes} ရှိပြီ\n\nအခုထိ မထွက်ရသေးဘူး… တစ်ယောက်ယောက် အမြန်ကြည့်ပေးကြပါဦး",
		sample: { customer: "Ko Zaw", order_no: "#003", minutes: "60" },
	},
	{
		key: "closing_stock",
		label: "Something left",
		blanks: ["day", "left_count", "left", "out_count", "out", "none_count", "none", "by"],
		text:
			"*📦 ပိတ်ချိန် လက်ကျန်စာရင်း · {day}*\n\nဒီနေ့ ဒါတွေ ကျန်သေးတယ်\n\n*ကျန် · {left_count} ခု*\n{left}\n\n*ကုန် · {out_count} ခု*\n{out}\n\n" +
			"*မလုပ် · {none_count} ခု*\n{none}\n\nစစ်ဆေးသူ - {by}",
		sample: {
			day: "28 Dec", left_count: "2", left: "ကြက်ပေါင်ကြော် - 11 (App 3)\nကြက်သွန်နှစ် - 3 kg", out_count: "2", out: "အီကြာကွေး\nပဲဟူးနွေး",
			none_count: "1", none: "ကော်ရည်ခေါက်ဆွဲ", by: "Su Su",
		},
	},
	{
		key: "closing_stock_none",
		label: "Nothing left",
		blanks: ["day", "out_count", "out", "none_count", "none", "by"],
		text:
			"*📦 ပိတ်ချိန် လက်ကျန်စာရင်း · {day}*\n\nဒီနေ့ ဘာမှ မကျန်တော့ဘူး\n\n*ကုန် · {out_count} ခု*\n{out}\n\n*မလုပ် · {none_count} ခု*\n{none}\n\nစစ်ဆေးသူ - {by}",
		sample: { day: "28 Dec", out_count: "2", out: "အီကြာကွေး\nပဲဟူးနွေး", none_count: "1", none: "ကော်ရည်ခေါက်ဆွဲ", by: "Su Su" },
	},
	{
		key: "buy_emergency",
		label: "Emergency list settled",
		blanks: ["items", "by"],
		text: "*🚨 အရေးပေါ် ဝယ်ရမယ့်စာရင်း ပြည့်ပြီ ဘော့စ်*\n\n{items}\n\nထည့်သူ - {by}",
		sample: { items: "ဆီ - 2 ပုံး\nကြက်ဥ - 5 ဗန်း", by: "Ko Min, Su Su" },
	},
	{
		key: "buy_ready",
		label: "Everyone has counted",
		blanks: ["vendor", "people", "items"],
		text: "*📋 {vendor} အတွက် အကုန်စစ်ပြီးပြီ ဘော့စ်*\n\nစစ်ပြီးသူ - {people} ယောက်လုံး\nဝယ်ရမှာ - {items} မျိုး\n\nမှာလို့ရပါပြီ ဘော့စ်",
		sample: { vendor: "Makro", people: "6", items: "17" },
	},
	{
		key: "buy_missing",
		label: "Missing on arrival",
		blanks: ["vendor", "missing", "short", "by"],
		text: "*⚠️ {vendor} ပစ္စည်း မစုံဘူး ဘော့စ်*\n\n{missing}\n\n{short}\n\nစစ်သူ - {by}",
		sample: {
			vendor: "Veg", missing: "မရောက်တာ\nနံနံပင် - 1 ကီလို", short: "လျော့နေတာ\nအာလူး - 16 ကီလို မှာထား၊ 12 ကီလိုပဲ ရောက်", by: "Min Thu, Su Su",
		},
	},
	{
		key: "buy_closed",
		label: "Orders skipped, shop closed",
		blanks: ["orders"],
		text: "*📅 ဆိုင်ပိတ်ရက်မို့ Order ကျော်လိုက်ပါတယ် ဘော့စ်*\n\n{orders}\n\nလိုအပ်ရင် Procurement မှာ ကိုယ်တိုင် စစ်ခိုင်းလို့ရပါတယ်",
		sample: { orders: "Makro - ဧပြီ 14 ရက်\nVeg - ဧပြီ 15 ရက်" },
	},
	{
		key: "buy_count",
		label: "Count due",
		blanks: ["vendor", "when"],
		text: "*📋 {vendor} အတွက် ပစ္စည်းစစ်ရမယ်*\n\n{when} ကိုယ့်စာရင်း စစ်ပေးကြပါဦး",
		sample: { vendor: "Makro", when: "22:00 မတိုင်ခင်" },
	},
	{
		key: "buy_emergency_open",
		label: "Something ran out",
		blanks: ["items"],
		text: "*🚨 {items} ကုန်သွားပြီ*\n\nလိုတာရှိရင် app ထဲမှာ ထည့်ပါ၊ မလိုရင် Pass နှိပ်ပါ",
		sample: { items: "ဆီ" },
	},
];

// The switch rows on Settings › Bot alerts, in the mockup's order.
export const GROUPS: Group[] = [
	{ key: "ride", label: "Ride booked", sub: "link, changes, removed", bot: "latte", chats: ["admin", "staff"], keys: ["ride_added", "ride_updated", "ride_removed"] },
	{ key: "bolt_status", label: "Ready · out · handed over", sub: "3 messages", bot: "latte", chats: ["admin"], keys: ["bolt_ready", "bolt_out", "bolt_proof"] },
	{ key: "home", label: "Ready · delivered photo", sub: "2 messages", bot: "cocoa", chats: ["admin"], keys: ["home_ready", "home_proof"] },
	{ key: "money", label: "Staff refund · payment switch", sub: "2 messages", bot: "mint", chats: ["admin"], keys: ["refund", "payment"] },
	{ key: "cash_gap", label: "Cash count gap", sub: "", bot: "mint", chats: ["admin"], isNew: true, keys: ["cash_gap"] },
	{ key: "reports", label: "Day report · weekly summary", sub: "22:15 · Sun 22:30", bot: "mint", chats: ["admin"], keys: ["day_report", "weekly"] },
	{ key: "bag_low", label: "Change bag running low", sub: "", bot: "mint", chats: ["admin"], isNew: true, offByDefault: true, keys: ["bag_low"] },
	{ key: "printer", label: "Printer down · back", sub: "", bot: "wobble", chats: ["admin", "staff"], keys: ["printer_down", "printer_back"] },
	{ key: "late", label: "Delivery late · nudge", sub: "", bot: "wobble", chats: ["admin", "staff"], keys: ["late", "late_nudge"] },
	{ key: "closing_stock", label: "Closing stock report", sub: "when saved", bot: "wobble", chats: ["staff"], isNew: true, keys: ["closing_stock", "closing_stock_none"] },
	{ key: "buying", label: "Procurement: ready · emergency · missing · closed", sub: "4 messages", bot: "mint", chats: ["admin"], isNew: true, keys: ["buy_ready", "buy_emergency", "buy_missing", "buy_closed"] },
	{ key: "buying_staff", label: "Procurement: count due · something ran out", sub: "2 messages", bot: "wobble", chats: ["staff"], isNew: true, keys: ["buy_count", "buy_emergency_open"] },
];

export const BOT_NAMES: Record<Bot, string> = { latte: "Latte", cocoa: "Cocoa", mint: "Mint", wobble: "Wobble" };

export const template = (key: string) => TEMPLATES.find((t) => t.key === key);
export const groupOf = (key: string) => GROUPS.find((g) => g.keys.includes(key));

const BLANK = /\{([a-z_]+)\}/g;
const blanksIn = (text: string) => [...text.matchAll(BLANK)].map((m) => m[1]);

export const unknownBlanks = (text: string, blanks: string[]) => [...new Set(blanksIn(text).filter((b) => !blanks.includes(b)))];

// Fills {blanks}. A line with an empty blank is left out (no driver name, nothing missed), and so is the gap it leaves.
export const render = (text: string, values: Record<string, string>) =>
	text
		.split("\n")
		.filter((line) => blanksIn(line).every((b) => (values[b] ?? "") !== ""))
		.map((line) => line.replace(BLANK, (_, b) => values[b]))
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();

// A whole line between stars (*like this*) is bold in Telegram; stars anywhere else stay as typed.
export const BOLD_LINE = /^\*(.+)\*$/gm;

// The saved text, or the default when there is none or it names a blank the message doesn't have.
export const textFor = (key: string, settings: TelegramSettings = {}) => {
	const t = template(key);
	if (!t) return "";
	const saved = settings.texts?.[key];
	return saved?.trim() && unknownBlanks(saved, t.blanks).length === 0 ? saved : t.text;
};

export const offGroups = (settings: TelegramSettings = {}) => settings.off ?? GROUPS.filter((g) => g.offByDefault).map((g) => g.key);
export const isOn = (key: string, settings: TelegramSettings = {}) => {
	const g = groupOf(key);
	return Boolean(g) && !offGroups(settings).includes(g!.key);
};
