import { describe, expect, it } from "vitest";
import { cashDay, dayStatus, reminderDue, splitByDay } from "../cashLogic";

const t = (hhmm) => `2026-12-12T${hhmm}:00+07:00`;
const order = (o) => ({ payment_method: "cash", payment_status: "paid", total_amount: 100, closed_at: null, ...o });
const opening = { id: "o", kind: "opening", change_bag: 2200, income: 0, created_at: t("09:20") };
const morningClose = { id: "c1", kind: "close", change_bag: 2100, income: 4000, created_at: t("18:02") };

describe("cashDay", () => {
	it("works out the morning's expected cash and the variance against the blind count", () => {
		const day = cashDay({
			records: [opening, morningClose, { id: "r", kind: "refill", amount: 500, created_at: t("12:00") }],
			orders: [
				order({ paid_at: t("10:00"), total_amount: 3000 }),
				order({ paid_at: t("12:00"), total_amount: 500 }),
				order({ paid_at: t("13:00"), payment_method: "qr", total_amount: 900 }),
				// paid in cash, then refunded in the morning: the money came in and went out again
				order({ paid_at: t("14:00"), payment_status: "refunded", closed_at: t("14:30"), total_amount: 200 }),
			],
			expenses: [
				{ paid_by: "cash_drawer", amount: 50, created_at: t("15:00") },
				{ paid_by: "admin_transfer", amount: 999, created_at: t("15:00") },
			],
		});
		const [m] = day.sessions;
		expect(m).toMatchObject({ name: "Morning", start: 2200, refills: 500, cashSales: 3700, refunds: 200, expenses: 50 });
		expect(m.expected).toBe(6150);
		expect(m.counted).toBe(6100);
		expect(m.variance).toBe(-50);
	});

	it("starts the evening with the change bag the morning left, and splits sales at the close count", () => {
		const day = cashDay({
			records: [opening, morningClose, { id: "c2", kind: "close", change_bag: 2000, income: 600, created_at: t("21:35") }],
			orders: [order({ paid_at: t("18:01"), total_amount: 100 }), order({ paid_at: t("18:05"), total_amount: 500 })],
			expenses: [],
		});
		const [m, e] = day.sessions;
		expect(m.cashSales).toBe(100);
		expect(e).toMatchObject({ name: "Evening", start: 2100, cashSales: 500, expected: 2600, counted: 2600, variance: 0 });
	});

	it("marks a session not counted when there is no close yet, and no expected without an opening", () => {
		const open = cashDay({ records: [opening], orders: [order({ paid_at: t("10:00") })], expenses: [] });
		expect(open.sessions).toHaveLength(1);
		expect(open.sessions[0]).toMatchObject({ expected: 2300, counted: null, variance: null });

		const noOpening = cashDay({ records: [morningClose], orders: [], expenses: [] });
		expect(noOpening.missingOpening).toBe(true);
		expect(noOpening.sessions[0]).toMatchObject({ expected: null, counted: 6100, variance: null });
	});

	it("lists cash taken after the evening close separately", () => {
		const day = cashDay({
			records: [opening, morningClose, { id: "c2", kind: "close", change_bag: 2000, income: 0, created_at: t("21:35") }],
			orders: [order({ paid_at: t("21:40"), total_amount: 120 })],
			expenses: [],
		});
		expect(day.afterClose).toBe(120);
	});
});

describe("reminderDue", () => {
	const at = (hhmm) => new Date(`2026-12-12T${hhmm}:00+07:00`);
	it("asks for the opening count until it's in", () => {
		expect(reminderDue({ next: "opening", closes: 0 }, at("09:00"))).toBe(true);
	});
	it("asks for the morning close from 18:15 and the evening close from 21:45 (Bangkok)", () => {
		expect(reminderDue({ next: "close", closes: 0 }, at("18:10"))).toBe(false);
		expect(reminderDue({ next: "close", closes: 0 }, at("18:15"))).toBe(true);
		expect(reminderDue({ next: "close", closes: 1 }, at("21:00"))).toBe(false);
		expect(reminderDue({ next: "close", closes: 1 }, at("21:50"))).toBe(true);
		expect(reminderDue({ next: "done", closes: 2 }, at("23:00"))).toBe(false);
	});
});

describe("splitByDay and dayStatus", () => {
	it("puts a sale on the day it was paid and its refund on the day it was refunded", () => {
		const days = splitByDay({
			records: [{ id: "c", kind: "close", day: "2026-12-12", change_bag: 0, income: 0, created_at: t("18:00") }],
			orders: [order({ id: "a", paid_at: t("10:00"), payment_status: "refunded", closed_at: "2026-12-13T09:00:00+07:00" })],
			expenses: [{ date: "2026-12-13", paid_by: "cash_drawer", amount: 5, created_at: "2026-12-13T09:30:00+07:00" }],
			changes: [],
		});
		expect(days["2026-12-12"].orders[0]).toMatchObject({ paid_at: t("10:00"), closed_at: null });
		expect(days["2026-12-13"].orders[0]).toMatchObject({ paid_at: null, closed_at: "2026-12-13T09:00:00+07:00" });
		expect(days["2026-12-13"].expenses).toHaveLength(1);
		expect(cashDay(days["2026-12-13"]).sessions[0]).toMatchObject({ cashSales: 0, refunds: 100 });
	});

	it("rates a day by its worst session", () => {
		const s = (variance, close = {}) => ({ variance, close });
		expect(dayStatus({ sessions: [s(0), s(-30)] })).toBe("short");
		expect(dayStatus({ sessions: [s(0), s(20)] })).toBe("over");
		expect(dayStatus({ sessions: [s(0), s(0)] })).toBe("balanced");
		expect(dayStatus({ sessions: [s(0), s(null, null)] })).toBe("open");
		expect(dayStatus(null)).toBe("none");
	});
});
