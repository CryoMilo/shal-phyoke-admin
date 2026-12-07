import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { getDashboardData } from "../dashboard";

const table = (data) => {
	const q = { then: (res, rej) => Promise.resolve({ data, error: null }).then(res, rej) };
	for (const m of ["select", "in", "gte", "lte", "eq", "order"]) q[m] = () => q;
	return q;
};

describe("api/dashboard getDashboardData", () => {
	it("reads the Bangkok day's sales and returns all four parts", async () => {
		const rows = { orders: [{ id: "o" }], daily_expenses: [{ id: "e" }], monthly_overheads: [{ id: "m" }] };
		supabase.from.mockImplementation((t) => table(rows[t]));
		supabase.rpc.mockResolvedValue({ data: [{ item: "A" }], error: null });
		const day = new Date("2026-12-07T20:00:00Z"); // the 8th in Bangkok
		expect(await getDashboardData(day)).toEqual({
			orders: [{ id: "o" }],
			salesByItem: [{ item: "A" }],
			expenses: [{ id: "e" }],
			overheads: [{ id: "m" }],
		});
		expect(supabase.rpc).toHaveBeenCalledWith("sales_by_item", { p_from: "2026-12-08", p_to: "2026-12-08" });
	});

	it("a failed expenses or overheads read leaves that part empty, as before", async () => {
		supabase.from.mockImplementation((t) =>
			t === "orders" ? table([]) : { ...table(null), then: (res, rej) => Promise.resolve({ data: null, error: { message: "x" } }).then(res, rej) }
		);
		supabase.rpc.mockResolvedValue({ data: [], error: null });
		const d = await getDashboardData(new Date());
		expect(d.expenses).toEqual([]);
		expect(d.overheads).toEqual([]);
	});
});
