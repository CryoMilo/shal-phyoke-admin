import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("../auth", () => ({ getUserId: vi.fn().mockResolvedValue("user-7") }));

import { supabase } from "../../services/supabase";
import { addExpense, listTopExpenseCategories } from "../expenses";

const recorder = (data = null) => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve({ data, error: null }).then(res, rej) };
	for (const m of ["select", "insert", "update", "eq", "order"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	supabase.from.mockReturnValue(q);
	return calls;
};

describe("api/expenses", () => {
	it("addExpense records who added it from the session", async () => {
		const calls = recorder();
		await addExpense({ date: "2026-12-07", category: "ice", amount: 40 });
		expect(calls).toContainEqual(["insert", [{ date: "2026-12-07", category: "ice", amount: 40, recorded_by: "user-7" }]]);
	});

	it("listTopExpenseCategories returns the ten most used, trimmed", async () => {
		recorder([
			...Array(3).fill({ category: "ice " }),
			...Array(2).fill({ category: "gas" }),
			{ category: "rice" },
			{ category: null },
		]);
		expect(await listTopExpenseCategories()).toEqual(["ice", "gas", "rice"]);
	});
});
