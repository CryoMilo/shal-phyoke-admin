import { describe, it, expect } from "vitest";
import { summaryLine, lastOrderLabel } from "../customerFilters";

describe("customer filters", () => {
	it("summary line reads customers, return rate and this month", () => {
		expect(summaryLine({ total_customers: 995, repeat_customers: 419 }, 243)).toBe("995 customers · 42% come back · 243 this month");
		expect(summaryLine({ total_customers: 1072, repeat_customers: 536 }, null)).toBe("1,072 customers · 50% come back");
		expect(summaryLine(null, null)).toBe("");
		expect(summaryLine({ total_customers: 1, repeat_customers: 0 }, null)).toBe("1 customer · 0% come back");
	});

	it("last order reads as a short date", () => {
		expect(lastOrderLabel("2026-12-10T05:00:00Z")).toBe("10 Dec");
		expect(lastOrderLabel(null)).toBe("Never");
	});
});
