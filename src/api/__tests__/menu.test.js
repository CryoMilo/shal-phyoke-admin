import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { listMenuItems, deleteMenuItem, withStock } from "../menu";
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
				{ id: "d", name_burmese: "D-mm", category: "Rice", is_active: true, archived_at: null },
				{ id: "t", name_burmese: "T-mm", category: "Extra", is_active: true, archived_at: null },
			],
			shared_items: [
				{ id: "s-drum", name_burmese: "ကြက်ပေါင်", name_english: "Drumsticks", in_stock: false },
				{ id: "s-dough", name_burmese: "အီကြာ", name_english: "Dough stick", in_stock: true, counted: true },
			],
			menu_item_shared_items: [
				{ menu_item_id: "d", shared_item_id: "s-drum" },
				{ menu_item_id: "d", shared_item_id: "s-dough", uses: 2 },
				{ menu_item_id: "a", shared_item_id: "s-dough" },
				{ menu_item_id: "t", shared_item_id: "s-drum" },
			],
			menu_item_extras: [
				{ id: "link1", menu_item_id: "b", extra_item_id: "e", additional_price: 10, max_quantity: 2, is_active: true,
				  extra_item: { id: "e", name_burmese: "E-mm", name_english: "E", is_active: true } },
				{ id: "link2", menu_item_id: "b", extra_item_id: "t", additional_price: 10, max_quantity: 1, is_active: true,
				  extra_item: { id: "t", name_burmese: "T-mm", name_english: "T", is_active: true } },
			],
			combo_steps: [
				{ id: "s1", combo_id: "c", label: "Main", min_pick: 1, max_pick: 1, position: 1,
				  combo_step_options: [{ menu_item_id: "a", extra_price: "0.00", quantity: 1, is_default: true, position: 1 }] },
			],
		};
		supabase.from.mockImplementation((t) => query(tables[t]));
	});

	// stock_left(): what each counted source has.
	const row = (kind, source_id, left, more) => ({ kind, source_id, left, count: 8, kept: 0, state: left ? "ok" : "done", cook_until: null, ...more });
	const counted = async (...rows) => {
		const m = withStock(await listMenuItems(), rows);
		return { by: (id) => m.active.find((i) => i.id === id), shared: (id) => m.shared.find((s) => s.id === id) };
	};
	it("a counted shared item limits each dish by how many it uses; a dish can count itself", async () => {
		const { by, shared } = await counted(row("shared", "s-dough", 5), row("dish", "b", 0, { kept: 2 }));
		expect([by("a").left, by("d").left]).toEqual([5, 2]); // d uses 2 dough sticks each
		expect(by("b")).toMatchObject({ left: 0, kept: 2, out: "today" });
		expect(by("e")).toMatchObject({ left: null, kept: 0, cook_until: null, out: null });
		expect(shared("s-dough")).toMatchObject({ left: 5, uses: { a: 1, d: 2 } });
	});
	it("a dish whose shared items are not counted counts itself", async () => {
		expect((await counted(row("dish", "t", 3))).by("t").left).toBe(3);
		expect((await counted(row("dish", "a", 3))).by("a").left).toBeNull(); // the dough stick is counted: its count is asked
	});
	it("while an item cooks its dishes can be sold; ran out and not answered yet, they can't", async () => {
		const until = "2026-12-25T10:00:00Z";
		const cooking = await counted(row("shared", "s-dough", 0, { state: "cooking", cook_until: until }));
		expect(cooking.by("d")).toMatchObject({ left: null, cook_until: until, out: null });
		expect(cooking.shared("s-dough")).toMatchObject({ state: "cooking", cook_until: until });
		expect((await counted(row("shared", "s-dough", 0, { state: "out" }))).by("a")).toMatchObject({ left: 0, out: "soon" });
	});
	it("puts what is sold of its safe number on a dish and a shared item", async () => {
		const menu = { active: [{ id: "a", shared_ids: [] }, { id: "b", shared_ids: [] }], archived: [], shared: [{ id: "s" }] };
		const m = withStock(menu, [], [{ kind: "dish", source_id: "a", sold: 2 }, { kind: "shared", source_id: "s", sold: 1 }]);
		expect(m.active.map((i) => i.safe_sold)).toEqual([2, null]);
		expect(m.shared[0].safe_sold).toBe(1);
	});
	it("without the counts yet, nothing is limited", async () => {
		const m = withStock(await listMenuItems(), undefined);
		expect(m.active.every((i) => i.left === null && i.out === null)).toBe(true);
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

	it("a dish is held off by each shared item that is out", async () => {
		const { active, shared } = await listMenuItems();
		const d = active.find((i) => i.id === "d");
		expect(d.out_by).toEqual(["ကြက်ပေါင်"]);
		expect(d.shared_ids).toEqual(["s-drum", "s-dough"]);
		expect(active.find((i) => i.id === "a").out_by).toEqual([]);
		expect(isBaseItemAvailable(d)).toBe(false);
		expect(isBaseItemAvailable(active.find((i) => i.id === "a"))).toBe(true);
		expect(shared.find((s) => s.id === "s-drum").dish_ids).toEqual(["d", "t"]);
	});

	it("a topping held off by a shared item leaves the topping choices", async () => {
		const b = (await listMenuItems()).active.find((i) => i.id === "b");
		expect(b.extras.map((x) => x.id)).toEqual(["e"]);
	});

	it("deleting an item with sales history says to archive it", async () => {
		supabase.from.mockImplementation(() => query(null, { code: "23503", message: "fk" }));
		await expect(deleteMenuItem("a")).rejects.toThrow("This item has sales history. Archive it instead.");
	});
});
