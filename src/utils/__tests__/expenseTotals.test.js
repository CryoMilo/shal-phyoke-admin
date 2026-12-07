import { describe, it, expect } from "vitest";
import { expensesShown, overheadStats } from "../expenseTotals";

describe("expense helpers", () => {
	const day = [
		{ id: "1", category: "ice", amount: "40.50" },
		{ id: "2", category: "gas", amount: "100" },
		{ id: "3", category: "ice", amount: "9.50" },
	];

	it("the total covers every expense shown for the day", () => {
		expect(expensesShown(day, "all")).toEqual({ list: day, total: 150 });
		expect(expensesShown(day, "ice").total).toBe(50);
	});

	it("overheadStats splits paid, pending and overdue", () => {
		const now = new Date("2026-12-10");
		expect(
			overheadStats(
				[
					{ amount: "100", paid_date: "2026-12-01" },
					{ amount: "50", paid_date: null, due_date: "2026-12-05" },
					{ amount: "20", paid_date: null, due_date: "2026-12-20" },
				],
				now
			)
		).toEqual({ total: 170, paid: 100, pending: 70, overdue: 50 });
	});
});
