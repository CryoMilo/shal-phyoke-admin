import { describe, expect, it } from "vitest";
import { heroOf } from "../hero";

const order = (over) => ({ order_type: "delivery", status: "pending", provider: "in_house", payment_status: "paid", kitchen: [], created_at: "2026-12-24T05:00:00Z", ...over });

// The big status, shared by the status link and the Order App's ongoing orders (Damian, 2026-12-24).
describe("heroOf", () => {
	it("cooking: yellow, with the minutes left", () => {
		expect(heroOf(order(), "en")).toMatchObject({ key: "cooking", tone: "y", title: "Your food is cooking", eta: expect.stringMatching(/^About \d+–\d+ min$/) });
	});
	it("on the way: peach, when it left the shop in Bangkok time, no minutes", () => {
		const h = heroOf(order({ status: "out_for_delivery", out_for_delivery_at: "2026-12-24T05:02:00Z" }), "en");
		expect(h).toMatchObject({ key: "on_the_way", tone: "b", eta: null });
		expect(h.sub).toContain("12:02");
	});
	it("handed over: green", () => {
		expect(heroOf(order({ status: "out_for_delivery", delivered_at: "2026-12-24T05:20:00Z" }), "my")).toMatchObject({ key: "delivered", tone: "g", eta: null });
	});
});
