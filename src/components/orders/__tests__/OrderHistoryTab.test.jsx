// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import OrderHistoryTab from "../OrderHistoryTab";

const history = vi.hoisted(() => ({ data: [], isPending: false, isError: false }));
vi.mock("../../../queries/orders", () => ({
	useOrderHistory: () => ({ ...history, refetch: vi.fn() }),
	useChangePayment: () => ({ mutate: vi.fn(), isPending: false }),
	useRefundPhotoUrl: () => ({ data: undefined }),
}));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: true }) }));
vi.mock("../PrintKitchenTicketButton", () => ({ default: () => null }));

let wide = false;
beforeEach(() => {
	wide = false;
	history.data = [];
	history.isPending = false;
	history.isError = false;
	window.matchMedia = (q) => ({ matches: wide, media: q, addEventListener() {}, removeEventListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

const order = (i, over) => ({
	id: `o${i}`,
	order_number: `ORD-20261207-${String(i).padStart(3, "0")}`,
	order_type: "dine_in",
	table_number: 5,
	customer_name: null,
	pos_order_status: "completed",
	payment_status: "paid",
	payment_method: "qr",
	subtotal: 100,
	discount_amount: 0,
	delivery_fee: 0,
	total_amount: 100,
	notes: "",
	created_at: "2026-12-07T14:41:00Z",
	order_lines: [{ id: `l${i}`, kind: "item", position: 0, quantity: 2, line_total: 100, name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga" }],
	...over,
});

describe("Order history", () => {
	it("shows skeleton rows while the day loads", () => {
		history.isPending = true;
		render(<OrderHistoryTab />);
		expect(document.querySelector("[aria-busy='true']")).toBeTruthy();
		expect(screen.queryByText("No orders")).toBeNull();
	});

	it("lists orders as rows, not a wide table: name, full order number and the dishes", () => {
		history.data = [order(1), order(2, { order_type: "takeaway", table_number: 12 }), order(3, { order_type: "delivery", customer_name: "Ko Aung" })];
		render(<OrderHistoryTab />);
		expect(document.querySelector("table")).toBeNull();
		expect(screen.getByText("Table 5")).toBeTruthy();
		expect(screen.getByText("Buzzer 12")).toBeTruthy();
		expect(screen.getByText("Ko Aung")).toBeTruthy();
		expect(screen.getByText(/ORD-20261207-001/)).toBeTruthy();
		expect(screen.getAllByText("2x မုန့်ဟင်းခါး")).toHaveLength(3);
	});

	it("tags only orders that weren't completed, and how a paid one was paid", () => {
		history.data = [order(1), order(2, { pos_order_status: "cancelled", payment_status: "unpaid", payment_method: null }), order(3, { pos_order_status: "refunded", payment_status: "refunded" })];
		render(<OrderHistoryTab />);
		expect(screen.queryByText("Completed")).toBeNull();
		expect(screen.getByText("Cancelled")).toBeTruthy();
		expect(screen.getByText("Refunded")).toBeTruthy();
		expect(screen.getByText("QR")).toBeTruthy();
	});

	it("shows 30 rows, and Load more shows the next ones", () => {
		history.data = Array.from({ length: 45 }, (_, i) => order(i));
		render(<OrderHistoryTab />);
		expect(screen.getAllByRole("button", { name: /ORD-20261207/ })).toHaveLength(30);
		expect(screen.getByText("Showing 30 of 45 orders")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Load more" }));
		expect(screen.getAllByRole("button", { name: /ORD-20261207/ })).toHaveLength(45);
		expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
	});

	it("search finds an order by a dish name", () => {
		history.data = [order(1), order(2, { order_lines: [{ id: "x", kind: "item", position: 0, quantity: 1, line_total: 50, name_burmese: "ထမင်းကြော်", name_english: "Fried rice" }] })];
		render(<OrderHistoryTab />);
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "fried" } });
		expect(screen.getAllByRole("button", { name: /ORD-20261207/ })).toHaveLength(1);
		expect(screen.getByText("1x ထမင်းကြော်")).toBeTruthy();
	});

	it("Filter holds type, payment and status; a chosen filter shows as a chip that removes it", () => {
		history.data = [order(1), order(2, { payment_method: "cash" })];
		render(<OrderHistoryTab />);
		fireEvent.click(screen.getByRole("button", { name: /^Filter/ }));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByText("Order type")).toBeTruthy();
		expect(within(sheet).getByText("Status")).toBeTruthy();
		fireEvent.click(within(sheet).getByRole("radio", { name: "Cash" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 order" }));
		// hidden: vaul's close animation never ends in jsdom, so the page stays aria-hidden.
		const rows = () => screen.getAllByRole("button", { name: /ORD-20261207/, hidden: true });
		expect(rows()).toHaveLength(1);
		fireEvent.click(screen.getByRole("button", { name: "Remove filter Cash", hidden: true }));
		expect(rows()).toHaveLength(2);
	});

	it("on wide screens the filters open as a pop-over under the button", () => {
		wide = true;
		history.data = [order(1)];
		render(<OrderHistoryTab />);
		fireEvent.click(screen.getByRole("button", { name: /^Filter/ }));
		expect(document.querySelector("[data-vaul-drawer]")).toBeNull();
		expect(screen.getByRole("group", { name: "Filters" })).toBeTruthy();
	});

	it("on a wide desktop each order is one line under column headings", () => {
		wide = true;
		history.data = [order(1)];
		render(<OrderHistoryTab />);
		expect(screen.getByText("Customer / table")).toBeTruthy();
		const row = screen.getByRole("button", { name: /ORD-20261207-001/ });
		expect(within(row).getByText("21:41")).toBeTruthy();
		expect(within(row).getByText("Dine in")).toBeTruthy();
	});

	it("a row opens its details: number, items, notes, totals and the paid stamp", () => {
		history.data = [order(7, { notes: "Less spicy", order_type: "delivery", customer_name: "Ko Aung", customer_phone: "0812345678" })];
		render(<OrderHistoryTab />);
		fireEvent.click(screen.getByRole("button", { name: /ORD-20261207-007/ }));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByText("ORD-20261207-007")).toBeTruthy();
		expect(within(sheet).getByText("Less spicy")).toBeTruthy();
		expect(within(sheet).getByText("0812345678")).toBeTruthy();
		expect(within(sheet).getByText("2x မုန့်ဟင်းခါး")).toBeTruthy();
		expect(within(sheet).getByRole("img", { name: "Paid with QR" })).toBeTruthy();
	});
});
