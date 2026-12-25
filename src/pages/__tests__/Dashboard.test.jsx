// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

const DISHES = {
	dishes: ["Dish A", "Dish B", "Dish C", "Dish D", "Dish E", "Dish F"].map((name, i) => ({ name, quantity: i < 4 ? 60 - i : 0, inSets: i ? 0 : 33, sales: 1000 - i })),
	extras: [{ name: "Egg", quantity: 7, inSets: 0, sales: 70 }],
};
const dishSales = vi.fn(() => ({ data: DISHES }));
const discounts = vi.fn();
const DISCOUNTS = {
	day: { discounts: 1, discount_total: 9, stamps: 2, stamp_total: 138, gifts: 0, gift_total: 0 },
	month: { discounts: 13, discount_total: 1857, stamps: 5, stamp_total: 345, gifts: 1, gift_total: 100 },
};
const day = (d) => ({
	day: d, sales: 1000, cash: 600, qr: 400, orders: 4, deliveries: 1, by_now_last_week: 800,
	hours: Array.from({ length: 12 }, (_, i) => ({ h: 9 + i, today: 100, last_week: 80, usual: 90 })),
	days: Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${String(6 + i).padStart(2, "0")}`, sales: i % 7 ? 1000 : null })),
	month: { sales: 10000, prev_sales: 9000, expenses: 1000, open_so_far: 17, open_in_month: 27, bolt_net: -10, home_net: 30 },
	delivery: { bolt_count: 1, bolt_fees: 50, bolt_rides: 60, home_count: 0, home_trips: 0, home_fees: 0, home_paid: 0 },
	late: [], sold_out: [],
});
vi.mock("../../queries/dashboard", () => ({
	useDashboardDay: (d) => ({ data: day(d), refetch: vi.fn() }),
	useDishSales: (...a) => dishSales(...a),
	useDiscounts: (d) => discounts(d),
}));
const overheads = vi.fn();
const MONTH = {
	lines: [{ id: "m", sector: "groceries", name: "Makro", estimate: 10000, position: 0, records: undefined }],
	records: [{ id: "r", line_id: "m", amount: 5000, paid_date: "2026-12-19", due_date: null }],
	staff: [],
	payslips: [],
};
vi.mock("../../queries/overheads", () => ({ useOverheadMonth: () => overheads() }));
vi.mock("../../queries/cash", () => ({ useCashRange: () => ({ data: null }), useCashSettings: () => ({ data: undefined }) }));
vi.mock("../../components/shell/TopBarAction", () => ({ TopBarAction: ({ children }) => <>{children}</> }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));

import { Dashboard } from "../Dashboard";

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date("2026-12-19T12:40:00+07:00"));
	dishSales.mockClear();
	overheads.mockReturnValue({ data: MONTH });
	discounts.mockReturnValue({ data: DISCOUNTS });
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("Dashboard", () => {
	it("says so when the overheads can't load", () => {
		overheads.mockReturnValue({ isError: true, refetch: vi.fn() });
		render(<Dashboard />);
		expect(screen.getByText("Couldn't load the overheads")).toBeTruthy();
	});

	it("counts only overheads paid by a past day", () => {
		render(<Dashboard />);
		expect(screen.getByText("Overheads paid").nextSibling.textContent).toBe("฿5,000");
		fireEvent.click(screen.getByLabelText("Previous day"));
		expect(screen.getByText("Overheads paid").nextSibling.textContent).toBe("฿0");
	});

	it("shows Needs attention for today only", () => {
		render(<Dashboard />);
		expect(screen.getByText("Needs attention")).toBeTruthy();
		fireEvent.click(screen.getByLabelText("Previous day"));
		expect(screen.queryByText("Needs attention")).toBeNull();
		expect(screen.getByText("Sales on Fri 18 Dec")).toBeTruthy();
	});

	it("switches top dishes between today and this week", () => {
		render(<Dashboard />);
		expect(dishSales).toHaveBeenLastCalledWith("2026-12-13", "2026-12-19");
		fireEvent.click(screen.getByRole("button", { name: "Today" }));
		expect(dishSales).toHaveBeenLastCalledWith("2026-12-19", "2026-12-19");
	});

	it("opens a calendar from the date and goes to the picked day", () => {
		render(<Dashboard />);
		fireEvent.click(screen.getByRole("button", { name: /Pick a date/ }));
		expect(screen.getByRole("button", { name: "20" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "11" }));
		expect(screen.getByText("Sales on Fri 11 Dec")).toBeTruthy();
		expect(dishSales).toHaveBeenLastCalledWith("2026-12-05", "2026-12-11");
		expect(screen.getByText("That week")).toBeTruthy();
	});

	it("shows the top dishes sold, and the whole menu in See more", () => {
		render(<Dashboard />);
		expect(screen.getByText("Dish D")).toBeTruthy();
		expect(screen.queryByText("Dish E")).toBeNull(); // sold none
		fireEvent.click(screen.getByRole("button", { name: "See more" }));
		expect(screen.getByText("Dish F")).toBeTruthy();
		expect(screen.getByText("฿995")).toBeTruthy();
		expect(screen.getByText("33 in sets")).toBeTruthy();
		expect(screen.getByText("Egg")).toBeTruthy();
		fireEvent.click(screen.getByRole("radio", { name: "Today" }));
		expect(dishSales).toHaveBeenLastCalledWith("2026-12-19", "2026-12-19");
	});

	it("counts discounts and used coupons for the day and the month", () => {
		render(<Dashboard />);
		const row = (name) => within(screen.getByRole("table", { name: "Discounts and coupons" })).getByRole("row", { name: new RegExp(`^${name}`) }).textContent;
		expect(row("Discounts")).toBe("Discounts฿91 order฿1,85713 orders");
		expect(row("Stamp coupons")).toBe("Stamp coupons฿1382 used฿3455 used");
		expect(row("Gift coupons")).toBe("Gift coupons฿00 used฿1001 used");
		expect(row("Total")).toBe("Total฿147฿2,302");
		fireEvent.click(screen.getByLabelText("Previous day"));
		expect(discounts).toHaveBeenLastCalledWith("2026-12-18");
	});

	it("says so when the discounts can't load", () => {
		discounts.mockReturnValue({ isError: true });
		render(<Dashboard />);
		expect(screen.getByText("Couldn't load the discounts. Refresh to try again.")).toBeTruthy();
	});
});
