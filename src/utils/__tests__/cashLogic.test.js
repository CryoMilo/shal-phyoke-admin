import { describe, expect, it } from "vitest";
import { bagCheckWindow, cashDay, dayStatus, reminderDue, splitByDay } from "../cashLogic";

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

describe("cashDay by note", () => {
	const settings = { bagAmount: 2200, coinMargin: 100, smallNotesLevel: 1000 };
	const bag = { 500: 2, 100: 8, 50: 6, 20: 5 };
	const open = { id: "o", kind: "opening", change_bag: 2200, income: 0, bag_target: 2200, bag_notes: bag, created_at: t("09:20") };
	const close = (income, extra = {}) => ({
		id: "c1", kind: "close", change_bag: 2200, income, bag_target: 2200, bag_notes: bag, drawer_notes: { 1000: 1 }, created_at: t("18:02"), ...extra,
	});
	const day = (income, extra) =>
		cashDay({
			records: [open, close(income, extra)],
			orders: [order({ paid_at: t("10:00"), total_amount: 4000 })],
			expenses: [
				{ paid_by: "cash_drawer", description: "Gas", amount: 300, created_at: t("11:00") },
				{ paid_by: "cash_drawer", description: "Coins", amount: 200, created_at: t("12:00") },
			],
			settings,
		});

	it("checks the drawer from ฿0: sales less drawer expenses, coin buys included", () => {
		const [m] = day(3500).sessions;
		expect(m.drawer).toEqual({ expected: 3500, counted: 3500, variance: 0, status: "balanced" });
		expect(m.coinBuys).toBe(200);
	});

	it("calls a difference under the coin margin 'margin', and exactly the margin over or short", () => {
		expect(day(3560).sessions[0].drawer.status).toBe("margin");
		expect(day(3600).sessions[0].drawer.status).toBe("over");
		expect(day(3390).sessions[0].drawer.status).toBe("short");
	});

	it("checks the bag against the amount copied onto the count", () => {
		const [m] = day(3500, { change_bag: 2000 }).sessions;
		expect(m.bag).toEqual({ target: 2200, counted: 2000, variance: -200, status: "short" });
	});

	it("keeps the old combined check for days counted before notes", () => {
		const old = cashDay({ records: [opening, morningClose], orders: [], expenses: [] });
		expect(old.byNote).toBe(false);
		expect(old.sessions[0].drawer).toBeUndefined();
		expect(old.sessions[0]).toMatchObject({ expected: 2200, counted: 6100, variance: 3900 });
	});

	it("warns when the bag's small notes fall under the level", () => {
		const d = cashDay({ records: [{ ...open, bag_notes: { 1000: 1, 500: 1, 100: 5 } }], orders: [], expenses: [], settings });
		expect(d.smallNotes).toBe(500);
		expect(d.lowSmallNotes).toBe(true);
		expect(day(3500).lowSmallNotes).toBe(false);
	});

	it("rates a day by note on the worst of drawer and bag", () => {
		expect(dayStatus(day(3560))).toBe("open");
		expect(dayStatus(day(3500, { change_bag: 2000 }))).toBe("short");
	});
});

describe("bagCheckWindow", () => {
	it("lists the staff counts that claimed the full bag since the last admin check", () => {
		const r = (id, kind, at, change_bag) => ({ id, kind, created_at: t(at), change_bag, bag_target: 2200 });
		const records = [
			r("a1", "bag_check", "08:00", 2200),
			r("s1", "opening", "09:20", 2200),
			r("s2", "close", "18:02", 2100),
			r("s3", "close", "21:35", 2200),
			r("a2", "bag_check", "22:00", 1700),
		];
		expect(bagCheckWindow(records, records[4]).map((x) => x.id)).toEqual(["s1", "s3"]);
	});
});
