import { describe, it, expect } from "vitest";
import { dayTitle, rangeFor, shiftAnchor, groupByDay, monthGrid, dayPills, paidFromLabel, expenseBreakdown, rangeTotals } from "../expenseLogic";

describe("expense ranges", () => {
	it("day, week (Monday first) and month around an anchor day", () => {
		expect(rangeFor("day", "2026-12-12")).toEqual({ from: "2026-12-12", to: "2026-12-12", label: "Sat 12 Dec" });
		expect(rangeFor("week", "2026-12-12")).toEqual({ from: "2026-12-07", to: "2026-12-13", label: "7 – 13 Dec" });
		expect(rangeFor("month", "2026-12-12")).toEqual({ from: "2026-12-01", to: "2026-12-31", label: "December 2026" });
	});

	it("‹ › moves by the range's own size", () => {
		expect(shiftAnchor("day", "2026-12-01", -1)).toBe("2026-11-30");
		expect(shiftAnchor("week", "2026-12-12", 1)).toBe("2026-12-19");
		expect(shiftAnchor("month", "2026-01-31", 1)).toBe("2026-02-28");
	});
});

const rows = [
	{ id: "a", date: "2026-12-12", description: "Gas", amount: "320.00", created_at: "2026-12-12T03:00:00Z" },
	{ id: "b", date: "2026-12-11", description: "Ice", amount: "60", created_at: "2026-12-11T03:00:00Z" },
	{ id: "c", date: "2026-12-12", description: "Ice", amount: "60", created_at: "2026-12-12T05:00:00Z" },
];

describe("grouping", () => {
	it("by day, newest day and newest row first, each with total and count", () => {
		expect(groupByDay(rows)).toEqual([
			{ date: "2026-12-12", total: 380, count: 2, rows: [rows[2], rows[0]] },
			{ date: "2026-12-11", total: 60, count: 1, rows: [rows[1]] },
		]);
	});

	it("range totals", () => expect(rangeTotals(rows)).toEqual({ total: 440, count: 3 }));
});

describe("calendar", () => {
	it("weeks from Monday with blanks before the 1st and after the last day", () => {
		const weeks = monthGrid("2026-12-12");
		expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
		expect(weeks.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
		expect(weeks.every((w) => w.length === 7)).toBe(true);
	});

	it("up to 3 pills; more than 3 shows 2 and 'See n more'", () => {
		const r = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
		expect(dayPills(r(3))).toEqual({ pills: r(3), more: 0 });
		expect(dayPills(r(5))).toEqual({ pills: r(2), more: 3 });
	});
});

describe("labels and dashboard", () => {
	it("day headers: Today, Yesterday, then the date", () => {
		expect(dayTitle("2026-12-12", "2026-12-12")).toBe("Today");
		expect(dayTitle("2026-12-11", "2026-12-12")).toBe("Yesterday");
		expect(dayTitle("2026-12-01", "2026-12-12")).toBe("Tue 1 Dec");
	});

	it("paid from: cash drawer, anything else is an admin transfer", () => {
		expect(paidFromLabel("cash_drawer")).toBe("Cash drawer");
		expect(paidFromLabel("bank")).toBe("Admin transfer");
	});

	it("dashboard breakdown: by name, top 5 then Other", () => {
		const many = ["Gas", "Ice", "Egg", "Oil", "Rice", "Salt", "Soap"].map((d, i) => ({ description: d, amount: 70 - i * 10 }));
		expect(expenseBreakdown([...many, { description: "gas ", amount: 5 }])).toEqual({ Gas: 75, Ice: 60, Egg: 50, Oil: 40, Rice: 30, Other: 30 });
	});
});

describe("coin buys", () => {
	const rows = [
		{ date: "2026-12-13", description: "Gas", amount: "300", paid_by: "cash_drawer", created_at: "1" },
		{ date: "2026-12-13", description: "Coins", amount: "200", paid_by: "cash_drawer", created_at: "2" },
	];
	it("leave the totals, since the money is still in the shop", () => expect(rangeTotals(rows)).toEqual({ total: 300, count: 1 }));
	it("still show in the day's rows", () => expect(groupByDay(rows)[0]).toMatchObject({ total: 300, count: 1, rows: expect.arrayContaining([rows[1]]) }));
});
