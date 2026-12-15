// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({
	link: vi.fn(),
	ready: vi.fn(),
	out: vi.fn(),
	undo: vi.fn(),
	delivered: vi.fn(),
	ride: vi.fn(),
	save: vi.fn(),
	remove: vi.fn(),
	complete: vi.fn(),
	cancel: vi.fn(),
	reprint: vi.fn(),
	bolt: vi.fn(),
	unbolt: vi.fn(),
	copy: vi.fn(),
}));
const auth = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
const hook = vi.hoisted(() => (fn) => () => ({ mutateAsync: fn, isPending: false }));
vi.mock("../../../queries/orders", () => ({
	useOrderLink: hook(m.link),
	useMarkReady: hook(m.ready),
	useSetOutForDelivery: hook(m.out),
	useUndoStatus: hook(m.undo),
	useMarkDelivered: hook(m.delivered),
	useSetRideLink: hook(m.ride),
	useSaveProof: hook(m.save),
	useRemoveProof: hook(m.remove),
	useCompleteOrder: hook(m.complete),
	useCancelOrder: hook(m.cancel),
	useReprintTicket: hook(m.reprint),
}));
vi.mock("../../../queries/trips", () => ({ useRecordBolt: hook(m.bolt), useUnmarkBolt: hook(m.unbolt) }));
vi.mock("../../../api/orders", () => ({ proofUrl: (p) => `https://cdn.test/${p}` }));
vi.mock("../../../utils/clipboard", () => ({ copyTextFrom: m.copy, copyText: vi.fn() }));
vi.mock("../DispatchSheet", () => ({
	default: ({ isOpen, onClose }) =>
		isOpen ? (
			<div role="dialog" aria-label="Dispatch sheet">
				<button onClick={onClose}>Close dispatch</button>
			</div>
		) : null,
}));
vi.mock("../../../hooks/useMediaQuery", () => ({ useMediaQuery: () => true, WIDE: "" }));

import { OrderSheet } from "../OrderSheet";

const order = (over) => ({
	id: "o1",
	order_number: "ORD-20261211-031",
	order_type: "delivery",
	customer_name: "Ko Aung",
	customer_phone: "0812345678",
	delivery_address: "Soi 24",
	customers: { building_info: "Tower B" },
	pos_order_status: "pending",
	payment_status: "unpaid",
	payment_method: null,
	delivery_provider: null,
	delivery_trip_id: null,
	ride_link: null,
	proof_path: null,
	subtotal: 100,
	discount_amount: 0,
	delivery_fee: 40,
	total_amount: 140,
	notes: "",
	created_by_name: "Ma Thida",
	delivered_at: null,
	delivered_by_name: null,
	order_lines: [{ id: "l1", kind: "item", position: 1, quantity: 2, line_total: 100, name_burmese: "ရှမ်းခေါက်ဆွဲ", parent_line_id: null }],
	...over,
});
const props = { onClose: vi.fn(), onPay: vi.fn() };
const show = (over) => render(<OrderSheet order={order(over)} {...props} />);
const footerButtons = () => screen.getAllByRole("button").map((b) => b.textContent.trim());

beforeEach(() => {
	auth.isAdmin = true;
	Object.values(m).forEach((f) => f.mockReset().mockResolvedValue("tok123"));
	Object.values(props).forEach((f) => f.mockReset());
});
afterEach(cleanup);

