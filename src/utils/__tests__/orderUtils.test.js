import { describe, expect, it } from "vitest";
import { generateOrderDetailsText } from "../orderUtils";

// The Copy order button's text: what customers get as their receipt.
const line = { name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", unit_price: 59, quantity: 2 };
describe("generateOrderDetailsText", () => {
	it("a delivery shows the address, fee and total", () => {
		const t = generateOrderDetailsText({ cart: [line], customerInfo: { name: "Ko Test", address: "The Rich" }, orderType: "delivery", subtotal: 118, discountAmount: 0, deliveryFee: 29, totalAmount: 147 });
		for (const part of ["Ko Test", "The Rich", "2 x ฿59 = *฿118*", "Delivery Fee: +฿29.00", "TOTAL: ฿147.00"]) expect(t).toContain(part);
	});
	it("a pickup has no fee line and no address", () => {
		const t = generateOrderDetailsText({ cart: [line], customerInfo: { name: "Ko Test", address: null }, orderType: "pickup", subtotal: 118, discountAmount: 0, deliveryFee: 0, totalAmount: 118 });
		expect(t).not.toMatch(/Delivery Fee|Address/);
	});
});
