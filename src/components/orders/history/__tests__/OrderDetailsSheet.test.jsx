// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("../../PrintKitchenTicketButton", () => ({ default: () => null }));
vi.mock("../../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));

import { OrderDetailsSheet } from "../OrderDetailsSheet";

afterEach(cleanup);

describe("History order details", () => {
	it("shows who submitted the order", () => {
		render(
			<OrderDetailsSheet
				order={{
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
				}}
				onClose={() => {}}
			/>,
		);
		expect(screen.getByText("Submitted by Ma Thida")).toBeTruthy();
	});
});
