import { describe, it, expect } from "vitest";
import { orderTypesFor, menuCategories, itemsInCategory, searchMenu, cartCount, qtyByMenuItem, changeDue, canAdd } from "../newOrderLogic";

const items = [
	{ id: "a", category: "Rice", is_regular: true, is_combo: false, tags: ["day"] },
	{ id: "b", category: "Noodles", is_regular: true, is_combo: false, tags: ["night"] },
	{ id: "c", category: "Rice", is_regular: true, is_combo: false, tags: ["night", "day"] },
	{ id: "x", category: "Extra", is_regular: false, is_combo: false, tags: [] },
	{ id: "k", category: "Combos", is_regular: true, is_combo: true, tags: ["day"] },
];

describe("orderTypesFor", () => {
	it("gives staff Dine in, Takeaway and Pickup", () => {
		expect(orderTypesFor(false).map((t) => t.value)).toEqual(["dine_in", "takeaway", "pickup"]);
	});
	it("adds Delivery for admins", () => {
		expect(orderTypesFor(true)).toEqual([
			{ value: "dine_in", label: "Dine in" },
			{ value: "takeaway", label: "Takeaway" },
			{ value: "pickup", label: "Pickup" },
			{ value: "delivery", label: "Delivery" },
		]);
	});
});

describe("menu", () => {
	it("puts Combos first, then regular categories in order", () => {
		expect(menuCategories(items, false)).toEqual(["Combos", "Rice", "Noodles"]);
	});
	it("night mode hides day-only dishes and combos", () => {
		expect(menuCategories(items, true)).toEqual(["Noodles", "Rice"]);
		expect(itemsInCategory(items, "Rice", true).map((i) => i.id)).toEqual(["c"]);
	});
	it("lists a category's items and marks combos", () => {
		expect(itemsInCategory(items, "Rice", false).map((i) => i.id)).toEqual(["a", "c"]);
		expect(itemsInCategory(items, "Combos", false)).toEqual([{ ...items[4], isCombo: true }]);
	});
});

describe("cart", () => {
	const cart = [
		{ menu_item_id: "a", quantity: 2 },
		{ menu_item_id: "a", quantity: 1 },
		{ menu_item_id: "b", quantity: 1 },
	];
	it("counts every portion", () => expect(cartCount(cart)).toBe(4));
	it("adds up lines of the same dish", () => expect(qtyByMenuItem(cart)).toEqual({ a: 3, b: 1 }));
});

describe("changeDue", () => {
	it("is nothing before cash is typed", () => expect(changeDue(198, "")).toBeNull());
	it("gives the change", () => expect(changeDue(198, "500")).toEqual({ enough: true, amount: 302 }));
	it("gives what is still owed", () => expect(changeDue(198, "100")).toEqual({ enough: false, amount: 98 }));
});

describe("searchMenu", () => {
	const all = [
		{ id: "1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", aliases: ["mhk"], is_regular: true, category: "Noodles" },
		{ id: "2", name_burmese: "လက်ဖက်", name_english: "Tea leaf salad", is_regular: true, category: "Salad", tags: ["night"] },
		{ id: "3", name_burmese: "Set A", name_english: "Breakfast set", is_combo: true, category: "Noodles" },
		{ id: "4", name_burmese: "Hidden", name_english: "Mohinga addon", is_regular: false },
	];
	it("matches Burmese, English and search words, combos too, never add-ons", () => {
		expect(searchMenu(all, "MOHIN", false).map((i) => i.id)).toEqual(["1"]);
		expect(searchMenu(all, "mhk", false).map((i) => i.id)).toEqual(["1"]);
		expect(searchMenu(all, "လက်", false).map((i) => i.id)).toEqual(["2"]);
		expect(searchMenu(all, "breakfast", false)).toEqual([{ ...all[2], isCombo: true }]);
	});
	it("empty search shows nothing; night mode keeps only night dishes", () => {
		expect(searchMenu(all, "  ", false)).toEqual([]);
		expect(searchMenu(all, "a", true).map((i) => i.id)).toEqual(["2"]);
	});
});

describe("canAdd", () => {
	it("stops at the count left", () => {
		expect(canAdd({ left: 3 }, 2)).toBe(true);
		expect(canAdd({ left: 3 }, 3)).toBe(false);
	});
	it("a dish on hold for an order page customer can't be added", () => expect(canAdd({ left: 2, held: true }, 0)).toBe(false));
	it("an uncounted dish always can", () => expect(canAdd({ left: null }, 40)).toBe(true));
});
