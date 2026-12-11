import { describe, it, expect } from "vitest";
import { customerChips, defaultCustomerFilters, summaryLine, lastOrderLabel } from "../customerFilters";

describe("customer filters", () => {
	it("defaults to most recent, everyone; chips only for changes", () => {
		expect(defaultCustomerFilters()).toEqual({ sortBy: "last_order_at", show: "all" });
		expect(customerChips(defaultCustomerFilters())).toEqual([]);
		expect(customerChips({ sortBy: "name", show: "repeat" })).toEqual([
			{ key: "sortBy", label: "Name A–Z" },
			{ key: "show", label: "Repeat only" },
		]);
	});

	it("summary line reads customers, return rate and this month", () => {
		expect(summaryLine({ total_customers: 995, repeat_customers: 419 }, 243)).toBe("995 customers · 42% come back · 243 this month");
		expect(summaryLine(null, null)).toBe("");
		expect(summaryLine({ total_customers: 1, repeat_customers: 0 }, null)).toBe("1 customer · 0% come back");
	});

	it("last order reads as a short date", () => {
		expect(lastOrderLabel("2026-12-10T05:00:00Z")).toBe("10 Dec");
		expect(lastOrderLabel(null)).toBe("Never");
	});
});
