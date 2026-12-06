import { describe, it, expect } from "vitest";
import { regularCategories, regularItemsByCategory, activeFixedCombos } from "../menuSelectors";

const items = [
	{ id: "1", name_burmese: "Salad A", category: "Salad", is_regular: true, is_active: true },
	{ id: "2", name_burmese: "Salad B", category: "Salad", is_regular: false, is_active: true },
	{ id: "3", name_burmese: "Rice A", category: "Rice", is_regular: true, is_active: true },
	{ id: "4", name_burmese: "Combo Fixed", category: "Noodles", is_regular: true, is_active: true, is_combo: true },
];

describe("menuSelectors", () => {
	it("returns the regular categories, sorted", () => {
		expect(regularCategories(items)).toEqual(["Noodles", "Rice", "Salad"]);
	});

	it("returns regular items of a category", () => {
		expect(regularItemsByCategory(items, "Salad").map((i) => i.name_burmese)).toEqual(["Salad A"]);
		expect(regularItemsByCategory(items, "Rice").map((i) => i.name_burmese)).toEqual(["Rice A"]);
	});

	it("returns the combos", () => {
		expect(activeFixedCombos(items).map((i) => i.id)).toEqual(["4"]);
	});
});
