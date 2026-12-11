import { describe, it, expect } from "vitest";
import { overheadStats } from "../expenseTotals";

describe("expense helpers", () => {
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
