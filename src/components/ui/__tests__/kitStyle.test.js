import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../", import.meta.url);
const kit = readdirSync(dir)
	.filter((f) => /\.(jsx|js)$/.test(f))
	.map((f) => [f, readFileSync(new URL(f, dir), "utf8")]);

// Damian (2026-12-07): no 12px+ rounding on buttons and fields. 2026-12-11: soft red text (theme error) is fine, harsh reds are not.
describe("kit style rules", () => {
	it("never paints text a harsh red", () => {
		for (const [f, s] of kit) expect(s, f).not.toMatch(/text-\[#(c4291c|e5484d|ff453a)\]/);
	});

	it("doesn't round buttons, fields and tiles like pills", () => {
		for (const [f, s] of kit) expect(s, f).not.toMatch(/rounded-xl|rounded-\[1[0-9]px\]/);
	});
});
