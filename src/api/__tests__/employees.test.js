import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));

import { supabase } from "../../services/supabase";
import { addAbsence, listAbsences, createEmployee } from "../employees";

const recorder = (result) => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve(result).then(res, rej) };
	for (const m of ["select", "insert", "order", "gte", "lte", "single", "eq"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	supabase.from.mockReturnValue(q);
	return calls;
};

describe("api/employees", () => {
	it("listAbsences covers the whole month, last day included", async () => {
		const calls = recorder({ data: [], error: null });
		await listAbsences("2026-02");
		expect(calls).toContainEqual(["gte", "absence_date", "2026-02-01"]);
		expect(calls).toContainEqual(["lte", "absence_date", "2026-02-28"]);
	});

	it("a duplicate absence says so in words", async () => {
		recorder({ data: null, error: { code: "23505", message: "duplicate key" } });
		await expect(addAbsence({ employee_id: "e", absence_date: "2026-02-01" })).rejects.toThrow(
			"Absence already recorded for this employee on this date"
		);
	});

	it("createEmployee goes through staff-accounts create_employee", async () => {
		supabase.functions.invoke.mockResolvedValue({ data: { employee: { id: "e1", name: "Ko" } }, error: null });
		await createEmployee({ name: "Ko" }, "");
		expect(supabase.functions.invoke).toHaveBeenCalledWith("staff-accounts", {
			body: { action: "create_employee", employee: { name: "Ko" }, username: undefined },
		});
	});
});
