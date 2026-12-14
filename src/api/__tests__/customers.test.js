import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { listCustomers, searchCustomers } from "../customers";

const recorder = () => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve({ data: [], error: null }).then(res, rej) };
	for (const m of ["select", "gt", "or", "order", "range"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	supabase.from.mockReturnValue(q);
	return calls;
};

describe("api/customers listCustomers", () => {
	it.each([
		["last_order_at", ["order", "last_order_at", { ascending: false, nullsFirst: false }]],
		["total_orders", ["order", "total_orders", { ascending: false, nullsFirst: false }]],
		["name", ["order", "name", { ascending: true, nullsFirst: false }]],
		[undefined, ["order", "last_order_at", { ascending: false, nullsFirst: false }]],
	])("sort %s orders with never-ordered customers last", async (sortBy, expected) => {
		const calls = recorder();
		await listCustomers({ search: "", sortBy, onlyRepeat: false, offset: 0 });
		expect(calls).toContainEqual(expected);
	});

	it("pages by offset, 50 at a time, with search and the repeat filter on the server", async () => {
		const calls = recorder();
		await listCustomers({ search: " ma ", sortBy: "name", onlyRepeat: true, offset: 100 });
		expect(calls).toContainEqual(["range", 100, 149]);
		expect(calls).toContainEqual(["gt", "total_orders", 1]);
		expect(calls).toContainEqual(["or", "name.ilike.%ma%,phone.ilike.%ma%,building_info.ilike.%ma%"]);
	});

	it("search drops commas and brackets so the filter can't break", async () => {
		const calls = recorder();
		await listCustomers({ search: "Rich Park (B), 5" });
		expect(calls).toContainEqual(["or", "name.ilike.%Rich Park  B   5%,phone.ilike.%Rich Park  B   5%,building_info.ilike.%Rich Park  B   5%"]);
	});

	it("searchCustomers skips a blank query and asks the RPC for 8 rows", async () => {
		expect(await searchCustomers("  ")).toEqual([]);
		expect(supabase.rpc).not.toHaveBeenCalled();
		supabase.rpc.mockResolvedValue({ data: [{ id: "c1", building_info: "B2" }], error: null });
		expect(await searchCustomers(" Ma ")).toEqual([{ id: "c1", building_info: "B2" }]);
		expect(supabase.rpc).toHaveBeenCalledWith("search_customers", { p_query: "Ma", p_limit: 8 });
	});
});
