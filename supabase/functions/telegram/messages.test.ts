import { describe, it, expect } from "vitest";
import { buildMessages, ownPhoto, redact } from "./messages";

const order = {
	order_number: "ORD-20261216-013",
	customer_name: "Minzayya Latt",
	delivery_address: "The Base Rama 9",
	ride_link: "https://bolt.eu/r/1",
	ride_cost: 68,
	total_amount: 118,
	payment_method: "cash",
	delivered_by_name: "Ko Thu",
	cancel_reason: "Customer Asked to Cancel",
	cancelled_by_name: "staff@local.test",
};
const home = { ...order, ride_link: null, customer_name: "Ma Thandar", delivery_address: "Lumpini Place Rama 4" };
const text2 = (kind: string, o: Record<string, unknown> | null, extra = {}, settings = {}) => buildMessages({ kind, extra }, o, null, settings)[0]?.text;
const text = (kind: string, o: Record<string, unknown> | null, extra = {}, photo?: string) => buildMessages({ kind, extra }, o, photo)[0]?.text;

describe("buildMessages", () => {
	it("a new Bolt link: Damian's wording, both groups, Latte, the button", () => {
		const out = buildMessages({ kind: "ride_link", extra: { change: "added" } }, order);
		expect(out.map((m) => m.chat)).toEqual(["admin", "staff"]);
		expect(out.every((m) => m.bot === "latte" && m.button?.url === "https://bolt.eu/r/1")).toBe(true);
		expect(out[0].text).toBe(
			"Rider ခေါ်ပြီးပြီ! 🛵\n\nMinzayya Latt အတွက် ဆိုင်ကယ်ခေါ်ထား\n\nလိပ်စာ - The Base Rama 9\n\n฿68 ဘတ်ရှင်းပေးရန်",
		);
	});

	it("ready: Cocoa's wording for in-house, Latte once a Bolt link is there", () => {
		expect(buildMessages({ kind: "ready", extra: {} }, home)[0]).toMatchObject({
			bot: "cocoa",
			chat: "admin",
			text: "Ma Thandar ရဲ့ order ပို့ဖို့ အသင့်ဖြစ်ပါပြီ နော်ခင်ဗျ ✌️\n\nလိပ်စာ - Lumpini Place Rama 4 ပါနော်",
		});
		expect(buildMessages({ kind: "ready", extra: {} }, order)[0].bot).toBe("latte");
	});

	it("Cocoa says nothing when an in-house order goes out; Latte still does for Bolt", () => {
		expect(buildMessages({ kind: "out", extra: {} }, home)).toEqual([]);
		expect(buildMessages({ kind: "out", extra: {} }, order)[0].bot).toBe("latte");
	});

	it("delivered photo: Cocoa's wording with who took it", () => {
		const [m] = buildMessages({ kind: "proof", extra: {} }, home, "attached");
		expect(m).toMatchObject({ bot: "cocoa", photo: "attached" });
		expect(m.text).toBe("Ma Thandar အော်ဒါ အောက်မှာထားခဲ့ပါပြီလေနော်\n\nပို့သူ - Ko Thu ပါနော်\n\nDeli ခလေးရှင်းပေးလိုက်ပါဦး နော်");
		expect(text("proof", { ...home, delivered_by_name: null }, {}, "attached")).not.toContain("ပို့သူ");
	});

	it("staff refund: Mint's wording", () => {
		expect(text("refund", order)).toBe(
			"Order နံပါတ် #013 ကိုငွေပြန်အမ်းလိုက်ရပါတယ် ဘော့စ်\n\n฿118 ဘတ် ကို Cash နဲ့ပါ ဘော့စ်\n\nအကြောင်းပြချက် - Customer Asked to Cancel\n\nstaff@local.test က refund ကို စစ်ဆေးအတည်ပြုပေးထားပါတယ် ဘော့စ်",
		);
	});

	it("payment switch: Mint's wording", () => {
		expect(text("payment", { ...order, order_number: "ORD-20261216-002" }, { from: "qr", to: "cash", by: "staff@local.test" })).toBe(
			"#002 ကို staff ထဲက တစ်ယောက်\n\nQR → Cash ပြောင်းသွားတယ် ဘော့စ်\n\nပြောင်းသွားတဲ့ ဆရာသမား\n\nstaff@local.test",
		);
	});

	it("printer back: Wobble's wording", () => {
		expect(text("printer_back", null)).toBe("ဟဲ့ Printer ကအလုပ်လုပ်ရဲ့လား\n\nအော်…လုပ်တယ်၊ တော်ပါသေးရဲ့");
	});

	it("every other message keeps its bot's voice", () => {
		expect(text("ride_link", order, { change: "removed" })).toContain("🛵");
		expect(text("printer_down", null, { waiting: 3 })).toMatch(/^ဟဲ့ .*\n\n.*3 စောင်/s);
		expect(text("late", home)).toMatch(/^ဟဲ့… Ma Thandar/);
		const day = text("day_report", null, { day: "2026-12-15", sales: 18420, cash: 9100, qr: 9320, refunds: 296, refund_count: 1, deliveries: 23, expenses: 2150 });
		expect(day).toContain("ဘော့စ်");
		expect(day).toContain("<b>💰 ရောင်းရငွေ · ฿18,420</b>");
		expect(day).toContain("15 Dec");
	});

	it("a missing name falls back to the order number", () => {
		expect(text("ready", { ...home, customer_name: null })).toMatch(/^#013 ရဲ့ order/);
	});

	it("escapes what staff typed", () => {
		expect(text("ready", { ...home, customer_name: 'A<b>&"c' })).toContain("A&lt;b&gt;&amp;&quot;c");
	});

	it("money keeps its decimals only when it has them", () => {
		expect(text("ride_link", { ...order, ride_cost: 79.5 }, { change: "added" })).toContain("฿79.50 ဘတ်");
	});

	it("an unknown kind sends nothing", () => {
		expect(buildMessages({ kind: "nope", extra: {} }, order)).toEqual([]);
	});

	it("never logs a bot token", () => {
		const e = new TypeError("error sending request for url (https://api.telegram.org/bot123456:AA-bc_DE/sendMessage)");
		expect(redact(e)).toBe("TypeError: error sending request for url (https://api.telegram.org/bot<redacted>/sendMessage)");
	});

	it("only fetches a photo from the order's own folder", () => {
		expect(ownPhoto("o1", "o1/a.jpg")).toBe(true);
		expect(ownPhoto("o1", "o1/../o2/a.jpg")).toBe(false);
		expect(ownPhoto("o1", "o2/a.jpg")).toBe(false);
		expect(ownPhoto("o1", "o1/x/a.jpg")).toBe(false);
		expect(ownPhoto("o1", null)).toBe(false);
	});

	it("a scheduled message goes out as written, from the chosen bot to the chosen group", () => {
		expect(buildMessages({ kind: "scheduled", extra: { bot: "wobble", chat: "staff", text: "Hi <all> & ၄၀" } }, null)).toEqual([
			{ bot: "wobble", chat: "staff", text: "Hi &lt;all&gt; &amp; ၄၀" },
		]);
	});

	it("a scheduled message with an unknown bot or group sends nothing", () => {
		expect(buildMessages({ kind: "scheduled", extra: { bot: "zippy", chat: "staff", text: "x" } }, null)).toEqual([]);
		expect(buildMessages({ kind: "scheduled", extra: { bot: "latte", chat: "everyone", text: "x" } }, null)).toEqual([]);
		expect(buildMessages({ kind: "scheduled", extra: { bot: "latte", chat: "staff", text: "" } }, null)).toEqual([]);
	});

	it("Wobble's printer and late alerts go to both groups", () => {
		for (const [kind, o] of [["late", home], ["late_nudge", home], ["printer_down", null], ["printer_back", null]] as const)
			expect(buildMessages({ kind, extra: { waiting: 2 } }, o).map((m) => m.chat)).toEqual(["admin", "staff"]);
	});

	it("the second nudge says how long it has waited", () => {
		expect(text("late_nudge", home, { minutes: 60 })).toMatch(/^ဟဲ့ ဟဲ့… Ma Thandar .*မိနစ် 60/);
		expect(text("late", home, { minutes: 45 })).toContain("မိနစ် 45 ကျော်ပြီ");
	});

	it("a switched-off alert sends nothing, in either group", () => {
		expect(buildMessages({ kind: "ride_link", extra: { change: "added" } }, order, null, { off: ["ride"] })).toEqual([]);
		expect(buildMessages({ kind: "bag_low", extra: { small_notes: 600, level: 1000 } }, null)).toEqual([]);
	});

	it("uses the wording an admin saved, escaped", () => {
		expect(text2("ready", home, {}, { texts: { home_ready: "{customer} <ready>" } })).toBe("Ma Thandar &lt;ready&gt;");
	});

	it("cash count gap: Mint, admins, both checks and who counted", () => {
		const m = buildMessages({ kind: "cash_gap", extra: { session: "Evening", drawer_counted: 9020, drawer_expected: 9140, bag_counted: 2200, bag_target: 2200, by: "Su Su" } }, null);
		expect(m.map((x) => [x.bot, x.chat])).toEqual([["mint", "admin"]]);
		expect(m[0].text).toContain("ညနေပိုင်း");
		expect(m[0].text).toContain("<b>💵 အံဆွဲ · -฿120</b>\nရေတွက် - ฿9,020\nရှိရမှာ - ฿9,140\n\n<b>👛 အကြွေအိတ် · ฿0</b>");
		expect(m[0].text).toContain("ရေတွက်သူ - Su Su");
	});

	it("cash count gap: no drawer section when only the bag was counted", () => {
		const t = text("cash_gap", null, { session: "Morning", bag_counted: 2000, bag_target: 2200, by: "Su Su" });
		expect(t).not.toContain("အံဆွဲ");
		expect(t).toContain("မကိုက်ဘူး ဘော့စ်</b>\n\n<b>👛 အကြွေအိတ် · -฿200</b>");
	});

	it("bold is for whole lines of a template: a star in a name or a scheduled message stays a star", () => {
		expect(text2("ready", { ...home, customer_name: "*Ma* <b>" }, {}, { texts: { home_ready: "*{customer}*\n{customer} *hi* now" } })).toBe("<b>*Ma* &lt;b&gt;</b>\n*Ma* &lt;b&gt; *hi* now");
		expect(buildMessages({ kind: "scheduled", extra: { bot: "mint", chat: "staff", text: "*hi*" } }, null)[0].text).toBe("*hi*");
	});

	it("day report: Bolt and in-house money; the missed line only when something was missed", () => {
		const base = { day: "2026-12-15", sales: 100, cash: 50, qr: 50, refunds: 0, refund_count: 0, deliveries: 3, expenses: 0 };
		const day = text("day_report", null, { ...base, bolt_count: 2, bolt_fees: 100, bolt_rides: 150, home_count: 1, home_trips: 1, home_fees: 50, home_paid: 20, missed: 0 });
		expect(day).toContain("<b>Bolt 2 ခု · -฿50</b>\nပို့ခရ - ฿100\nကားခပေး - ฿150");
		expect(day).toContain("<b>ဆိုင်ကပို့ 1 ခု (1 ခေါက်) · +฿30</b>\nပို့ခရ - ฿50\nပို့သူပေး - ฿20");
		expect(day).not.toContain("alert");
		expect(text("day_report", null, { ...base, missed: 2 })).toContain("alert 2 ခု");
		expect(text("day_report", null, { ...base, bolt_count: 0, home_count: 0 })).not.toContain("Bolt");
	});

	it("weekly summary: Mint, this week against last, top dishes", () => {
		const w = text2("weekly", null, { from: "2026-12-14", to: "2026-12-20", sales: 121300, prev_sales: 112300, orders: 512, deliveries: 148, refunds: 890,
			bolt_net: -1040, home_net: 3620, busiest_day: "2026-12-19", busiest_sales: 21450, top: [{ name: "မုန့်ဟင်းခါး", qty: 96 }, { name: "ရှမ်းခေါက်ဆွဲ", qty: 71 }] }, { off: [] });
		expect(w).toContain("14 Dec – 20 Dec");
		expect(w).toContain("<b>💰 ရောင်းရငွေ · ฿121,300</b>\nအရင်အပတ်ထက် - +8%");
		expect(w).toContain("Sat 19 Dec (฿21,450)");
		expect(w).toContain("1. မုန့်ဟင်းခါး ×96\n2. ရှမ်းခေါက်ဆွဲ ×71");
	});

	it("change bag low: Mint, only once switched on", () => {
		expect(text2("bag_low", null, { small_notes: 640, level: 1000, by: "Su Su" }, { off: [] })).toContain("{small}".replace("{small}", "฿640 ပဲ ကျန်တယ် (အနည်းဆုံး ฿1,000)"));
	});

	it("a test goes to the Admins group only, with sample values", () => {
		const m = buildMessages({ kind: "test", extra: { key: "ride_added", text: "{customer} {fee}" } }, null);
		expect(m).toEqual([{ bot: "latte", chat: "admin", text: "🧪 Test\n\nMinzayya Latt ฿68", button: { text: "Bolt link", url: "https://bolt.eu" } }]);
		expect(buildMessages({ kind: "test", extra: { key: "ride_added", text: "{tip}" } }, null)).toEqual([]);
		expect(buildMessages({ kind: "test", extra: { bot: "cocoa", text: "Hi <all>" } }, null)).toEqual([{ bot: "cocoa", chat: "admin", text: "🧪 Test\n\nHi &lt;all&gt;" }]);
	});
});

describe("closing stock", () => {
	const line = (name: string, state: string, amount: string | null = null, unit = "", app: number | null = null) => ({ name, state, amount, unit, app });
	const report = {
		day: "2026-12-28",
		by: "Su Su",
		lines: [line("Mohinga", "out", "1"), line("Kaw yay", "none"), line("Tofu", "out", null, "", 0), line("Drum", "left", "11", "", 3), line("Dough", "left", "4", "", 4), line("Onion <b>", "left", "3", "kg"), line("Rice", "left", null, "", 2)],
	};

	it("Wobble tells Staff what is left, ran out and wasn't made; the app's number only when it doesn't match", () => {
		const out = buildMessages({ kind: "closing_stock", extra: report }, null);
		expect(out.map((m) => [m.bot, m.chat])).toEqual([["wobble", "staff"]]);
		expect(out[0].text).toBe(
			"<b>📦 ပိတ်ချိန် လက်ကျန်စာရင်း · 28 Dec</b>\n\nဒီနေ့ ဒါတွေ ကျန်သေးတယ်\n\n<b>ကျန် · 4 ခု</b>\nDrum - 11 (App 3)\nDough - 4\nOnion &lt;b&gt; - 3 kg\nRice (App 2)\n\n<b>ကုန် · 2 ခု</b>\nMohinga - 1\nTofu\n\n<b>မလုပ် · 1 ခု</b>\nKaw yay\n\nစစ်ဆေးသူ - Su Su",
		);
	});

	it("nothing left: says so, without empty headings", () => {
		const [m] = buildMessages({ kind: "closing_stock", extra: { ...report, lines: [line("Tofu", "out", null, "", 2)] } }, null);
		expect(m.text).toBe("<b>📦 ပိတ်ချိန် လက်ကျန်စာရင်း · 28 Dec</b>\n\nဒီနေ့ ဘာမှ မကျန်တော့ဘူး\n\n<b>ကုန် · 1 ခု</b>\nTofu (App 2)\n\nစစ်ဆေးသူ - Su Su");
	});

	it("is quiet when switched off", () => {
		expect(buildMessages({ kind: "closing_stock", extra: report }, null, null, { off: ["closing_stock"] })).toEqual([]);
	});
});

describe("buying", () => {
	const lines = [
		{ name: "ဆီ", qty: 2, unit: "ပုံး" },
		{ name: "ကြက်ဥ", qty: 5, unit: "ဗန်း" },
	];
	it("Mint sends the settled emergency list to admins, in the mockup's words", () => {
		const out = buildMessages({ kind: "buy_emergency", extra: { lines, by: "Ko Min, Su Su" } }, null);
		expect(out.map((m) => [m.bot, m.chat])).toEqual([["mint", "admin"]]);
		expect(out[0].text).toBe("<b>🚨 အရေးပေါ် ဝယ်ရမယ့်စာရင်း ပြည့်ပြီ ဘော့စ်</b>\n\nဆီ - 2 ပုံး\nကြက်ဥ - 5 ဗန်း\n\nထည့်သူ - Ko Min, Su Su");
	});
	it("Mint says when everyone has counted", () => {
		expect(text("buy_ready", null, { vendor: "Makro", people: 6, items: 17 })).toBe(
			"<b>📋 Makro အတွက် အကုန်စစ်ပြီးပြီ ဘော့စ်</b>\n\nစစ်ပြီးသူ - 6 ယောက်လုံး\nဝယ်ရမှာ - 17 မျိုး\n\nမှာလို့ရပါပြီ ဘော့စ်",
		);
	});
	it("Mint reports what is missing and what is short, and leaves out an empty part", () => {
		const missing = { name: "နံနံပင်", ordered: 1, came: 0, unit: "ကီလို" };
		const short = { name: "အာလူး", ordered: 16, came: 12, unit: "ကီလို" };
		const x = { vendor: "Veg", by: "Min Thu, Su Su" };
		expect(text("buy_closed", null, { lines: [{ vendor: "Makro", on: "2027-04-14" }, { vendor: "Veg", on: "2027-04-15" }] })).toContain("Makro - ဧပြီ 14 ရက်\nVeg - ဧပြီ 15 ရက်");
		expect(text("buy_missing", null, { ...x, lines: [missing, short] })).toBe(
			"<b>⚠️ Veg ပစ္စည်း မစုံဘူး ဘော့စ်</b>\n\nမရောက်တာ\nနံနံပင် - 1 ကီလို\n\nလျော့နေတာ\nအာလူး - 16 ကီလို မှာထား၊ 12 ကီလိုပဲ ရောက်\n\nစစ်သူ - Min Thu, Su Su",
		);
		expect(text("buy_missing", null, { ...x, lines: [missing] })).not.toContain("လျော့နေတာ");
		expect(text("buy_missing", null, { ...x, lines: [short] })).not.toContain("မရောက်တာ");
	});
	it("Wobble tells only the staff group, with the Bangkok finish time", () => {
		const out = buildMessages({ kind: "buy_count", extra: { vendor: "Makro", count_by: "2027-01-05T15:00:00+00:00" } }, null);
		expect(out.map((m) => [m.bot, m.chat])).toEqual([["wobble", "staff"]]);
		expect(out[0].text).toContain("22:00 မတိုင်ခင်");
		expect(text("buy_count", null, { vendor: "Makro", count_by: null })).toContain("အခု ကိုယ့်စာရင်း");
		expect(buildMessages({ kind: "buy_emergency_open", extra: { items: "ဆီ" } }, null)[0]).toMatchObject({ bot: "wobble", chat: "staff" });
	});
	it("each switch turns its messages off", () => {
		expect(buildMessages({ kind: "buy_ready", extra: {} }, null, null, { off: ["buying"] })).toEqual([]);
		expect(buildMessages({ kind: "buy_count", extra: {} }, null, null, { off: ["buying_staff"] })).toEqual([]);
	});
});
