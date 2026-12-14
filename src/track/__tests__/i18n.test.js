import { describe, expect, it } from "vitest";
import { STRINGS, translate } from "../i18n";

describe("track page strings", () => {
	it("Burmese and Thai have every English key, none empty", () => {
		const keys = Object.keys(STRINGS.en).sort();
		for (const lang of ["my", "th"]) {
			expect(Object.keys(STRINGS[lang]).sort()).toEqual(keys);
			for (const k of keys) expect(STRINGS[lang][k].trim(), `${lang}.${k}`).not.toBe("");
		}
	});

	it("keeps the same placeholders in every language", () => {
		const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
		for (const k of Object.keys(STRINGS.en))
			for (const lang of ["my", "th"]) expect(holes(STRINGS[lang][k]), `${lang}.${k}`).toBe(holes(STRINGS.en[k]));
	});

	it("fills placeholders", () => {
		expect(translate("en", "step_pay", { amount: "฿262" })).toBe("Pay ฿262");
	});
});
