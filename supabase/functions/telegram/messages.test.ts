import { describe, it, expect } from "vitest";
import { buildMessages, ownPhoto, redact } from "./messages";

const order = {
	order_number: "ORD-20261216-013",
	customer_name: "Minzayya Latt",
	delivery_address: "The Base Rama 9",
	ride_link: "https://bolt.eu/r/1",
	ride_cost: 79,
	total_amount: 296,
	payment_method: "cash",
	delivered_by_name: "Ko Aung",
	cancel_reason: "customer left",
	cancelled_by_name: "Ma Hnin",
};

describe("buildMessages", () => {
	it("a new Bolt link goes to both groups from Latte, with the button", () => {
		const out = buildMessages({ kind: "ride_link", extra: { change: "added" } }, order);
		expect(out.map((m) => m.chat)).toEqual(["admin", "staff"]);
		expect(out.every((m) => m.bot === "latte" && m.button?.url === "https://bolt.eu/r/1")).toBe(true);
		expect(out[0].text).toContain("Rider ခေါ်ပြီးပြီ! #013 အတွက် ကားလာနေပြီနော်");
		expect(out[0].text).toContain("fee - ฿79");
	});

	it("ready: Cocoa for in-house, Latte once a Bolt link is there; admins only", () => {
		const home = buildMessages({ kind: "ready", extra: {} }, { ...order, ride_link: null });
		expect(home).toHaveLength(1);
		expect(home[0]).toMatchObject({ bot: "cocoa", chat: "admin" });
		expect(buildMessages({ kind: "ready", extra: {} }, order)[0].bot).toBe("latte");
	});

	it("escapes what staff typed", () => {
		const [m] = buildMessages({ kind: "ready", extra: {} }, { ...order, ride_link: null, customer_name: 'A<b>&"c' });
		expect(m.text).toContain("A&lt;b&gt;&amp;&quot;c");
	});

	it("a proof photo carries the photo", () => {
		const [m] = buildMessages({ kind: "proof", extra: {} }, { ...order, ride_link: null }, "https://x/p.jpg");
		expect(m).toMatchObject({ bot: "cocoa", photo: "https://x/p.jpg" });
	});

	it("payment switch and day report from Mint", () => {
		const [p] = buildMessages({ kind: "payment", extra: { from: "cash", to: "qr", by: "Ma Hnin" } }, order);
		expect(p.bot).toBe("mint");
		expect(p.text).toContain("ငွေသား → QR");
		const [d] = buildMessages(
			{ kind: "day_report", extra: { day: "2026-12-15", sales: 18420, cash: 9100, qr: 9320, refunds: 296, refund_count: 1, deliveries: 23, expenses: 2150 } },
			null,
		);
		expect(d.text).toContain("ရောင်းရငွေ ฿18,420");
		expect(d.text).toContain("15 Dec");
	});

	it("money keeps its decimals only when it has them", () => {
		const [m] = buildMessages({ kind: "ride_link", extra: { change: "added" } }, { ...order, ride_cost: 79.5 });
		expect(m.text).toContain("฿79.50");
	});

	it("an unknown kind sends nothing", () => {
		expect(buildMessages({ kind: "nope", extra: {} }, order)).toEqual([]);
	});

	it("never logs a bot token", () => {
		const e = new TypeError("error sending request for url (https://api.telegram.org/bot123456:AA-bc_DE/sendMessage)");
		expect(redact(e)).toBe("TypeError: error sending request for url (https://api.telegram.org/bot<redacted>/sendMessage)");
	});

	it("in-house without a name yet still reads cleanly", () => {
		const home = { ...order, ride_link: null, delivered_by_name: null };
		expect(buildMessages({ kind: "out", extra: {} }, home)[0].text).toMatch(/^#013 ထွက်သွားပါပြီ/);
		expect(buildMessages({ kind: "proof", extra: {} }, home, "https://x/p.jpg")[0].text).not.toContain(" ·  · ");
	});

	it("only fetches a photo from the order's own folder", () => {
		expect(ownPhoto("o1", "o1/a.jpg")).toBe(true);
		expect(ownPhoto("o1", "o1/../o2/a.jpg")).toBe(false);
		expect(ownPhoto("o1", "o2/a.jpg")).toBe(false);
		expect(ownPhoto("o1", "o1/x/a.jpg")).toBe(false);
		expect(ownPhoto("o1", null)).toBe(false);
	});
});
