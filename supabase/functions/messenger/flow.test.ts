import { describe, it, expect } from "vitest";
import { parseCallback, tapPlan, greetingPicture, countApplies, summaryText, total, parseCallback, chatFor, isHandsFree, parseFeedback, deliveredPlan, type Draft, statusPlan } from "./flow";

const dishes = [
	{ id: "a", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: "59.00", aliases: ["mohinga"], is_active: true, requires_stock_check: false },
	{ id: "b", name_burmese: "နန်းကြီးသုပ်", name_english: "Burmese Spaghetti", price: 69, aliases: [], is_active: true, requires_stock_check: true },
	{ id: "c", name_burmese: "ပဲကြော်", name_english: "Bean fried", price: 10, aliases: [], is_active: false, requires_stock_check: false },
];

const base: Draft = { id: "d1", status: "collecting", items: [], fulfilment: null, address: null, fee: null, messenger_name: "Ko Test" };
const item = (over = {}) => ({ menu_item_id: "a", name: "မုန့်ဟင်းခါး", quantity: 2, price: 59, note: null, stock_check: false, ...over });

describe("summary", () => {
	const d = { ...base, items: [item({ english: "Mohinga" }), item({ menu_item_id: "b", name: "နန်းကြီးသုပ်", english: null, quantity: 1, price: 69, note: "less spicy" })], fulfilment: "delivery" as const, address: "The Rich", fee: 29 };
	it("totals dishes and fee", () => expect(total(d)).toBe(59 * 2 + 69 + 29));
	it("is the POS's own order copy (Copy order button), not text of the bot's own", () => {
		expect(summaryText({ ...d, messenger_name: "Ko Test" })).toBe(
			"📦 *ORDER DETAILS*\n--------------------------\n👤 *Customer:* Ko Test\n📍 *Address:* The Rich\n🍴 *Type:* DELIVERY\n--------------------------\n\n" +
				"1. *မုန့်ဟင်းခါး*\n   (Mohinga)\n   2 x ฿59 = *฿118*\n\n" +
				"2. *နန်းကြီးသုပ်*\n   📝 Note: less spicy_\n   1 x ฿69 = *฿69*\n\n" +
				"--------------------------\nSubtotal: ฿187.00\nDelivery Fee: +฿29.00\n--------------------------\n💰 *TOTAL: ฿216.00*\n",
		);
	});
	it("pickup has no fee line and no address", () => {
		const t = summaryText({ ...base, items: [item()], fulfilment: "pickup", fee: 0 });
		expect(t).toContain("🍴 *Type:* PICKUP");
		expect(t).not.toContain("Delivery Fee");
		expect(t).not.toContain("Address");
		expect(t).toContain("💰 *TOTAL: ฿118.00*");
	});
});

describe("chatFor", () => {
	const ids = { admins: "A", staff: "S" };
	it("sends stock checks to Staff", () => expect(chatFor("stock", ids)).toBe("S"));
	it("sends everything else to Admins", () => {
		for (const k of ["fee", "slip", "cod", "handover", "addon", "feedback"] as const) expect(chatFor(k, ids)).toBe("A");
	});
});

describe("feedback", () => {
	it("is hands-free when no person typed during the order", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T09:00:00Z"])).toBe(true));
	it("is not hands-free when an admin typed", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T10:05:00Z"])).toBe(false));
	it("parses feedback payloads", () => {
		expect(parseFeedback("fb:abc:down")).toEqual({ draft: "abc", vote: "down" });
		expect(parseFeedback("fb:abc:maybe")).toBeNull();
	});
});

describe("Delivered for Messenger-bound deliveries (Damian, 2026-12-21)", () => {
	it("a delivery Pillow didn't take: delivered, photo, thanks", () =>
		expect(deliveredPlan({ order_type: "delivery", proof_path: "p.jpg" }, null)).toEqual(["delivered", "thanks"]));
	it("no photo, no photo step", () => expect(deliveredPlan({ order_type: "delivery", proof_path: null }, null)).toEqual(["delivered", "thanks"]));
	it("nothing for a takeaway Pillow didn't take", () => expect(deliveredPlan({ order_type: "takeaway", proof_path: null }, null)).toEqual([]));
	it("Pillow's hands-free order still asks for feedback", () =>
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: true, feedback: null })).toEqual(["delivered", "thanks", "feedback"]));
	it("no feedback twice, or after a person stepped in", () => {
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: true, feedback: "up" })).toEqual(["delivered", "thanks"]);
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: false, feedback: null })).toEqual(["delivered", "thanks"]);
	});
});

