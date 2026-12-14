import { describe, it, expect } from "vitest";
import { lineTotal, cartSubtotal, orderTotal, needsTrip } from "../orderMath";

describe("orderMath", () => {
	it("lineTotal adds extras per unit of the item", () => {
		expect(lineTotal({ unit_price: 40, quantity: 2, extras: [{ unit_price: 10, quantity: 1 }] })).toBe(100);
		expect(lineTotal({ unit_price: 50, quantity: 1 })).toBe(50);
	});

	it("lineTotal adds a combo's pick charges once per combo", () => {
		expect(lineTotal({ unit_price: 99, quantity: 2, choices: [{ extra_price: 10, quantity: 2 }, { extra_price: 0, quantity: 1 }] })).toBe(218);
	});

	it("cartSubtotal sums the lines", () => {
		expect(
			cartSubtotal([
				{ unit_price: 40, quantity: 2, extras: [{ unit_price: 10, quantity: 1 }] },
				{ unit_price: 50, quantity: 1, extras: [] },
			])
		).toBe(150);
	});

	it("orderTotal = subtotal - discount + delivery fee", () => {
		expect(orderTotal({ subtotal: 150, discount: 15, deliveryFee: 20 })).toBe(155);
		expect(orderTotal({ subtotal: 150 })).toBe(150);
	});

	it("needsTrip only for unassigned delivery orders", () => {
		expect(needsTrip({ order_type: "delivery" })).toBe(true);
		expect(needsTrip({ order_type: "delivery", delivery_trip_id: "t" })).toBe(false);
		expect(needsTrip({ order_type: "delivery", delivery_provider: "bolt" })).toBe(false);
		expect(needsTrip({ order_type: "dine_in" })).toBe(false);
	});
});
