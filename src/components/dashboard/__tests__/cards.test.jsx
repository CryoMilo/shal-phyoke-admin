// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));

import { AttentionCard, MonthCard, TodayCard, DeliveriesCard, HoursCard } from "..";

afterEach(cleanup);

const day = {
	sales: 18420, cash: 9100, qr: 9320, orders: 64, deliveries: 23, by_now_last_week: 16450,
	hours: Array.from({ length: 12 }, (_, i) => ({ h: 9 + i, today: 1000, last_week: 900, usual: 900 })),
};

describe("AttentionCard", () => {
	it("says all clear when nothing needs you", () => {
		render(<AttentionCard late={[]} cashStatus="balanced" soldOut={[]} />);
		expect(screen.getByText("All clear")).toBeTruthy();
	});
	it("lists a late delivery with its order", () => {
		render(<AttentionCard late={[{ id: "1", order_number: "031", customer: "Ko Zaw", minutes: 46 }]} cashStatus="balanced" soldOut={[]} />);
		expect(screen.getByText("Delivery late")).toBeTruthy();
		expect(screen.getByText(/#031/)).toBeTruthy();
	});
});

describe("MonthCard", () => {
	it("shows an estimated loss in the error colour", () => {
		render(
			<MonthCard
				month={{ sales: 100000, prev_sales: 90000, expenses: 20000, open_so_far: 16, open_in_month: 26 }}
				estimate={{ sales: 162500, expenses: 32500, overheads: 421000, profit: -291000, margin: -179, rough: false }}
				overheadsPaid={251700}
				overheadsEstimate={414200}
				monthName="December"
			/>
		);
		expect(screen.getByText("-฿291,000").className).toMatch(/text-error-content/);
	});
});

describe("TodayCard", () => {
	it("names a past day", () => {
		render(<TodayCard data={day} isToday={false} dayLabel="Fri 18 Dec" lastWeekLabel="Fri 11 Dec" nowHour={null} />);
		expect(screen.getByText("Sales on Fri 18 Dec")).toBeTruthy();
	});
});

describe("past days", () => {
	it("names the day on deliveries", () => {
		const delivery = { bolt_count: 0, bolt_fees: 0, bolt_rides: 0, home_count: 0, home_trips: 0, home_fees: 0, home_paid: 0 };
		render(<DeliveriesCard delivery={delivery} month={{ bolt_net: 0, home_net: 0 }} isToday={false} dayLabel="Fri 18 Dec" />);
		expect(screen.getByText("Deliveries on Fri 18 Dec")).toBeTruthy();
	});
	it("does not call the hours today", () => {
		render(<HoursCard hours={day.hours} nowHour={null} usualLabel="Usual Friday" isToday={false} dayLabel="Fri 18 Dec" />);
		expect(screen.getByText("By hour")).toBeTruthy();
		expect(screen.queryByText("Today by hour")).toBeNull();
		expect(screen.queryByText(/so far/)).toBeNull();
	});
});

describe("MonthCard without an estimate", () => {
	it("says the estimate starts after the first day", () => {
		render(<MonthCard month={{ sales: 0, prev_sales: 0, expenses: 0, open_so_far: 1, open_in_month: 27 }} estimate={null} overheadsPaid={0} overheadsEstimate={1000} monthName="January" />);
		expect(screen.getByText(/estimate starts after the first shop day/i)).toBeTruthy();
	});
});
