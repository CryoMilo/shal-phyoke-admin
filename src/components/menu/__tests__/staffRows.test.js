import { describe, it, expect } from "vitest";
import { staffMenu, staffSearch } from "../staffRows";

const dish = (id, o) => ({ id, name_burmese: id, name_english: `${id} english`, category: "Noodles", is_regular: true, is_combo: false, is_active: true, requires_stock_check: false, shared_ids: [], out_by: [], left: null, safe_count: null, safe_sold: null, ...o });
const shared = (id, o) => ({ id, name_burmese: id, in_stock: true, counted: false, left: null, state: null, uses: {}, safe_count: null, safe_sold: null, ...o });
const names = (rows) => rows.map((r) => r.name);

describe("the staff Menu page's list", () => {
	it("shows each thing once: sold out, counted, a shared item, or in its category", () => {
		const m = staffMenu(
			[dish("tofu", { requires_stock_check: true }), dish("shan"), dish("tea", { category: "Salad", is_active: false }), dish("rice", { category: "Rice" }), dish("set", { is_combo: true })],
			[shared("drum", { counted: true, left: 6, state: "ok" }), shared("peas")]
		);
		expect(names(m.out)).toEqual(["tea"]);
		expect(names(m.counts)).toEqual(["tofu"]);
		expect(names(m.shared)).toEqual(["drum", "peas"]);
		expect(m.folds.map((f) => [f.name, names(f.rows)])).toEqual([["Rice", ["rice"]], ["Noodles", ["shan"]], ["Combos", ["set"]]]);
	});

	it("puts what needs a count first, then the fewest left, then Cooking and Plenty", () => {
		const c = { requires_stock_check: true };
		const m = staffMenu(
			[dish("plenty", { ...c, safe_count: 3, safe_sold: 1 }), dish("ten", { ...c, left: 10 }), dish("asked", { ...c, safe_count: 3, safe_sold: 3 }), dish("two", { ...c, left: 2 })],
			[shared("switch"), shared("cook", { counted: true, refill: true, left: 0, state: "cooking" }), shared("six", { counted: true, left: 6 }), shared("new", { counted: true })]
		);
		expect(m.counts.map((r) => [r.name, r.show])).toEqual([["asked", "count"], ["two", "left"], ["ten", "left"], ["plenty", "plenty"]]);
		expect(m.shared.map((r) => [r.name, r.show])).toEqual([["new", "count"], ["six", "left"], ["cook", "cooking"], ["switch", null]]);
		expect(m.out).toEqual([]);
	});

	it("a count of 0 is sold out and asks for a number to come back; a switched off dish does not", () => {
		const m = staffMenu([dish("egg", { requires_stock_check: true, left: 0 }), dish("tea", { is_active: false })], [shared("drum", { counted: true, left: 0, state: "out" })]);
		expect(m.out.map((r) => [r.name, r.recount, r.off])).toEqual([["drum", true, false], ["egg", true, false], ["tea", false, true]]);
		expect(m.out[0].sub).toBe("Ran out");
	});

	it("a shared item that is out is listed once with how many dishes go with it; those dishes say why", () => {
		const m = staffMenu([dish("a", { shared_ids: ["pork"], out_by: ["pork"] }), dish("b", { shared_ids: ["pork"], out_by: ["pork"] })], [shared("pork", { in_stock: false })]);
		expect(m.out.map((r) => [r.name, r.sub])).toEqual([["pork", "2 dishes are off with it"]]);
		expect(m.folds[0].rows.map((r) => r.held)).toEqual(["pork", "pork"]);
	});

	it("a dish needing more than what is left of its counted item is held; not while it cooks", () => {
		const two = dish("two", { shared_ids: ["drum"] });
		const at = (o) => staffMenu([two], [shared("drum", { counted: true, uses: { two: 2 }, ...o })]).folds[0].rows[0].held;
		expect(at({ left: 1, state: "ok" })).toBe("drum");
		expect(at({ left: 2, state: "ok" })).toBe("");
		expect(at({ left: 0, state: "cooking" })).toBe("");
		expect(at({ left: null })).toBe("");
	});

	it("a dish counted through its shared item is not counted again", () => {
		const m = staffMenu([dish("fried", { requires_stock_check: true, shared_ids: ["drum"], left: 6 })], [shared("drum", { counted: true, left: 6, state: "ok" })]);
		expect(names(m.counts)).toEqual([]);
		expect(names(m.shared)).toEqual(["drum"]);
		expect(names(m.folds[0].rows)).toEqual(["fried"]);
	});

	it("search looks everywhere, in Burmese or English", () => {
		const m = staffMenu([dish("shan"), dish("tea", { is_active: false }), dish("tofu", { requires_stock_check: true })], [shared("peas")]);
		expect(names(staffSearch(m, "T"))).toEqual(["tea", "tofu"]);
		expect(names(staffSearch(m, "shan eng"))).toEqual(["shan"]);
		expect(names(staffSearch(m, "pea"))).toEqual(["peas"]);
		expect(staffSearch(m, "zzz")).toEqual([]);
	});
});