describe("Order sheet", () => {
	it("puts the name, number, link button and address at the top, and the items below", () => {
		show();
		expect(screen.getByRole("dialog", { name: "Ko Aung" })).toBeTruthy();
		expect(screen.getByText(/ORD-20261211-031/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Copy status link" })).toBeTruthy();
		expect(screen.getByText("Soi 24")).toBeTruthy();
		expect(screen.getByText("Tower B")).toBeTruthy();
		expect(screen.getByText("2x ရှမ်းခေါက်ဆွဲ")).toBeTruthy();
		expect(screen.queryByText(/Status link for the customer/)).toBeNull();
	});

	it("copies the customer's link from the header", async () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "Copy status link" }));
		await waitFor(() => expect(m.copy).toHaveBeenCalled());
		await expect(m.copy.mock.calls[0][0]).resolves.toBe(`${window.location.origin}/track/tok123`);
	});

	it("a paid order shows the stamp, not a PAID pill", () => {
		show({ payment_status: "paid", payment_method: "qr", delivery_provider: "bolt" });
		expect(screen.getByRole("img", { name: "Paid with QR" })).toBeTruthy();
		expect(screen.queryByText("PAID")).toBeNull();
	});

	it("a delivery's tool bar: Dispatch, Bolt, Photo, More", () => {
		show();
		for (const name of ["Dispatch", "Bolt", "Photo", "More"]) expect(screen.getByRole("button", { name })).toBeTruthy();
	});

	it("Dispatch opens on top; closing it comes back to the order", () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "Dispatch" }));
		expect(screen.getByRole("dialog", { name: "Dispatch sheet" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Close dispatch" }));
		expect(screen.getByRole("dialog", { name: "Ko Aung" })).toBeTruthy();
		expect(props.onClose).not.toHaveBeenCalled();
	});

	it("phone, address and building each sit on their own line", () => {
		show();
		for (const t of ["0812345678", "Soi 24", "Tower B"]) expect(screen.getByText(t).closest("[data-line]")).toBeTruthy();
	});

	it("Ready and Out for delivery carry an icon before the words", () => {
		show();
		expect(screen.getByRole("button", { name: "Ready" }).firstElementChild.tagName).toBe("svg");
		cleanup();
		show({ pos_order_status: "ready" });
		expect(screen.getByRole("button", { name: "Out for delivery" }).firstElementChild.tagName).toBe("svg");
	});

	it("one status step at a time: Ready first, then Out for delivery", async () => {
		show();
		expect(screen.queryByRole("button", { name: /Out for delivery/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Ready" }));
		await waitFor(() => expect(m.ready).toHaveBeenCalledWith("o1"));
		cleanup();
		show({ pos_order_status: "ready" });
		fireEvent.click(screen.getByRole("button", { name: "Out for delivery" }));
		await waitFor(() => expect(m.out).toHaveBeenCalledWith({ id: "o1" }));
		cleanup();
		show({ order_type: "takeaway", pos_order_status: "ready" });
		expect(screen.queryByRole("button", { name: /Ready|Out for delivery/ })).toBeNull();
	});

	it("More opens its own sheet; closing it comes back to the order", () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		expect(screen.getByRole("dialog", { name: "More" })).toBeTruthy();
		expect(screen.queryByRole("dialog", { name: "Ko Aung" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Back to order" }));
		expect(screen.getByRole("dialog", { name: "Ko Aung" })).toBeTruthy();
	});

	it("Undo lives in More", async () => {
		show({ pos_order_status: "ready" });
		expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: "Undo Ready" }));
		await waitFor(() => expect(m.undo).toHaveBeenCalledWith("o1"));
	});

	it("staff refunding a paid order must give a reason and a photo", async () => {
		auth.isAdmin = false;
		show({ payment_status: "paid", payment_method: "cash" });
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: "Refund bill" }));
		expect(screen.getByRole("button", { name: "Confirm refund" }).disabled).toBe(true);
		const photo = new File(["x"], "refund.jpg", { type: "image/jpeg" });
		fireEvent.change(screen.getByLabelText("Take a photo"), { target: { files: [photo] } });
		expect(screen.getByRole("button", { name: "Confirm refund" }).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Reason for the refund"), { target: { value: "customer left" } });
		fireEvent.click(screen.getByRole("button", { name: "Confirm refund" }));
		await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: "o1", reason: "customer left", photo }));
		auth.isAdmin = true;
	});

	it("an admin refunds without a reason", async () => {
		show({ payment_status: "paid", payment_method: "cash" });
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: "Refund bill" }));
		expect(screen.queryByLabelText("Reason for the refund")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Confirm refund" }));
		await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: "o1" }));
	});

	it("More has the kitchen ticket and a confirmed cancel", async () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: "Print kitchen ticket" }));
		await waitFor(() => expect(m.reprint).toHaveBeenCalledWith("o1"));
		fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
		expect(m.cancel).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Confirm cancel" }));
		await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: "o1" }));
	});

	it("unpaid: Cash and QR hand over to the payment check", () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: /Cash/ }));
		expect(props.onPay).toHaveBeenCalledWith(expect.objectContaining({ id: "o1" }), "cash");
	});

	it("paid with no rider: Complete says what is missing", () => {
		show({ payment_status: "paid", payment_method: "cash" });
		const done = screen.getByRole("button", { name: /Complete/ });
		expect(done.disabled).toBe(true);
		expect(done.textContent).toMatch(/assign a trip or Bolt/);
	});

	it("paid and on Bolt: Complete closes it", async () => {
		show({ payment_status: "paid", payment_method: "cash", delivery_provider: "bolt" });
		fireEvent.click(screen.getByRole("button", { name: /Complete/ }));
		await waitFor(() => expect(m.complete).toHaveBeenCalledWith("o1"));
		await waitFor(() => expect(props.onClose).toHaveBeenCalled());
	});

	it("Bolt marks the order as Bolt and opens the link box under the bar", async () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "Bolt" }));
		await waitFor(() => expect(m.bolt).toHaveBeenCalledWith({ orderIds: ["o1"] }));
		expect(screen.getByLabelText("Bolt / Grab link")).toBeTruthy();
	});

	it("the link box picks the link out of a pasted Bolt message; saved links get a green open button", async () => {
		show({ delivery_provider: "bolt", ride_link: "https://ride.bolt.eu/?s=old" });
		fireEvent.click(screen.getByRole("button", { name: "Bolt" }));
		expect(m.unbolt).not.toHaveBeenCalled();
		expect(screen.getByRole("link", { name: "Open ride link" }).getAttribute("href")).toBe("https://ride.bolt.eu/?s=old");
		const box = screen.getByLabelText("Bolt / Grab link");
		fireEvent.paste(box, {
			clipboardData: { getData: () => "A Bolt Send delivery is on the way: https://ride.bolt.eu/?s=i2eLUevctiwE\n\nPickup: Shal Phyoke" },
		});
		expect(box.value).toBe("https://ride.bolt.eu/?s=i2eLUevctiwE");
		fireEvent.change(screen.getByLabelText("Ride cost"), { target: { value: "79" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(m.ride).toHaveBeenCalledWith({ id: "o1", link: "https://ride.bolt.eu/?s=i2eLUevctiwE", cost: 79 }));
	});

	it("the saved ride cost shows to staff, and changing only the cost offers Save", async () => {
		show({ delivery_provider: "bolt", ride_link: "https://ride.bolt.eu/?s=old", ride_cost: 79 });
		fireEvent.click(screen.getByRole("button", { name: "Bolt" }));
		const cost = screen.getByLabelText("Ride cost");
		expect(cost.value).toBe("79");
		fireEvent.change(cost, { target: { value: "85" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(m.ride).toHaveBeenCalledWith({ id: "o1", link: "https://ride.bolt.eu/?s=old", cost: 85 }));
	});

	it("a staff trip: Bolt shows the trip and can't be pressed", () => {
		show({ delivery_trip_id: "t1" });
		expect(screen.getByRole("button", { name: "Trip" }).disabled).toBe(true);
	});

	it("takeaway has only More in the bar", () => {
		show({ order_type: "takeaway" });
		expect(screen.queryByRole("button", { name: "Bolt" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Dispatch" })).toBeNull();
		expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
		expect(footerButtons()).not.toContain("");
	});

	it("shows who submitted the order near the top", () => {
		show({ order_type: "takeaway" });
		expect(screen.getByText("Submitted by Ma Thida")).toBeTruthy();
	});

	it("out for delivery: staff tap Delivered (with an icon)", async () => {
		show({ pos_order_status: "out_for_delivery", delivery_provider: "bolt" });
		const btn = screen.getByRole("button", { name: "Delivered" });
		expect(btn.firstElementChild.tagName).toBe("svg");
		fireEvent.click(btn);
		await waitFor(() => expect(m.delivered).toHaveBeenCalledWith("o1"));
	});

	it("once delivered: 'Delivered by' above Complete, no Delivered button, Undo Delivered in More", async () => {
		show({ pos_order_status: "out_for_delivery", delivery_provider: "bolt", payment_status: "paid", payment_method: "cash", delivered_at: "2026-12-11T10:00:00Z", delivered_by_name: "Ko Min" });
		expect(screen.queryByRole("button", { name: "Delivered" })).toBeNull();
		const line = screen.getByText("Delivered by Ko Min");
		const done = screen.getByRole("button", { name: /Complete/ });
		expect(line.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: "Undo Delivered" }));
		await waitFor(() => expect(m.undo).toHaveBeenCalledWith("o1"));
	});

	it("More's buttons have icons; Cancel is red", () => {
		show();
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		expect(screen.getByRole("button", { name: "Print kitchen ticket" }).firstElementChild.tagName).toBe("svg");
		const cancel = screen.getByRole("button", { name: "Cancel order" });
		expect(cancel.firstElementChild.tagName).toBe("svg");
		expect(cancel.className).toMatch(/text-error/);
	});

	it("staff can't complete a delivery: no Complete button, Delivered is as far as they go", () => {
		auth.isAdmin = false;
		show({ pos_order_status: "out_for_delivery", delivery_provider: "bolt", payment_status: "paid", payment_method: "cash", delivered_at: "2026-12-11T10:00:00Z", delivered_by_name: "Ko Min" });
		expect(screen.queryByRole("button", { name: /Complete/ })).toBeNull();
		expect(screen.getByText("Delivered by Ko Min")).toBeTruthy();
	});

	it("staff still complete takeaway orders", () => {
		auth.isAdmin = false;
		show({ order_type: "takeaway", payment_status: "paid", payment_method: "cash" });
		expect(screen.getByRole("button", { name: /Complete/ })).toBeTruthy();
	});
});
