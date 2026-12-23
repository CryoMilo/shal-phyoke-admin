import { describe, it, expect } from "vitest";
import { combineBlock } from "../combineRules";

const order = (over = {}) => ({
	id: "a",
	order_type: "delivery",
	pos_order_status: "pending",
	payment_status: "paid",
	payment_method: "qr",
	discount_amount: 0,
	delivery_trip_id: null,
	...over,
});

describe("combineBlock", () => {
	it("lets two open orders paid the same way combine", () => {
		expect(combineBlock(order(), order({ id: "b", pos_order_status: "out_for_delivery" }))).toBeNull();
		expect(combineBlock(order({ payment_status: "unpaid", payment_method: null }), order({ id: "b", payment_status: "unpaid", payment_method: null }))).toBeNull();
	});

	it("says why when the payments differ", () => {
		expect(combineBlock(order(), order({ id: "b", payment_method: "cash" }))).toBe("Paid by cash, not QR");
		expect(combineBlock(order(), order({ id: "b", payment_status: "unpaid", payment_method: null }))).toBe("Not paid yet");
		expect(combineBlock(order({ payment_status: "unpaid", payment_method: null }), order({ id: "b" }))).toBe("Already paid");
	});

	it("keeps takeaway and delivery apart, and an order off itself", () => {
		expect(combineBlock(order(), order({ id: "b", order_type: "takeaway" }))).toBe("Takeaway, not delivery");
		expect(combineBlock(order(), order())).toBe("Same order");
	});

	it("keeps a pickup apart from a takeaway or a delivery", () => {
		expect(combineBlock(order(), order({ id: "b", order_type: "pickup" }))).toBe("Pickup, not delivery");
		expect(combineBlock(order({ order_type: "pickup" }), order({ id: "b", order_type: "takeaway" }))).toBe("Takeaway, not pickup");
		expect(combineBlock(order({ order_type: "pickup" }), order({ id: "b", order_type: "pickup" }))).toBeNull();
	});

	it("keeps different customers apart", () => {
		expect(combineBlock(order({ customer_name: "Minzayya" }), order({ id: "b", customer_name: "Nandar" }))).toBe("Another customer");
		expect(combineBlock(order({ customer_id: "c1" }), order({ id: "b", customer_id: "c2" }))).toBe("Another customer");
		expect(combineBlock(order({ customer_name: "minzayya " }), order({ id: "b", customer_name: "Minzayya" }))).toBeNull();
	});

	it("keeps an order on its own trip", () => {
		expect(combineBlock(order({ delivery_trip_id: "t1" }), order({ id: "b" }))).toBe("On a trip of its own");
		expect(combineBlock(order({ delivery_trip_id: "t1" }), order({ id: "b", delivery_trip_id: "t1" }))).toBeNull();
	});
});
