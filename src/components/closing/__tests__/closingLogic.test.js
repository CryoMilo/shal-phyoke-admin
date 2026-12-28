import { describe, it, expect } from "vitest";
import { shopDay, amountOf, draftOf, missing, linesOf, stepDay, weekDays, savedLine, rangeLabel, stockChoices, fractionOf, withFraction } from "../closingLogic";

const items = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
const WEEK = [1, 2, 3, 4, 5, 6];

describe("closing stock", () => {
	it("the day turns at 07:00 in Bangkok, like the stock counts", () => {
		expect(shopDay(new Date("2026-12-28T23:59:00Z"))).toBe("2026-12-28"); // 06:59 on the 29th
		expect(shopDay(new Date("2026-12-29T00:00:00Z"))).toBe("2026-12-29");
	});

	it("reads amounts typed with Burmese digits, and refuses words", () => {
		expect(amountOf(" ၁/၃ ")).toBe("1/3");
		expect(["", "11", "1.5", "2 1/2"].map(amountOf)).toEqual(["", "11", "1.5", "2 1/2"]);
		expect(["lots", "1/0", "-3", "1.234"].map(amountOf)).toEqual([null, null, null, null]);
	});

	it("starts from the saved report, and knows what is still open", () => {
		const draft = draftOf({ lines: [{ id: "a", state: "left", amount: "11" }, { id: "b", state: "out", amount: null }] });
		expect(draft).toEqual({ a: { state: "left", amount: "11" }, b: { state: "out", amount: "" } });
		expect(missing(items, draft).map((i) => i.id)).toEqual(["c"]);
		expect(missing(items, draftOf(null))).toHaveLength(3);
	});

	it("sends clean lines; not made has no amount", () => {
		expect(linesOf(items, { a: { state: "left", amount: "၁၁" }, b: { state: "none", amount: "5" }, c: { state: "out", amount: "" } })).toEqual([
			{ id: "a", state: "left", amount: "11" },
			{ id: "b", state: "none", amount: null },
			{ id: "c", state: "out", amount: null },
		]);
	});

	it("steps over closed days, and never past today", () => {
		expect(stepDay("2026-12-28", -1, WEEK, "2026-12-28")).toBe("2026-12-26");
		expect(stepDay("2026-12-26", 1, WEEK, "2026-12-28")).toBe("2026-12-28");
		expect(stepDay("2026-12-28", 1, WEEK, "2026-12-28")).toBeNull();
		expect(stepDay("2026-12-26", 1, WEEK, "2026-12-27")).toBe("2026-12-27"); // open on a Sunday: today always counts
	});

	it("a week, newest first, without closed days unless they have a report", () => {
		expect(weekDays("2026-12-28", WEEK, [])).toEqual(["2026-12-28", "2026-12-26", "2026-12-25", "2026-12-24", "2026-12-23", "2026-12-22"]);
		expect(weekDays("2026-12-28", WEEK, ["2026-12-27"])).toContain("2026-12-27");
	});

	it("labels", () => {
		expect(rangeLabel("2026-12-28")).toBe("22–28 Dec");
		expect(rangeLabel("2027-01-02")).toBe("27 Dec – 2 Jan");
		expect(savedLine({ saved_name: "Su Su", saved_at: "2026-12-28T14:42:00Z" }, "2026-12-28")).toBe("Saved by Su Su, 21:42");
		expect(savedLine({ saved_name: "Su Su", saved_at: "2026-12-30T03:00:00Z" }, "2026-12-28")).toBe("Saved by Su Su, 30 Dec 10:00");
	});

	it("offers only what the stock check counts, a dish that counts by its shared item not twice", () => {
		const shared = [{ id: "s1", name_burmese: "Drum", counted: true }, { id: "s2", name_burmese: "Pork", counted: false }];
		const active = [
			{ id: "d1", name_burmese: "Tofu", requires_stock_check: true },
			{ id: "d2", name_burmese: "Drum dish", requires_stock_check: true, shared_ids: ["s1"] },
			{ id: "d3", name_burmese: "Rice" },
		];
		expect(stockChoices({ shared, active })).toEqual([{ kind: "shared", id: "s1", name: "Drum" }, { kind: "dish", id: "d1", name: "Tofu" }]);
	});
});

describe("fraction buttons", () => {
	it.each([
		["", "1/3", "1/3"],
		["1/3", "1/2", "1/2"],
		["1/2", "1/2", ""],
		["2", "3/4", "2 3/4"],
		["2 3/4", "1/4", "2 1/4"],
		["2 1/4", "1/4", "2"],
		["1.5", "1/2", "1 1/2"],
		["0", "1/2", "1/2"],
		["၃", "1/2", "3 1/2"],
		["abc", "1/2", "1/2"],
		[undefined, "1/2", "1/2"],
	])("%s and %s make %s", (typed, tapped, result) => expect(withFraction(typed, tapped)).toBe(result));

	it("knows which button is on", () => expect(["2 1/2", "1/3", "2", "1.5", undefined].map(fractionOf)).toEqual(["1/2", "1/3", "", "", ""]));
});
