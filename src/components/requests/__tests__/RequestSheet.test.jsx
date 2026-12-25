// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
const cust = vi.hoisted(() => ({ listCustomers: vi.fn(), linkMessenger: vi.fn() }));
vi.mock("../../../api/customers", () => cust);
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { RequestSheet } from "../RequestSheet";

const req = {
	id: "d1", status: "approval_wait", messenger_name: "Ko Zaw", fulfilment: "pickup", fee: 0, fee_done: true, stock_done: true,
	asks: [], lines: [], items: [], sold_out: [], stage_at: new Date().toISOString(), discount: 0,
	quote: { subtotal: 118, discount: 0, delivery_fee: 0, total: 118 },
};
const show = (r = req) => render(<QueryClientProvider client={new QueryClient()}><RequestSheet r={r} onClose={() => {}} /></QueryClientProvider>);

describe("RequestSheet: discount before approving", () => {
	beforeEach(() => vi.clearAllMocks());
	afterEach(cleanup);
	it("sends a typed discount", async () => {
		api.posAct.mockResolvedValue({ ok: true });
		show();
		const box = screen.getByLabelText("Discount");
		fireEvent.change(box, { target: { value: "20" } });
		fireEvent.blur(box);
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("discount", { draft: "d1", amount: 20 }));
	});
	it("sends nothing when the discount did not change", () => {
		show({ ...req, discount: 15 });
		const box = screen.getByLabelText("Discount");
		expect(box.value).toBe("15");
		fireEvent.blur(box);
		expect(api.posAct).not.toHaveBeenCalled();
	});
});

describe("RequestSheet: link an old customer", () => {
	afterEach(cleanup);
	it("a new Messenger links to the customer picked, same phone first", async () => {
		cust.listCustomers.mockImplementation(({ search }) =>
			Promise.resolve(search === "0892457781" ? [{ id: "c1", name: "Min Zayya", phone: "0892457781", total_orders: 14 }] : []));
		cust.linkMessenger.mockResolvedValue();
		show({ ...req, psid: "p1", phone: "0892457781", messenger_name: "Minzayya", customer: null });
		fireEvent.click(screen.getByRole("button", { name: /New customer/ }));
		expect(screen.getByText("Link Minzayya to a customer")).toBeTruthy();
		fireEvent.click(await screen.findByRole("button", { name: /Min Zayya/ }));
		await waitFor(() => expect(cust.linkMessenger).toHaveBeenCalledWith("c1", "p1"));
		expect(cust.linkMessenger).toHaveBeenCalledTimes(1);
	});
	it("Change takes it off the current customer first, so nothing is merged", async () => {
		cust.listCustomers.mockResolvedValue([{ id: "c2", name: "Min Zaw", total_orders: 2 }]);
		cust.linkMessenger.mockReset().mockResolvedValue();
		show({ ...req, psid: "p1", messenger_name: "Min", customer: { id: "c1", name: "Min Zayya", orders: 14 } });
		fireEvent.click(screen.getByRole("button", { name: "Change" }));
		fireEvent.click(await screen.findByRole("button", { name: /Min Zaw/ }));
		await waitFor(() => expect(cust.linkMessenger).toHaveBeenLastCalledWith("c2", "p1"));
		expect(cust.linkMessenger).toHaveBeenNthCalledWith(1, "c1", null);
	});
	it("a customer on another Messenger is not taken over; a near phone is not Same phone", async () => {
		cust.listCustomers.mockReset().mockImplementation(({ search }) =>
			Promise.resolve(search === "0892457781"
				? [{ id: "c3", name: "Ko Aung", phone: "08924577810", total_orders: 1 }]
				: [{ id: "c4", name: "Min Taken", messenger_psid: "other", total_orders: 3 }]));
		cust.linkMessenger.mockReset();
		show({ ...req, psid: "p1", phone: "0892457781", messenger_name: "Min", customer: null });
		fireEvent.click(screen.getByRole("button", { name: /New customer/ }));
		fireEvent.click(await screen.findByRole("button", { name: /Min Taken/ }));
		expect(screen.queryByText("Same phone")).toBeNull();
		expect(cust.linkMessenger).not.toHaveBeenCalled();
	});
});

describe("RequestSheet: possible match (mockup M1, 2026-12-24)", () => {
	beforeEach(() => vi.clearAllMocks());
	afterEach(cleanup);
	const matched = {
		...req, psid: "p9", fulfilment: "delivery", address: "Rich Park, Building B", phone: "089 555 0101", fee: 20, fee_done: true, customer: null, match_open: true,
		matches: [
			{ id: "m1", name: "Aye Aye", address: "Rich Park", phone: "081 234 5678", orders: 12 },
			{ id: "m2", name: "Aye Aye", address: "Lumpini A", phone: "0895550101", orders: 3 },
		],
	};
	it("holds Approve until a match is settled", () => {
		show(matched);
		expect(screen.getByText("Possible match")).toBeTruthy();
		expect(screen.getAllByRole("button", { name: /^Link/ })).toHaveLength(2);
		expect(screen.getByRole("button", { name: /New customer/ })).toBeTruthy();
		expect(screen.getByText("Waiting for the customer match")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Approve" }).disabled).toBe(true);
		expect(screen.getByText("Rich Park").tagName).toBe("MARK");
		expect(screen.getByText("0895550101").tagName).toBe("MARK");
	});
	it("Link sends the picked customer", async () => {
		api.posAct.mockResolvedValue({ ok: true });
		show(matched);
		fireEvent.click(screen.getAllByRole("button", { name: /^Link/ })[0]);
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("match", { draft: "d1", customer: "m1" }));
	});
	it("New customer sends none", async () => {
		api.posAct.mockResolvedValue({ ok: true });
		show(matched);
		fireEvent.click(screen.getByRole("button", { name: /New customer/ }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("match", { draft: "d1", customer: null }));
	});
	it("a settled match shows the usual link row", () => {
		show({ ...matched, match_open: false });
		expect(screen.queryByText("Possible match")).toBeNull();
		expect(screen.getByRole("button", { name: /Link to existing/ })).toBeTruthy();
	});
});

// Approve checks the stock once more (approved mockup, 2026-12-25).
describe("RequestSheet: stock", () => {
	beforeEach(() => vi.clearAllMocks());
	afterEach(cleanup);
	it("says what an order waits for while it cooks; Approve still works", () => {
		show({ ...req, cooking: [{ name: "Drumstick", qty: 3, until: new Date(Date.now() + 12 * 60_000).toISOString() }] });
		expect(screen.getByText("Waits for the new batch")).toBeTruthy();
		expect(screen.getByText(/Drumstick ×3 · ready in/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Approve" }).disabled).toBe(false);
	});
	it("too few left at Approve: says so and stays, also when the request leaves the list", async () => {
		api.posAct.mockRejectedValue(Object.assign(new Error("x"), { code: "short", short: [{ name: "Drumstick", need: 3, left: 1 }] }));
		const client = new QueryClient();
		const ui = (r) => <QueryClientProvider client={client}><RequestSheet r={r} onClose={() => {}} /></QueryClientProvider>;
		const { rerender } = render(ui(req));
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		expect(await screen.findByText("Not enough left")).toBeTruthy();
		rerender(ui(null));
		expect(screen.getByText("1 left")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		await waitFor(() => expect(screen.queryByText("Not enough left")).toBeNull());
	});
	it("a count still open waits for the Stock Check card", () => {
		show({ ...req, stock_done: null, count_at: new Date().toISOString(), asks: [{ answer: null }] });
		expect(screen.getByText("1 item to count in Active orders")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Approve" }).disabled).toBe(true);
	});
});
