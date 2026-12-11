import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { listMenuItems, deleteMenuItem } from "../menu";
import { isBaseItemAvailable } from "../../utils/menuAvailabilityUtils";

// A thenable query builder: every chained call returns itself; awaiting it gives { data, error }.
const query = (data, error = null) => {
	const q = { then: (resolve, reject) => Promise.resolve({ data, error }).then(resolve, reject) };
	for (const m of ["select", "eq", "order", "is", "in", "delete", "update", "insert", "maybeSingle", "single"]) q[m] = () => q;
	return q;
};

describe("api/menu listMenuItems", () => {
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
			combo_steps: [
				{ id: "s1", combo_id: "c", label: "Main", min_pick: 1, max_pick: 1, position: 1,
				  combo_step_options: [{ menu_item_id: "a", extra_price: "0.00", quantity: 1, is_default: true, position: 1 }] },
			],
		};
		supabase.from.mockImplementation((t) => query(tables[t]));
	});

	it("splits archived items out of the live menu", async () => {
		const { active, archived } = await listMenuItems();
		expect(active.map((i) => i.id)).not.toContain("x");
		expect(archived.map((i) => i.id)).toEqual(["x"]);
	});

	it("gives each item structured extras", async () => {
		const b = (await listMenuItems()).active.find((i) => i.id === "b");
		expect(b.extras).toEqual([
			{ id: "e", name_burmese: "E-mm", name_english: "E", unit_price: 10, max_quantity: 2, is_active: true },
		]);
	});

	it("reads combo steps with their dishes", async () => {
		const c = (await listMenuItems()).active.find((i) => i.id === "c");
		expect(c.combo_steps).toEqual([
			{ id: "s1", label: "Main", min_pick: 1, max_pick: 1, position: 1,
			  options: [{ menu_item_id: "a", name_burmese: "A-mm", name_english: undefined, extra_price: 0, quantity: 1, is_default: true }] },
		]);
	});

	it("an item that requires an add-on with no active extras is unavailable", () => {
		expect(isBaseItemAvailable({ is_active: true, requires_addon: true, extras: [] })).toBe(false);
		expect(isBaseItemAvailable({ is_active: true, requires_addon: true, extras: [{ id: "e", is_active: true }] })).toBe(true);
		expect(isBaseItemAvailable({ is_active: true, requires_addon: false, extras: [] })).toBe(true);
	});

	it("deleting an item with sales history says to archive it", async () => {
		supabase.from.mockImplementation(() => query(null, { code: "23503", message: "fk" }));
		await expect(deleteMenuItem("a")).rejects.toThrow("This item has sales history. Archive it instead.");
	});
});
