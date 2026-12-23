import { describe, expect, it } from "vitest";
import { plusCode, plusLabel } from "../pluscode";

describe("plus codes (2026-12-23)", () => {
	it("makes the full 10-digit code", () => {
		expect(plusCode(13.7660625, 100.6425625)).toBe("7P52QJ8V+C2");
		expect(plusCode(47.0000625, 8.0000625)).toBe("8FVC2222+22");
	});
	it("shortens near Bangkok the way staff paste it into Bolt", () => expect(plusLabel(13.7660625, 100.6425625)).toBe("QJ8V+C2 Bangkok"));
	it("keeps the full code far from Bangkok", () => expect(plusLabel(18.79, 98.98)).toBe(plusCode(18.79, 98.98)));
});
