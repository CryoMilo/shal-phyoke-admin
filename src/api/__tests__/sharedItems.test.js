import { beforeEach, expect, it, vi } from "vitest";

const log = vi.hoisted(() => []);
vi.mock("../requests", () => ({ posAct: vi.fn(async (route, body) => void log.push([route, body])) }));
vi.mock("../../services/supabase", () => ({
	supabase: {
		from: (table) => {
			const q = { then: (ok) => ok({ data: { id: "s1" }, error: null }) };
			for (const m of ["update", "insert", "delete", "eq", "select", "single"]) q[m] = (v) => (["update", "insert"].includes(m) && log.push([table, m, v]), q);
			return q;
		},
	},
}));
import { saveSharedItem } from "../sharedItems";

const item = { id: "s1", name_burmese: "A", name_english: "", in_stock: true, counted: true, refill: true, dish_ids: [] };
beforeEach(() => void (log.length = 0));

it("saves the switches first, then the count through Pillow, so waiting orders hear it", async () => {
	await saveSharedItem({ ...item, stock_count: null });
	expect(log[0]).toEqual(["shared_items", "update", expect.objectContaining({ counted: true, refill: true })]);
	expect(log.at(-1)).toEqual(["stock", { item: "s1", action: "set", n: null }]);
});
it("a count nobody changed is not sent; nor one of an item no longer counted", async () => {
	await saveSharedItem(item);
	await saveSharedItem({ ...item, counted: false, refill: false, stock_count: 5 });
	expect(log.some(([r]) => r === "stock")).toBe(false);
});
it("the safe number is saved with the item, none when it is not counted", async () => {
	await saveSharedItem({ ...item, safe_count: 4 });
	expect(log[0][2]).toMatchObject({ safe_count: 4 });
	log.length = 0;
	await saveSharedItem({ ...item, safe_count: undefined });
	expect(log[0][2]).toMatchObject({ safe_count: null });
});
