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
		expect(day).toContain("ရောင်းရငွေ ฿18,420 ဘတ်");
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
});
