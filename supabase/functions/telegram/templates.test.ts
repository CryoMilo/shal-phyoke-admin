import { describe, it, expect } from "vitest";
import { GROUPS, TEMPLATES, isOn, render, textFor, unknownBlanks } from "./templates";

describe("render", () => {
	it("fills blanks", () => {
		expect(render("{customer} အတွက်\n\n{fee} ဘတ်", { customer: "Ma Thandar", fee: "฿68" })).toBe("Ma Thandar အတွက်\n\n฿68 ဘတ်");
	});

	it("drops a line whose blank is empty, and the gap it leaves", () => {
		expect(render("A {x}\n\nပို့သူ - {driver} ပါနော်\n\nC", { x: "1", driver: "" })).toBe("A 1\n\nC");
		expect(render("A\n{gone}\nB", {})).toBe("A\nB");
	});
});

describe("unknownBlanks", () => {
	it("names blanks this message doesn't have", () => {
		expect(unknownBlanks("{fee} ဘတ် {tip} {fee}", ["fee", "customer"])).toEqual(["tip"]);
		expect(unknownBlanks("no blanks", ["fee"])).toEqual([]);
	});
});

describe("textFor and isOn", () => {
	it("uses a saved text, or the default when unsaved or broken", () => {
		const def = TEMPLATES.find((t) => t.key === "home_ready")!.text;
		expect(textFor("home_ready", {})).toBe(def);
		expect(textFor("home_ready", { texts: { home_ready: "{customer} ready" } })).toBe("{customer} ready");
		expect(textFor("home_ready", { texts: { home_ready: "{tip} ready" } })).toBe(def);
		expect(textFor("home_ready", { texts: { home_ready: "  " } })).toBe(def);
	});

	it("an alert is on unless its group is off; the change-bag warning starts off", () => {
		expect(isOn("late_nudge", {})).toBe(true);
		expect(isOn("late_nudge", { off: ["late"] })).toBe(false);
		expect(isOn("bag_low", {})).toBe(false);
		expect(isOn("bag_low", { off: [] })).toBe(true);
	});
});

describe("defaults", () => {
	it("every message belongs to one switch, and every default renders cleanly with its sample", () => {
		const grouped = GROUPS.flatMap((g) => g.keys);
		expect(new Set(grouped).size).toBe(grouped.length);
		for (const t of TEMPLATES) {
			expect(grouped).toContain(t.key);
			expect(unknownBlanks(t.text, t.blanks)).toEqual([]);
			expect(render(t.text, t.sample)).not.toMatch(/[{}]/);
		}
	});

	it("keeps Damian's own lines", () => {
		const t = TEMPLATES.find((x) => x.key === "ride_added")!;
		expect(render(t.text, { customer: "Minzayya Latt", address: "The Base Rama 9", fee: "฿68", order_no: "#013" })).toBe(
			"Rider ခေါ်ပြီးပြီ! 🛵\n\nMinzayya Latt အတွက် ဆိုင်ကယ်ခေါ်ထား\n\nလိပ်စာ - The Base Rama 9\n\n฿68 ဘတ်ရှင်းပေးရန်",
		);
	});
});
