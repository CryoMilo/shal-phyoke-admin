import { describe, expect, it } from "vitest";
import { comboAvailability, comboUnitPrice, defaultPicks, dishesTotal, picksValid, stepSummary } from "../comboLogic";

const dish = (id, price, extra = {}) => ({ id, name_burmese: `${id}-mm`, name_english: id, price, is_active: true, archived_at: null, ...extra });
const byId = {
	M: dish("Mohinga", 50),
	T: dish("Tea", 20),
	D: dish("Dough", 10),
	S: dish("Samosa", 12),
	P: dish("Pe kyaw", 10, { is_active: false }),
};
const opt = (id, extra = {}) => ({ menu_item_id: id, extra_price: 0, quantity: 1, is_default: false, ...extra });
const setA = {
	price: 99,
	combo_steps: [
		{ id: "s1", label: "Mohinga", min_pick: 1, max_pick: 1, options: [opt("M")] },
		{ id: "s2", label: "Tea", min_pick: 1, max_pick: 1, options: [opt("T")] },
		{ id: "s3", label: "Snack", min_pick: 1, max_pick: 1, options: [opt("D", { is_default: true }), opt("S"), opt("P", { extra_price: 10, quantity: 2 })] },
	],
};

describe("defaultPicks", () => {
	it("picks each step's default, and the only option of a fixed step", () => {
		expect(defaultPicks(setA, byId)).toEqual({ s1: ["M"], s2: ["T"], s3: ["D"] });
	});
	it("skips a sold-out default", () => {
		const combo = { ...setA, combo_steps: [{ ...setA.combo_steps[2], options: [opt("P", { is_default: true }), opt("S")] }] };
		expect(defaultPicks(combo, byId)).toEqual({ s3: [] });
	});
});

describe("comboAvailability", () => {
	it("is available when every step has enough dishes", () => {
		expect(comboAvailability(setA, byId)).toEqual({ available: true, reason: null });
	});
	it("names the dish that is out for a fixed step", () => {
		const out = { ...byId, M: { ...byId.M, is_active: false } };
		expect(comboAvailability(setA, out)).toEqual({ available: false, reason: "Mohinga-mm is out" });
	});
	it("stays available while a choice step has another dish", () => {
		const out = { ...byId, D: { ...byId.D, is_active: false } };
		expect(comboAvailability(setA, out).available).toBe(true);
	});
});

describe("shared items", () => {
	it("a dish held off by a shared item counts as out", () => {
		const held = { ...byId, M: { ...byId.M, out_by: ["ကြက်ပေါင်"] } };
		expect(defaultPicks(setA, held).s1).toEqual([]);
	});
});

describe("picksValid", () => {
	it("accepts the defaults", () => expect(picksValid(setA, { s1: ["M"], s2: ["T"], s3: ["D"] })).toBe(true));
	it("refuses too few picks", () => expect(picksValid(setA, { s1: ["M"], s2: ["T"], s3: [] })).toBe(false));
	it("refuses too many picks", () => expect(picksValid(setA, { s1: ["M"], s2: ["T"], s3: ["D", "S"] })).toBe(false));
	it("refuses a dish that isn't an option", () => expect(picksValid(setA, { s1: ["M"], s2: ["T"], s3: ["M"] })).toBe(false));
});

describe("prices", () => {
	it("adds a pick's charge to the combo price", () => {
		expect(comboUnitPrice(setA, { s1: ["M"], s2: ["T"], s3: ["P"] })).toBe(109);
		expect(comboUnitPrice(setA, { s1: ["M"], s2: ["T"], s3: ["D"] })).toBe(99);
	});
	it("adds up the default dishes' prices", () => expect(dishesTotal(setA, byId)).toBe(80));
});

describe("stepSummary", () => {
	it("describes fixed and choice steps", () => {
		expect(stepSummary(setA.combo_steps[0])).toBe("Fixed dish");
		expect(stepSummary(setA.combo_steps[2])).toBe("Pick 1 of 3");
		expect(stepSummary({ min_pick: 1, max_pick: 2, options: [1, 2, 3, 4] })).toBe("Pick 1–2 of 4");
	});
});
