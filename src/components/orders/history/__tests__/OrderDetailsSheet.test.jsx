// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("../../PrintKitchenTicketButton", () => ({ default: () => null }));
vi.mock("../../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));

import { OrderDetailsSheet } from "../OrderDetailsSheet";

afterEach(cleanup);

const past = (over) => ({
					id: "o1",
					order_number: "ORD-20261211-031",
					order_type: "takeaway",
					table_number: 2,
					pos_order_status: "completed",
					payment_status: "paid",
					payment_method: "cash",
					created_at: "2026-12-11T05:00:00Z",
					created_by_name: "Ma Thida",
					subtotal: 100,
					discount_amount: 0,
					delivery_fee: 0,
					total_amount: 100,
					order_lines: [],
					...over,
});

describe("History order details", () => {
	it("shows who submitted the order", () => {
		render(<OrderDetailsSheet order={past()} onClose={() => {}} />);
		expect(screen.getByText("Submitted by Ma Thida")).toBeTruthy();
		expect(screen.getByText("Takeaway")).toBeTruthy();
	});

	it("a delivered order's Type box says who delivered it", () => {
		render(<OrderDetailsSheet order={past({ order_type: "delivery", delivered_by_name: "Ko Min" })} onClose={() => {}} />);
		expect(screen.getByText("Delivered by - Ko Min")).toBeTruthy();
	});
});
