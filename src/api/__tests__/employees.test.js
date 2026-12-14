import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));

import { supabase } from "../../services/supabase";
import { addTimeOff, listTimeOff, createEmployee, daysBetween } from "../employees";

const recorder = (result) => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve(result).then(res, rej) };
	for (const m of ["select", "insert", "order", "gte", "lte", "lt", "single", "eq"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	supabase.from.mockReturnValue(q);
	return calls;
};

describe("api/employees", () => {
	it("listTimeOff covers the whole month, up to the 1st of the next", async () => {
		const calls = recorder({ data: [], error: null });
		await listTimeOff("2026-12");
		expect(calls).toContainEqual(["gte", "absence_date", "2026-12-01"]);
		expect(calls).toContainEqual(["lt", "absence_date", "2027-01-01"]);
	});

	it("addTimeOff makes one row per day and says so when a day is taken", async () => {
		const calls = recorder({ data: [], error: null });
		await addTimeOff({ employeeId: "e", kind: "day_off", from: "2026-12-30", to: "2027-01-01", points: 1, deducted: false });
		const rows = calls.find((c) => c[0] === "insert")[1];
		expect(rows.map((r) => r.absence_date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
		expect(new Set(rows.map((r) => r.request_id)).size).toBe(1);
		expect(rows[0]).toMatchObject({ status: "approved", deducted: false });
		recorder({ data: null, error: { code: "23505", message: "duplicate key" } });
		await expect(addTimeOff({ employeeId: "e", kind: "absent", from: "2026-12-05", to: "2026-12-05", points: 1, deducted: true })).rejects.toThrow(
			"There is already time off on 2026-12-05."
		);
	});

	it("daysBetween includes both ends", () => {
		expect(daysBetween("2026-02-27", "2026-03-01")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
	});

	it("createEmployee goes through staff-accounts create_employee", async () => {
		supabase.functions.invoke.mockResolvedValue({ data: { employee: { id: "e1", name: "Ko" } }, error: null });
		await createEmployee({ name: "Ko" }, "");
		expect(supabase.functions.invoke).toHaveBeenCalledWith("staff-accounts", {
			body: { action: "create_employee", employee: { name: "Ko" }, username: undefined, pin: undefined },
		});
	});
});
