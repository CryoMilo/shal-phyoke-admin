// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));

import { AttentionCard, MonthCard, TodayCard } from "..";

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
