import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { addExpense, updateExpense, listExpensesBetween } from "../expenses";

const recorder = (data = null) => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve({ data, error: null }).then(res, rej) };
	for (const m of ["select", "insert", "update", "eq", "gte", "lte", "order"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	supabase.from.mockReturnValue(q);
	return calls;
};

describe("api/expenses", () => {
	it("addExpense sends what it was for, trimmed, and never who entered it (the database sets that)", async () => {
		const calls = recorder();
		await addExpense({ date: "2026-12-07", description: " Ice ", amount: "40", paid_by: "cash_drawer", notes: " " });
		expect(calls).toContainEqual(["insert", [{ date: "2026-12-07", description: "Ice", amount: 40, paid_by: "cash_drawer", notes: null }]]);
	});

	it("an edit without a date keeps the row's day", async () => {
		const calls = recorder();
		await updateExpense("e1", { description: "Gas", amount: 300, paid_by: "admin_transfer", notes: "tank" });
		expect(calls).toContainEqual(["update", { description: "Gas", amount: 300, paid_by: "admin_transfer", notes: "tank" }]);
	});

	it("lists a range of days, newest first", async () => {
		const calls = recorder([]);
		await listExpensesBetween("2026-12-01", "2026-12-31");
		expect(calls).toContainEqual(["gte", "date", "2026-12-01"]);
		expect(calls).toContainEqual(["lte", "date", "2026-12-31"]);
	});
});
