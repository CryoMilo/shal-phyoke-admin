import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Markup checks for review findings that have no logic to exercise.
describe("review layout fixes", () => {
	it("the Dashboard date bar has one pair of arrows (the DatePicker's own)", () => {
		const dash = src("pages/Dashboard.jsx");
		expect(dash).not.toMatch(/handleDateChange/);
		expect(dash).not.toMatch(/<DatePicker[^>]*w-64/);
	});

	it("the absence form stacks on phones, so the inline calendar gets full width", () => {
		const absence = src("components/employees/AbsenceTab.jsx");
		expect(absence).not.toMatch(/"grid grid-cols-2 gap-4"/);
	});

	it("the Bolt button keeps the theme's readable text on warning", () => {
		expect(src("components/orders/ActiveOrdersTab.jsx")).not.toMatch(/btn-warning text-black/);
	});
});
