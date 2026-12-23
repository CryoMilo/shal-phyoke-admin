import { describe, it, expect } from "vitest";
import { filterHistory, labelRefunds, orderTypeName, orderTitle } from "../orderLines";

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

	it("search finds an order by a dish on it, in Burmese or English", () => {
		const withDish = [
			{ id: "a", order_lines: [{ kind: "item", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga" }] },
			{ id: "b", order_lines: [{ kind: "item", name_burmese: "ထမင်းကြော်", name_english: "Fried rice" }] },
		];
		expect(filterHistory(withDish, { search: "mohin" }).map((o) => o.id)).toEqual(["a"]);
		expect(filterHistory(withDish, { search: "ထမင်း" }).map((o) => o.id)).toEqual(["b"]);
	});

	it("filters by order type and by payment", () => {
		const mixed = [
			{ id: "dc", order_type: "dine_in", payment_status: "paid", payment_method: "cash" },
			{ id: "tq", order_type: "takeaway", payment_status: "paid", payment_method: "qr" },
			{ id: "du", order_type: "delivery", payment_status: "unpaid", payment_method: null },
		];
		const ids = (f) => filterHistory(mixed, f).map((o) => o.id);
		expect(ids({ type: "takeaway" })).toEqual(["tq"]);
		expect(ids({ payment: "cash" })).toEqual(["dc"]);
		expect(ids({ payment: "qr" })).toEqual(["tq"]);
		expect(ids({ payment: "unpaid" })).toEqual(["du"]);
		expect(ids({ type: "all", payment: "all", status: "all" })).toEqual(["dc", "tq", "du"]);
	});

	it("labels a cancelled-and-refunded order as refunded", () => {
		const out = labelRefunds([
			{ id: "a", pos_order_status: "cancelled", payment_status: "refunded" },
			{ id: "b", pos_order_status: "cancelled", payment_status: "unpaid" },
		]);
		expect(out.map((o) => o.pos_order_status)).toEqual(["refunded", "cancelled"]);
	});

	it("labels an order combined into another as combined", () => {
		const out = labelRefunds([{ id: "c", pos_order_status: "cancelled", payment_status: "paid", combined_into: "o1" }]);
		expect(out[0].pos_order_status).toBe("combined");
	});
});

describe("itemLines", () => {
	it("lists a combo's dishes with their counts and notes apart from the line's own notes", async () => {
		const { itemLines } = await import("../orderLines");
		const [set] = itemLines({
			order_lines: [
				{ id: "c", kind: "item", position: 1, quantity: 1, name_burmese: "SET A", line_total: 99, note: "Takeaway" },
				{ id: "e", parent_line_id: "c", kind: "extra", position: 1, quantity: 1, name_burmese: "Egg", line_total: 10 },
				{ id: "m1", parent_line_id: "c", kind: "combo_member", position: 2, quantity: 1, name_burmese: "Mohinga", line_total: 0, note: "No onion" },
				{ id: "m2", parent_line_id: "c", kind: "combo_member", position: 3, quantity: 2, name_burmese: "Pe kyaw", line_total: 10, note: null },
			],
		});
		expect(set.total).toBe(119);
		expect(set.notes).toEqual(["Egg", "Takeaway"]);
		expect(set.members).toEqual([
			{ id: "m1", name_burmese: "Mohinga", quantity: 1, note: "No onion" },
			{ id: "m2", name_burmese: "Pe kyaw", quantity: 2, note: null },
		]);
	});
});

describe("pickup names", () => {
	it("is called Pickup, and an unnamed one is a Pickup order", () => {
		expect(orderTypeName("pickup")).toBe("Pickup");
		expect(orderTitle({ order_type: "pickup", table_number: null, customer_name: null })).toBe("Pickup order");
	});
});
