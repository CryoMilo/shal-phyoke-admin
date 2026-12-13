// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ link: vi.fn(), ready: vi.fn(), undo: vi.fn(), complete: vi.fn(), cancel: vi.fn(), copy: vi.fn() }));
const hook = vi.hoisted(() => (fn) => () => ({ mutateAsync: fn, isPending: false }));
const auth = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../../queries/orders", () => ({
	useOrderLink: hook(m.link),
	useMarkReady: hook(m.ready),
	useUndoStatus: hook(m.undo),
	useCompleteOrder: hook(m.complete),
	useCancelOrder: hook(m.cancel),
	useSetRideLink: hook(vi.fn()),
	useSaveProof: hook(vi.fn()),
	useRemoveProof: hook(vi.fn()),
}));
vi.mock("../../../api/orders", () => ({ proofUrl: (p) => p }));
vi.mock("../../../utils/clipboard", () => ({ copyTextFrom: m.copy, copyText: vi.fn() }));
vi.mock("../PrintKitchenTicketButton", () => ({ default: () => <button>Print</button> }));

import { TakeawayModal } from "../TakeawayModal";

const order = (over) => ({
	id: "o1",
	order_number: "ORD-20261211-040",
	order_type: "takeaway",
	table_number: 4,
	customer_name: null,
	pos_order_status: "pending",
	payment_status: "unpaid",
	payment_method: null,
	created_by_name: "Ma Thida",
	subtotal: 100,
	discount_amount: 0,
	delivery_fee: 0,
	total_amount: 100,
	notes: "No ice",
	order_lines: [{ id: "l1", kind: "item", position: 1, quantity: 2, line_total: 100, name_burmese: "လက်ဖက်ရည်", parent_line_id: null }],
	...over,
});
const props = { onClose: vi.fn(), onPay: vi.fn() };
const show = (over) => render(<TakeawayModal order={order(over)} {...props} />);

beforeEach(() => {
	Object.values(m).forEach((f) => f.mockReset().mockResolvedValue("tok"));
	Object.values(props).forEach((f) => f.mockReset());
});
afterEach(cleanup);

describe("Takeaway pop-up (legacy modal)", () => {
	it("is a modal, not a sheet: buzzer, number, submitted by, notes, items", () => {
		show();
		expect(document.querySelector(".modal.modal-open")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Table 4" })).toBeTruthy();
		expect(screen.getByText("ORD-20261211-040")).toBeTruthy();
		expect(screen.getByText("Submitted by Ma Thida")).toBeTruthy();
		expect(screen.getByText("No ice")).toBeTruthy();
		expect(screen.getByText("2x လက်ဖက်ရည်")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Copy status link" })).toBeTruthy();
	});

	it("Ready, then Undo Ready", async () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "Ready" }));
		await waitFor(() => expect(m.ready).toHaveBeenCalledWith("o1"));
		cleanup();
		show({ pos_order_status: "ready" });
		expect(screen.queryByRole("button", { name: "Ready" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Undo Ready" }));
		await waitFor(() => expect(m.undo).toHaveBeenCalledWith("o1"));
	});

	it("unpaid: Cash hands over to the payment check", () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: /Cash/ }));
		expect(props.onPay).toHaveBeenCalledWith("cash");
	});

	it("paid: the stamp, no PAID badge, Complete closes it", async () => {
		show({ payment_status: "paid", payment_method: "qr" });
		expect(screen.getByRole("img", { name: "Paid with QR" })).toBeTruthy();
		expect(screen.queryByText("PAID")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Complete/ }));
		await waitFor(() => expect(m.complete).toHaveBeenCalledWith("o1"));
		await waitFor(() => expect(props.onClose).toHaveBeenCalled());
	});

	it("staff refunding a paid takeaway must give a reason and a photo", async () => {
		show({ payment_status: "paid", payment_method: "cash" });
		fireEvent.click(screen.getByRole("button", { name: "Refund bill" }));
		expect(screen.getByRole("button", { name: "Confirm refund" }).disabled).toBe(true);
		const photo = new File(["x"], "refund.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Take a photo"), { target: { files: [photo] } });
		expect(screen.getByRole("button", { name: "Confirm refund" }).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Reason for the refund"), { target: { value: "wrong order" } });
		fireEvent.click(screen.getByRole("button", { name: "Confirm refund" }));
		await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: "o1", reason: "wrong order", photo }));
	});

	it("cancel asks first", async () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
		fireEvent.click(screen.getByRole("button", { name: "Confirm cancel" }));
		await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: "o1" }));
	});
});
