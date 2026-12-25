// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import ActiveOrdersTab from "../ActiveOrdersTab";

const orders = vi.hoisted(() => ({ list: [] }));
const pay = vi.hoisted(() => vi.fn());
const mutation = vi.hoisted(() => () => ({ mutateAsync: vi.fn(), isPending: false }));
const cancel = vi.hoisted(() => vi.fn());
vi.mock("../../../queries/orders", () => ({
	useActiveOrders: () => ({ data: orders.list, refetch: vi.fn() }),
	usePayOrder: () => ({ mutateAsync: pay }),
	useCompleteOrder: mutation,
	useCancelOrder: () => ({ mutateAsync: cancel, isPending: false }),
	useOrderLink: mutation,
	useMarkReady: mutation,
	useSetOutForDelivery: mutation,
	useUndoStatus: mutation,
	useMarkDelivered: mutation,
	useReprintTicket: mutation,
	useSetRideLink: mutation,
	useSaveProof: mutation,
	useRemoveProof: mutation,
}));
vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));
vi.mock("../../../queries/trips", () => ({ useRecordStaffTrip: mutation, useRecordBolt: mutation, useUnmarkBolt: mutation }));
const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../requests/StockCheckSection", () => ({ StockCheckSection: () => <div>Stock card</div> }));
vi.mock("../PrintKitchenTicketButton", () => ({ default: () => null }));
vi.mock("../../common/WaitingTimeClock", () => ({ default: () => null }));
vi.mock("../DispatchSheet", () => ({ default: () => null }));
vi.mock("../../delivery/DeliveryTripSelectModal", () => ({ default: () => null }));
vi.mock("../../delivery/TodayTripsModal", () => ({ default: () => null }));

const order = (over) => ({
	id: "o1",
	order_number: "ORD-20261208-012",
	order_type: "dine_in",
	table_number: 5,
	payment_status: "unpaid",
	payment_method: null,
	subtotal: 100,
	discount_amount: 0,
	delivery_fee: 0,
	total_amount: 100,
	notes: "",
	created_at: new Date().toISOString(),
	order_lines: [],
	...over,
});

beforeEach(() => pay.mockReset().mockResolvedValue({}));
afterEach(cleanup);

const openTable = () => fireEvent.click(screen.getByText("Bills").closest(".cursor-pointer"));

it("staff and admins both see the stock check card", () => {
	orders.list = [];
	for (const isAdmin of [false, true]) {
		auth.isAdmin = isAdmin;
		render(<ActiveOrdersTab />);
		expect(screen.getByText("Stock card")).toBeTruthy();
		cleanup();
	}
	auth.isAdmin = false;
});

describe("Active orders pop-ups", () => {
	it("table bills show the full order ID, the general notes and how a paid bill was paid", () => {
		orders.list = [
			order({ notes: "Birthday, bring candles" }),
			order({ id: "o2", order_number: "ORD-20261208-013", payment_status: "paid", payment_method: "qr" }),
		];
		render(<ActiveOrdersTab />);
		openTable();
		expect(screen.getByText("#ORD-20261208-012")).toBeTruthy();
		expect(screen.getByText("Birthday, bring candles")).toBeTruthy();
		expect(screen.getByRole("img", { name: "Paid with QR" })).toBeTruthy();
		expect(screen.getAllByText("PAID").length).toBeGreaterThan(0);
	});

	it("a takeaway order opens the old-style pop-up: full ID, notes, the stamp and no PAID pill", () => {
		orders.list = [
			order({ order_type: "takeaway", table_number: 3, notes: "Call when ready", payment_status: "paid", payment_method: "cash" }),
		];
		render(<ActiveOrdersTab />);
		fireEvent.click(screen.getByText("Table 3").closest(".cursor-pointer"));
		expect(document.querySelector(".modal.modal-open")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Table 3" })).toBeTruthy();
		expect(screen.getByText(/ORD-20261208-012/)).toBeTruthy();
		expect(screen.getByText("Call when ready")).toBeTruthy();
		const stamp = screen.getByRole("img", { name: "Paid with Cash" });
		expect(stamp.textContent).toContain("CASH");
		expect(screen.queryByText("PAID")).toBeNull();
	});

	it("Pay table pays every unpaid bill of the table with the chosen method", async () => {
		orders.list = [
			order({ total_amount: 100 }),
			order({ id: "o2", order_number: "ORD-20261208-013", total_amount: 50 }),
			order({ id: "o3", order_number: "ORD-20261208-014", payment_status: "paid", payment_method: "cash" }),
		];
		render(<ActiveOrdersTab />);
		openTable();
		fireEvent.click(screen.getByRole("button", { name: /Pay table ฿150/ }));
		fireEvent.click(screen.getByRole("button", { name: "Pay table with Cash" }));
		fireEvent.click(screen.getByRole("button", { name: /Confirm Received ฿150/ }));
		await waitFor(() => expect(pay).toHaveBeenCalledTimes(2));
		expect(pay).toHaveBeenCalledWith({ id: "o1", method: "cash" });
		expect(pay).toHaveBeenCalledWith({ id: "o2", method: "cash" });
	});

	it("a delivered card says who delivered it instead of On the way", () => {
		orders.list = [
			order({ order_type: "delivery", customer_name: "Ko Aung", pos_order_status: "out_for_delivery", delivery_provider: "bolt", delivered_at: "2026-12-11T10:00:00Z", delivered_by_name: "Ko Min" }),
		];
		render(<ActiveOrdersTab />);
		expect(screen.getByText("Delivered by Ko Min")).toBeTruthy();
		expect(screen.queryByText("On the way")).toBeNull();
	});

	it("no emoji in the pop-ups", () => {
		orders.list = [order({ payment_status: "paid", payment_method: "cash" })];
		render(<ActiveOrdersTab />);
		openTable();
		const dialog = document.querySelector(".modal-open");
		expect(within(dialog).queryByText(/[✀-➿\u{1F300}-\u{1FAFF}☀-⛿]/u)).toBeNull();
	});

	it("staff refunding a paid table bill must give a reason and a photo", async () => {
		orders.list = [order({ payment_status: "paid", payment_method: "cash" })];
		render(<ActiveOrdersTab />);
		openTable();
		fireEvent.click(screen.getByRole("button", { name: "Refund Bill" }));
		expect(screen.getByRole("button", { name: /Confirm\s+Refund/ }).disabled).toBe(true);
		const photo = new File(["x"], "refund.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Take a photo"), { target: { files: [photo] } });
		expect(screen.getByRole("button", { name: /Confirm\s+Refund/ }).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Reason for the refund"), { target: { value: "spilled" } });
		fireEvent.click(screen.getByRole("button", { name: /Confirm\s+Refund/ }));
		await waitFor(() => expect(cancel).toHaveBeenCalledWith({ id: "o1", reason: "spilled", photo }));
	});
});
