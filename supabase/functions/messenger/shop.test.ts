import { describe, expect, it } from "vitest";
import { language, samePlace } from "./shop.ts";

describe("language", () => {
	it("tells English-only, Thai and Burmese apart", () => {
		expect(language("Hi, can I order 2 mohinga?")).toBe("en");
		expect(language("Set A 2 ခု")).toBe("my");
		expect(language("สวัสดีค่ะ")).toBe("th");
		expect(language("👍")).toBe("my"); // nothing to go on: the shop's default
		expect(language("Ko Ko sent a ฿128.00 payment.")).toBe("en"); // ฿ sits in the Thai block but is not Thai
		expect(language("฿79 ရလား")).toBe("my");
	});
});

describe("samePlace: a match, not word for word (Damian, 2026-12-21)", () => {
	it("same words, any spacing or case", () => expect(samePlace("Rich Park", "richpark")).toBe(true));
	it("one contains the other", () => expect(samePlace("Rich Park", "Rich Park condo")).toBe(true));
	it("the same building written another way", () => expect(samePlace("Rye condo building B", "bldg b rye")).toBe(true));
	it("a different place", () => expect(samePlace("Rich Park", "Lumpini A")).toBe(false));
	it("empty is never a match", () => expect(samePlace("", "Rich Park")).toBe(false));
});
