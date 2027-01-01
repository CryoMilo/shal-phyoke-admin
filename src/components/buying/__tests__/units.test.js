import { beforeEach, expect, it } from "vitest";
import { amountIn, setUnits, unitId, unitIn, unitOptions } from "../units";
import { SOME_UNITS } from "./someUnits";

beforeEach(() => setUnits(SOME_UNITS));

it("English gets its plural, Burmese and Thai stay", () => {
	expect([amountIn(1, "pack", "en"), amountIn(3, "pack", "en"), amountIn(2, "box", "en"), amountIn(5, "kg", "en")]).toEqual(["1 bag", "3 bags", "2 boxes", "5 kg"]);
	expect([amountIn(3, "dozen", "my"), amountIn(3, "dozen", "th")]).toEqual(["3 ဒါဇင်", "3 โหล"]);
});
it("no Thai name: English; a unit that isn't there: its id", () => {
	expect([amountIn(2, "piece", "th"), unitIn("jar", "my")]).toEqual(["2 pieces", "jar"]);
});
it("a deleted unit keeps its name, and is only offered to an item that has it", () => {
	setUnits(SOME_UNITS.map((u) => (u.id === "box" ? { ...u, removed_at: "2027-01-01" } : u)));
	expect(unitIn("box", "my")).toBe("ပုံး");
	expect(unitOptions(false, "kg").map(([id]) => id)).toEqual(["pack", "bottle", "kg", "piece"]);
	expect(unitOptions(false, "box")).toContainEqual(["box", "Box"]);
	expect(unitOptions(true, null)).toEqual([["dozen", "Dozen"], ["tray", "Tray"]]);
});
it("a new unit never takes an old one's id", () => {
	expect([unitId(" Jar ", []), unitId("Box", ["box", "box 2"])]).toEqual(["jar", "box 3"]);
	expect(unitId("A very long name here", []).length).toBeLessThanOrEqual(16);
});
