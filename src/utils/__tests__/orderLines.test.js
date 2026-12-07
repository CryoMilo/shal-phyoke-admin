import { describe, it, expect } from "vitest";
import { filterHistory, labelRefunds } from "../orderLines";

const day = Array.from({ length: 80 }, (_, i) => ({
	id: `o${i}`,
	order_number: `A-${String(i).padStart(3, "0")}`,
	customer_name: i === 72 ? "Ma Hnin" : null,
	table_number: i % 10,
	pos_order_status: i % 2 ? "completed" : "cancelled",
}));

describe("order history helpers", () => {
	it("search finds an order past the 50th", () => {
		expect(filterHistory(day, { search: "hnin", status: "all" }).map((o) => o.id)).toEqual(["o72"]);
		expect(filterHistory(day, { search: "A-075", status: "all" }).map((o) => o.id)).toEqual(["o75"]);
	});

	it("filters by status and by table number", () => {
		expect(filterHistory(day, { search: "", status: "completed" })).toHaveLength(40);
		expect(filterHistory(day, { search: "7", status: "cancelled" }).every((o) => o.pos_order_status === "cancelled")).toBe(true);
	});

	it("labels a cancelled-and-refunded order as refunded", () => {
		const out = labelRefunds([
			{ id: "a", pos_order_status: "cancelled", payment_status: "refunded" },
			{ id: "b", pos_order_status: "cancelled", payment_status: "unpaid" },
		]);
		expect(out.map((o) => o.pos_order_status)).toEqual(["refunded", "cancelled"]);
	});
});
