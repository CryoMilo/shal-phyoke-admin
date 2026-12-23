import { describe, expect, it } from "vitest";
import { reorderLines } from "../logic";

// Today's menu as the page has it (visible for this part of the day).
const curry = { id: "curry", name_burmese: "ကြက်သားဟင်း", price: 60, left: null, extras: [{ id: "egg", name_burmese: "ကြက်ဥ", price: 10 }], steps: [] };
const set = {
	id: "set", name_burmese: "Set C", price: 135, left: null, extras: [],
	steps: [{ id: "s1", min: 1, max: 1, options: [{ id: "chicken", price: 0 }, { id: "pork", price: 5 }] }],
};
const tea = { id: "tea", name_burmese: "လက်ဖက်ရည်", price: 25, left: 2, extras: [], steps: [] };
const items = [curry, set, tea];
const line = (o) => ({ quantity: 1, note: null, extras: [], choices: [], name: "old", english: null, ...o });

describe("order again", () => {
	it("puts the lines back at today's prices, with notes, add-ons and choices", () => {
		const { lines, left } = reorderLines([line({ menu_item_id: "curry", quantity: 2, note: "less spicy", extras: [{ menu_item_id: "egg", quantity: 1 }] }), line({ menu_item_id: "set", choices: [{ step_id: "s1", menu_item_id: "pork" }] })], items, []);
		expect(left).toEqual([]);
		expect(lines.map((l) => ({ ...l, key: undefined }))).toEqual([
			{ menu_item_id: "curry", quantity: 2, note: "less spicy", extras: [{ menu_item_id: "egg", quantity: 1 }], choices: [], unit: 70, key: undefined },
			{ menu_item_id: "set", quantity: 1, note: null, extras: [], choices: [{ step_id: "s1", menu_item_id: "pork" }], unit: 140, key: undefined },
		]);
	});
	it("leaves out a dish that is not on today's menu, sold out, off or held", () => {
		const out = [line({ menu_item_id: "gone", name: "ပဲဟင်း" }), line({ menu_item_id: "curry" })];
		expect(reorderLines(out, items, []).left.map((l) => l.name)).toEqual(["ပဲဟင်း"]);
		expect(reorderLines([line({ menu_item_id: "tea" })], [{ ...tea, left: 0 }], []).left).toHaveLength(1);
		expect(reorderLines([line({ menu_item_id: "tea" })], [{ ...tea, held: true }], []).left).toHaveLength(1);
		expect(reorderLines([line({ menu_item_id: "tea" })], [{ ...tea, is_active: false }], []).left).toHaveLength(1);
	});
	it("leaves out a combo whose picked kind is gone, without swapping it", () => {
		const { lines, left } = reorderLines([line({ menu_item_id: "set", choices: [{ step_id: "s1", menu_item_id: "beef" }] })], items, []);
		expect(lines).toEqual([]);
		expect(left).toHaveLength(1);
	});
	it("drops an add-on that is gone and names it", () => {
		const { lines, dropped } = reorderLines([line({ menu_item_id: "curry", extras: [{ menu_item_id: "bean", quantity: 1, name: "ပဲ" }] })], items, []);
		expect(lines[0].extras).toEqual([]);
		expect(dropped).toEqual(["ပဲ"]);
	});
	it("cuts the count to what is left, counting what is already in the cart", () => {
		const { lines } = reorderLines([line({ menu_item_id: "tea", quantity: 3 })], items, [{ menu_item_id: "tea", quantity: 1 }]);
		expect(lines[0].quantity).toBe(1);
	});
});
