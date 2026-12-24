import { describe, it, expect } from "vitest";
import { computePayslip, shopDaysIn, cashNotes, isPerfectMonth } from "../payslip";

const MON_SAT = [1, 2, 3, 4, 5, 6];
const salaried = { id: "e1", salary: 15000, daily_rate: null, hire_date: "2024-01-01", bank_name: null, bank_account: null };
const daily = { id: "e2", salary: null, daily_rate: 400, hire_date: "2024-01-01", bank_name: "KBank", bank_account: "1234548210" };
const absence = (date, extra = {}) => ({ id: date, absence_date: date, points: 1, kind: "absent", status: "approved", deducted: true, ...extra });
const base = { month: "2026-11", openingDays: MON_SAT, absences: [], trips: [], advances: [], manualLines: [] };

describe("shopDaysIn", () => {
	it("counts the opening weekdays in the month", () => {
		expect(shopDaysIn("2026-11", MON_SAT)).toBe(25); // November 2026 has 5 Sundays
	});
	it("counts only from the hire date", () => {
		expect(shopDaysIn("2026-11", MON_SAT, "2026-11-16")).toBe(13);
	});
});

describe("computePayslip", () => {
	it("pays the full salary with no time off, plus the perfect month reward", () => {
		const s = computePayslip({ ...base, employee: salaried });
		expect(s.perfect).toBe(true);
		expect(s.net).toBe(16000);
		expect(s.payMethod).toBe("cash");
	});

	it("takes salary ÷ days in month off per absent day, half for a half day, and drops the reward", () => {
		const s = computePayslip({
			...base,
			employee: salaried,
			absences: [absence("2026-11-03"), absence("2026-11-15", { points: 0.5 })],
		});
		expect(s.lines.filter((l) => l.kind === "absence").map((l) => l.amount)).toEqual([-500, -250]);
		expect(s.perfect).toBe(false);
		expect(s.net).toBe(14250);
	});

	it("does not deduct a forgiven day, but it still costs the reward", () => {
		const s = computePayslip({ ...base, employee: salaried, absences: [absence("2026-11-03", { kind: "day_off", deducted: false })] });
		expect(s.net).toBe(15000);
		expect(s.perfect).toBe(false);
	});

	it("ignores waiting and declined requests", () => {
		const s = computePayslip({
			...base,
			employee: salaried,
			absences: [absence("2026-11-03", { status: "waiting" }), absence("2026-11-04", { status: "declined" })],
		});
		expect(s.net).toBe(16000);
	});

	it("lets the admin untick the reward", () => {
		expect(computePayslip({ ...base, employee: salaried, reward: false }).net).toBe(15000);
	});

	it("never pays the reward when it was not earned, even if asked", () => {
		const s = computePayslip({ ...base, employee: salaried, reward: true, absences: [absence("2026-11-03")] });
		expect(s.net).toBe(14500);
	});

	it("pays daily rate × shop days, or the days the admin set, and pays by bank when there is an account", () => {
		expect(computePayslip({ ...base, employee: daily, reward: false }).net).toBe(10000);
		const s = computePayslip({ ...base, employee: daily, reward: false, workingDays: 24 });
		expect(s.net).toBe(9600);
		expect(s.payMethod).toBe("bank");
	});

	it("adds trip fees and manual lines, and takes advances off", () => {
		const s = computePayslip({
			...base,
			employee: salaried,
			reward: false,
			trips: [{ trip_fee: 20, order_count: 2 }, { trip_fee: 20, order_count: 1 }],
			manualLines: [{ label: "Festival bonus", amount: 500 }, { label: "Broken glass", amount: -100 }],
			advances: [{ id: "a1", amount: 1000, paid_on: "2026-11-05", note: "Rent" }],
		});
		const trips = s.lines.find((l) => l.kind === "trips");
		expect(trips).toMatchObject({ amount: 40, trips: 2, orders: 3 });
		expect(s.net).toBe(15000 + 40 + 500 - 100 - 1000);
	});

	it("pays someone who started mid-month for the days since their start, with no reward", () => {
		const s = computePayslip({ ...base, employee: { ...salaried, hire_date: "2026-11-16" } });
		expect(s.lines.find((l) => l.kind === "base").amount).toBe(7500); // 15 of 30 days
		expect(s.perfect).toBe(false);
		expect(s.net).toBe(7500);
		const d = computePayslip({ ...base, employee: { ...daily, hire_date: "2026-11-16" } });
		expect(d.net).toBe(13 * 400);
	});

	it("rounds each line and the net to the baht", () => {
		const s = computePayslip({ ...base, employee: { ...salaried, salary: 14000 }, absences: [absence("2026-11-03")] });
		expect(s.lines.find((l) => l.kind === "absence").amount).toBe(-467);
		expect(Number.isInteger(s.net)).toBe(true);
	});

	it("keeps a saved trips line once the payslip is paid", () => {
		const frozen = { kind: "trips", label: "Trip fees", amount: 420, trips: 21, orders: 30 };
		const s = computePayslip({ ...base, employee: salaried, reward: false, frozenTrips: frozen });
		expect(s.lines.find((l) => l.kind === "trips")).toEqual(frozen);
		expect(s.net).toBe(15420);
	});
});

describe("isPerfectMonth", () => {
	it("is false with any approved time off", () => {
		expect(isPerfectMonth([absence("2026-11-03", { deducted: false })])).toBe(false);
		expect(isPerfectMonth([absence("2026-11-03", { status: "waiting" })])).toBe(true);
	});
});

describe("cashNotes", () => {
	it("splits into notes from ฿1,000 to ฿20 and the rest in coins", () => {
		expect(cashNotes(38840)).toEqual({ notes: [[1000, 38], [500, 1], [100, 3], [20, 2]], coins: 0 });
		expect(cashNotes(9637)).toEqual({ notes: [[1000, 9], [500, 1], [100, 1], [20, 1]], coins: 17 });
	});
});

describe("mistakes", () => {
	it("take each share off the month, under their own line", () => {
		const mistakes = [{ amount: 208, mistake: { id: "m1", what: "Wrong order sent", happened_on: "2026-11-23" } }, { amount: 0, mistake: { id: "m2", what: "x", happened_on: "2026-11-24" } }];
		const s = computePayslip({ ...base, employee: salaried, mistakes });
		expect(s.lines.filter((l) => l.kind === "mistake")).toEqual([{ kind: "mistake", id: "m1", date: "2026-11-23", note: "Wrong order sent", amount: -208 }]);
		expect(s.net).toBe(16000 - 208);
	});
});