describe("greetingPicture", () => {
	it("gives the picture only when it is set and switched on", () => {
		expect(greetingPicture({ greeting: { path: "greeting/a.jpg", on: true } })).toBe("greeting/a.jpg");
		expect(greetingPicture({ greeting: { path: "greeting/a.jpg", on: false } })).toBeNull();
		expect(greetingPicture({ greeting: { path: null, on: true } })).toBeNull();
		expect(greetingPicture({})).toBeNull();
	});
});

describe("order page stock counts", () => {
	it("ignores an answer after the customer left", () => {
		expect(countApplies({ status: "stock_wait", source: "page" })).toBe(true);
		expect(countApplies({ status: "approval_wait", source: "page" })).toBe(true);
		for (const status of ["handover", "placed", "pay_wait", "collecting"]) expect(countApplies({ status, source: "page" })).toBe(false);
		expect(countApplies({ status: "stock_wait", source: "chat" })).toBe(false);
	});
});

describe("status messages (Damian, 2026-12-24)", () => {
	it("Ready tells takeaway and pickup customers to come", () => {
		expect(statusPlan({ order_type: "pickup", status: "ready", ride_link: null })).toEqual(["လာယူလို့ရပါပြီ"]);
		expect(statusPlan({ order_type: "takeaway", status: "ready", ride_link: null })).toEqual(["လာယူလို့ရပါပြီ"]);
	});
	it("Ready says nothing to delivery or dine-in", () => {
		expect(statusPlan({ order_type: "delivery", status: "ready", ride_link: null })).toEqual([]);
		expect(statusPlan({ order_type: "dine_in", status: "ready", ride_link: null })).toEqual([]);
	});
	it("Out for delivery carries the ride link on the next line", () => {
		expect(statusPlan({ order_type: "delivery", status: "out_for_delivery", ride_link: "https://bolt.eu/r/x" })).toEqual(["လာပို့နေပါပြီရှင့်\nhttps://bolt.eu/r/x"]);
		expect(statusPlan({ order_type: "delivery", status: "out_for_delivery", ride_link: null })).toEqual(["လာပို့နေပါပြီရှင့်"]);
	});
	it("the photo is no longer a delivered step", () =>
		expect(deliveredPlan({ order_type: "delivery", proof_path: "x.jpg" }, { hands_free: true, feedback: null })).toEqual(["delivered", "thanks", "feedback"]));
});

describe("Telegram buttons (Damian, 2026-12-24)", () => {
	it("reads Approve and Paid only", () => {
		expect(parseCallback("a:abc")).toEqual({ kind: "approve", draft: "abc" });
		expect(parseCallback("p:abc")).toEqual({ kind: "paid", draft: "abc" });
		for (const old of ["x:abc", "s:d1:0:y", "f:d1:29", "q:d1:0:3", "c:abc", "k:s:abc"]) expect(parseCallback(old)).toBeNull();
	});
	it("keeps button data under Telegram's 64 bytes", () => expect(`a:${"5b000000-0000-0000-0000-000000000001"}`.length).toBeLessThanOrEqual(64));
});

describe("tapPlan: who may tap and when (Damian, 2026-12-24)", () => {
	const approve = { kind: "approve" as const, draft: "d" };
	const paid = { kind: "paid" as const, draft: "d" };
	it("ignores taps outside the Admins group", () => {
		expect(tapPlan(approve, "STAFF", "ADMINS", "approval_wait")).toBe("ignore");
		expect(tapPlan(paid, "OTHER", "ADMINS", "slip_wait")).toBe("ignore");
	});
	it("acts while the request waits for that button", () => {
		expect(tapPlan(approve, "ADMINS", "ADMINS", "approval_wait")).toBe("approve");
		expect(tapPlan(paid, "ADMINS", "ADMINS", "slip_wait")).toBe("paid");
	});
	it("says Already handled once it moved on or was cancelled", () => {
		for (const status of ["pay_wait", "slip_wait", "placed", "cancelled", "expired", null]) expect(tapPlan(approve, "ADMINS", "ADMINS", status)).toBe("handled");
		for (const status of ["approval_wait", "pay_wait", "placed", "cancelled", null]) expect(tapPlan(paid, "ADMINS", "ADMINS", status)).toBe("handled");
	});
	it("an unset Admins id never matches", () => expect(tapPlan(approve, "", "", "approval_wait")).toBe("ignore"));
});
