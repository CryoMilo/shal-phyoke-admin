// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../PrintKitchenTicketButton", () => ({ default: () => null }));
vi.mock("../../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
const change = vi.fn();
vi.mock("../../../../queries/orders", () => ({
	useChangePayment: () => ({ mutate: (vars, opts) => { change(vars); opts?.onSuccess?.(); }, isPending: false }),
	useRefundPhotoUrl: (path, enabled) => ({ data: enabled && path ? `https://signed/${path}` : undefined }),
}));
const auth = { isAdmin: true };
vi.mock("../../../../contexts/AuthContext", () => ({ useAuth: () => auth }));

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

	it("a paid order can switch between cash and QR", () => {
		render(<OrderDetailsSheet order={past()} onClose={() => {}} />);
		const qr = screen.getByRole("radio", { name: "QR" });
		expect(screen.getByRole("radio", { name: "Cash" }).getAttribute("aria-checked")).toBe("true");
		fireEvent.click(qr);
		expect(change).toHaveBeenCalledWith({ id: "o1", method: "qr" });
		expect(qr.getAttribute("aria-checked")).toBe("true");
	});

	it("an unpaid or refunded order has no switch", () => {
		render(<OrderDetailsSheet order={past({ payment_status: "refunded", pos_order_status: "cancelled" })} onClose={() => {}} />);
		expect(screen.queryByRole("radio", { name: "QR" })).toBeNull();
	});

	it("shows a refund's reason, who refunded it and, to admins, its photo", () => {
		const refunded = past({ pos_order_status: "cancelled", payment_status: "refunded", cancel_reason: "spilled", cancelled_by_name: "Su Su", refund_photo_path: "o1/p.jpg" });
		render(<OrderDetailsSheet order={refunded} onClose={() => {}} />);
		expect(screen.getByText("spilled")).toBeTruthy();
		expect(screen.getByText("Refunded by Su Su")).toBeTruthy();
		expect(screen.getByRole("img", { name: "Refund photo" }).getAttribute("src")).toBe("https://signed/o1/p.jpg");
		cleanup();
		auth.isAdmin = false;
		render(<OrderDetailsSheet order={refunded} onClose={() => {}} />);
		expect(screen.queryByRole("img", { name: "Refund photo" })).toBeNull();
		auth.isAdmin = true;
	});
});
