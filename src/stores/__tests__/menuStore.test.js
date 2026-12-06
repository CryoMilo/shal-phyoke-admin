import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock the supabase service BEFORE importing the store
vi.mock("../../services/supabase", () => ({
	supabase: {
		from: vi.fn(),
	},
}));

import useMenuStore from "../menuStore";

describe("menuStore.js - Menu queries and category filters", () => {
	beforeEach(() => {
		useMenuStore.setState({
			allMenuItems: [
				{ id: "1", name_burmese: "Salad A", category: "Salad", is_regular: true, is_active: true },
				{ id: "2", name_burmese: "Salad B", category: "Salad", is_regular: false, is_active: true },
				{ id: "3", name_burmese: "Rice A", category: "Rice", is_regular: true, is_active: true },
				{ id: "4", name_burmese: "Combo Fixed", category: "Combo", is_regular: true, is_active: true, is_combo: true, combo_type: "fixed" },
			],
		});
	});

	it("returns correct regular categories", () => {
		const categories = useMenuStore.getState().getRegularCategories();
		expect(categories).toContain("Salad");
		expect(categories).toContain("Rice");
		expect(categories).toContain("Combo");
	});

	it("returns regular items filtered by category", () => {
		const saladItems = useMenuStore.getState().getRegularItemsByCategory("Salad");
		expect(saladItems.length).toBe(1);
		expect(saladItems[0].name_burmese).toBe("Salad A");

		const riceItems = useMenuStore.getState().getRegularItemsByCategory("Rice");
		expect(riceItems.length).toBe(1);
		expect(riceItems[0].name_burmese).toBe("Rice A");
	});

	it("returns active fixed combos", () => {
		const fixedCombos = useMenuStore.getState().getActiveFixedCombos();
		expect(fixedCombos.length).toBe(1);
		expect(fixedCombos[0].id).toBe("4");
	});
});

import { supabase } from "../../services/supabase";
import { isBaseItemAvailable } from "../../utils/menuAvailabilityUtils";

// A thenable query builder: every chained call returns itself; awaiting it gives { data, error }.
const query = (data) => {
	const q = { then: (resolve) => resolve({ data, error: null }) };
	for (const m of ["select", "eq", "order", "is", "in"]) q[m] = () => q;
	return q;
};

describe("menuStore.fetchAllMenuItems - structured extras and combo members", () => {
	beforeEach(() => {
		const tables = {
			menu_items: [
				{ id: "a", name_burmese: "A-mm", category: "Rice", is_active: true, archived_at: null },
				{ id: "b", name_burmese: "B-mm", category: "Noodles", is_active: true, archived_at: null, requires_addon: true },
				{ id: "c", name_burmese: "C-mm", category: "Rice", is_active: true, archived_at: null, is_combo: true },
				{ id: "e", name_burmese: "E-mm", name_english: "E", category: "Extra", is_active: true, archived_at: null },
				{ id: "x", name_burmese: "Old-mm", category: "Rice", is_active: false, archived_at: "2026-12-06T00:00:00Z" },
			],
			menu_item_extras: [
				{ id: "link1", menu_item_id: "b", extra_item_id: "e", additional_price: 10, max_quantity: 2, is_active: true,
				  extra_item: { id: "e", name_burmese: "E-mm", name_english: "E", is_active: true } },
			],
			combo_members: [{ combo_id: "c", member_item_id: "a", quantity: 1, position: 1 }],
		};
		supabase.from.mockImplementation((t) => query(tables[t]));
	});

	it("leaves archived items out of the menu and keeps them for the Archived filter", async () => {
		await useMenuStore.getState().fetchAllMenuItems();
		const { allMenuItems, archivedMenuItems } = useMenuStore.getState();
		expect(allMenuItems.map((i) => i.id)).not.toContain("x");
		expect(archivedMenuItems.map((i) => i.id)).toEqual(["x"]);
	});

	it("gives each item structured extras", async () => {
		await useMenuStore.getState().fetchAllMenuItems();
		const b = useMenuStore.getState().allMenuItems.find((i) => i.id === "b");
		expect(b.extras).toEqual([
			{ id: "e", name_burmese: "E-mm", name_english: "E", unit_price: 10, max_quantity: 2, is_active: true },
		]);
	});

	it("reads combo members from the combo_members table", async () => {
		await useMenuStore.getState().fetchAllMenuItems();
		const c = useMenuStore.getState().allMenuItems.find((i) => i.id === "c");
		expect(c.combo_members).toEqual([{ menu_item_id: "a", name_burmese: "A-mm", quantity: 1, position: 1 }]);
	});

	it("an item that requires an add-on with no active extras is unavailable", () => {
		expect(isBaseItemAvailable({ is_active: true, requires_addon: true, extras: [] })).toBe(false);
		expect(isBaseItemAvailable({ is_active: true, requires_addon: true, extras: [{ id: "e", is_active: true }] })).toBe(true);
		expect(isBaseItemAvailable({ is_active: true, requires_addon: false, extras: [] })).toBe(true);
	});
});
