import { describe, expect, it } from "vitest";
import { amountIn } from "./units";

describe("amountIn", () => {
	it("writes an amount in the vendor's language", () => {
		expect(amountIn(10, "kg", "th")).toBe("10 กก.");
		expect(amountIn(10, "pack", "my")).toBe("10 ထုပ်");
		expect(amountIn(1, "box", "en")).toBe("1 box");
		expect(amountIn(2, "box", "en")).toBe("2 boxes");
		expect(amountIn(2, "kg", "en")).toBe("2 kg");
	});
	it("shows a unit typed by hand as it is", () => {
		expect(amountIn(2, "ချောင်း", "en")).toBe("2 ချောင်း");
		expect(amountIn(2, "ချောင်း", "th")).toBe("2 ချောင်း");
	});
});
