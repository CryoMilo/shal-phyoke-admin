// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
afterEach(cleanup);
import { HourBars, DayColumns, TallBar, SalesLine } from "../charts";

const hours = Array.from({ length: 12 }, (_, i) => ({ h: 9 + i, today: i < 3 ? 1000 * (i + 1) : 0, usual: 900 }));

describe("dashboard charts", () => {
	it("gives each hour bar its numbers on hover", () => {
		const { container } = render(<HourBars hours={hours} nowHour={11} />);
		const titles = [...container.querySelectorAll("title")].map((t) => t.textContent);
		expect(titles.filter((t) => t.includes("today ฿"))).toHaveLength(3);
	});

	it("shows closed days as a dash and labels the average", () => {
		const days = [{ day: "2026-12-13", sales: null }, { day: "2026-12-14", sales: 1000 }, { day: "2026-12-15", sales: 3000 }];
		render(<DayColumns days={days} />);
		expect(screen.getByText("—")).toBeTruthy();
		expect(screen.getByText(/average ฿/)).toBeTruthy();
	});

	it("shows a loss without negative widths", () => {
		const { container } = render(<TallBar sales={100000} overheads={90000} expenses={15000} profit={-5000} />);
		expect(screen.getByText("Loss ฿5,000")).toBeTruthy();
		for (const el of container.querySelectorAll("[style]")) expect(el.getAttribute("style")).not.toMatch(/flex:\s*-|width:\s*-/);
	});

	it("says so when nothing has sold", () => {
		render(<SalesLine today={Array(12).fill(0)} lastWeek={Array(12).fill(0)} nowHour={10} />);
		expect(screen.getByText("No sales yet")).toBeTruthy();
	});
});
