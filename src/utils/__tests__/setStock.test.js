import { describe, expect, it } from "vitest";
import { setStock } from "../setStock";

const step = (...options) => ({ min: 1, options });
const ok = { left: null };
const UNTIL = "2026-12-27T05:00:00Z";
const LATER = "2026-12-27T05:20:00Z";

// Damian's rule, 2026-12-27.
describe("what a set can sell", () => {
	it("nothing counted: no limit", () => expect(setStock([step(ok), step(ok, ok)])).toEqual({ left: null, cook_until: null, out: null }));
	it("a fixed dish out, by count or switched off: the set is out", () => {
		expect(setStock([step(ok), step({ left: 0, out: "today" })])).toMatchObject({ left: 0, out: "today" });
		expect(setStock([step(ok), step({ off: true, left: null })])).toMatchObject({ left: 0, out: "today" });
	});
	it("one choice out keeps the set; all choices out end it", () => {
		expect(setStock([step({ left: 0, out: "today" }, ok)])).toMatchObject({ left: null, out: null });
		expect(setStock([step({ left: 0, out: "today" }, { off: true })])).toMatchObject({ left: 0, out: "today" });
	});
	it("a refill dish: limits by what is left, back soon, cooking can be ordered", () => {
		expect(setStock([step(ok), step({ left: 4 })])).toMatchObject({ left: 4, out: null });
		expect(setStock([step({ left: 0, out: "soon" })])).toMatchObject({ left: 0, out: "soon" });
		expect(setStock([step({ left: null, cook_until: UNTIL }), step(ok)])).toMatchObject({ left: null, cook_until: UNTIL });
		expect(setStock([step({ left: 0, out: "soon" }), step({ left: 0, out: "today" })]).out).toBe("today");
	});
	it("choices share the load and the wait is the shortest choice, the longest part", () => {
		expect(setStock([step({ left: 2 }, { left: 3 })]).left).toBe(5);
		expect(setStock([step({ left: null, cook_until: UNTIL }, ok)]).cook_until).toBeNull();
		expect(setStock([step({ left: null, cook_until: UNTIL }), step({ left: null, cook_until: LATER })]).cook_until).toBe(LATER);
	});
	it("pick 2: two must be left; an optional part never stops the set", () => {
		expect(setStock([{ min: 2, options: [ok, { left: 0, out: "today" }, ok] }]).left).toBeNull();
		expect(setStock([{ min: 2, options: [ok, { left: 0, out: "today" }] }]).left).toBe(0);
		expect(setStock([{ min: 0, options: [{ left: 0, out: "today" }] }])).toEqual({ left: null, cook_until: null, out: null });
	});
});
