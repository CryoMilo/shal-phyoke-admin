import { describe, it, expect } from "vitest";
import { deltaPct, cumulative, monthEstimate, pace, comingUp, estimateBase } from "../dashboardLogic";
import { overheadMonth } from "../overheadLogic";

const lines = [
	{ id: "m", sector: "groceries", name: "Makro", estimate: 110000, position: 0 },
	{ id: "e", sector: "bills", name: "Electricity", estimate: 8000, position: 0 },
];
const records = [
	{ id: "r1", line_id: "m", amount: 92000, paid_date: "2026-12-05", due_date: null },
	{ id: "r2", line_id: "e", amount: 9200, paid_date: null, due_date: "2026-12-20" },
];
const month = overheadMonth({ lines, records, staff: [{ is_active: true, salary: 15000 }], payslips: [] });

describe("deltaPct", () => {
	it("gives the rounded change", () => expect(deltaPct(18420, 16450)).toBe(12));
	it("has no change against nothing", () => {
		expect(deltaPct(5, 0)).toBeNull();
		expect(deltaPct(0, 0)).toBeNull();
	});
});

describe("cumulative", () => {
	it("runs the sums", () => expect(cumulative([1, 2, 3])).toEqual([1, 3, 6]));
});

describe("monthEstimate", () => {
	const base = { sales: 312400, expenses: 38600, openSoFar: 16, openInMonth: 26, overheads: 421000 };
	it("projects sales and expenses over the open days", () => {
		const e = monthEstimate(base);
		expect(e.sales).toBe(507650);
		expect(e.expenses).toBe(62725);
		expect(e.profit).toBe(23925);
		expect(e.rough).toBe(false);
	});
	it("is rough in the first week", () => expect(monthEstimate({ ...base, openSoFar: 3 }).rough).toBe(true));
	it("has no estimate before a whole shop day", () => expect(monthEstimate({ ...base, sales: 0, expenses: 0, openSoFar: 0 })).toBeNull());
	it("shows a loss", () => {
		const e = monthEstimate({ ...base, overheads: 900000 });
		expect(e.profit).toBeLessThan(0);
		expect(e.margin).toBeLessThan(0);
	});
});

describe("pace", () => {
	const p = pace({ month, day: "2026-12-19" });
	it("adds up what was paid by the day", () => expect(p.spentBy).toBe(92000));
	it("is on pace for the Overheads page's total", () => expect(p.onPace).toBe(month.total));
	it("estimates from the lines and base pay", () => expect(p.estimate).toBe(133000));
	it("plots the paid amount by day", () => {
		expect(p.points[3].spent).toBe(0);
		expect(p.points[4]).toEqual({ day: 5, spent: 92000 });
		expect(p.points).toHaveLength(19);
	});
	it("totals each sector", () => expect(p.sectors.map((s) => s.name)).toEqual(["Groceries", "Bills", "Salaries"]));
});

describe("comingUp", () => {
	const rows = comingUp({ month, day: "2026-12-19" });
	it("lists unpaid bills by due date first", () => expect(rows[0]).toMatchObject({ name: "Electricity", unpaid: true, amount: 9200 }));
	it("adds unpaid salaries on the last day", () => expect(rows[1]).toMatchObject({ name: "Salaries", date: "2026-12-31", amount: 15000 }));
	it("ends with groceries left", () => expect(rows.at(-1)).toMatchObject({ date: null, name: "Groceries left", amount: 18000 }));
});

describe("estimateBase", () => {
	const d = { is_today: true, open: true, sales: 4000, expenses: 300, month: { sales: 50000, expenses: 3300, open_so_far: 10 } };
	it("leaves out today, which is not over yet", () => expect(estimateBase(d)).toEqual({ sales: 46000, expenses: 3000, openSoFar: 9 }));
	it("keeps a past day whole", () => expect(estimateBase({ ...d, is_today: false })).toEqual({ sales: 50000, expenses: 3300, openSoFar: 10 }));
	it("keeps a closed today as it is", () => expect(estimateBase({ ...d, open: false })).toEqual({ sales: 50000, expenses: 3300, openSoFar: 10 }));
});
