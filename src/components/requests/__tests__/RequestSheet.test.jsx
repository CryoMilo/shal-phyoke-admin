// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
const cust = vi.hoisted(() => ({ listCustomers: vi.fn(), linkMessenger: vi.fn(), mergeCustomers: vi.fn(), listCustomerCoupons: vi.fn(), mergeError: (c) => (c === "taken" ? "That customer is on another Messenger now." : undefined) }));
vi.mock("../../../api/customers", () => cust);
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { RequestSheet } from "../RequestSheet";
import { showToast } from "../../../utils/toastUtils";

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

const old = { id: "c1", name: "Min Thura", phone: "0865550119", total_orders: 14, total_spent: 900 };

describe("RequestSheet: merge by hand (approved mockup, 2026-12-25)", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		cust.listCustomers.mockImplementation(({ search }) => Promise.resolve(search === "0865550119" ? [old] : []));
	});
	afterEach(cleanup);
	const fresh = { ...req, psid: "p1", phone: "0865550119", messenger_name: "Minthura", customer: null };
	const pickOld = async () => {
		fireEvent.click(screen.getByRole("button", { name: /Merge/ }));
		fireEvent.click(await screen.findByRole("button", { name: /Min Thura/ }));
	};
	it("a new Messenger goes on the customer picked, under the app name", async () => {
		show(fresh);
		expect(screen.getByText("First order from this Messenger")).toBeTruthy();
		await pickOld();
		expect(screen.getByText("This order")).toBeTruthy();
		expect(screen.getByText("plus this one")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		await waitFor(() => expect(cust.linkMessenger).toHaveBeenCalledWith("c1", "p1", false));
	});
	it("the old name can stay", async () => {
		show(fresh);
		await pickOld();
		fireEvent.click(screen.getByRole("radio", { name: /Min Thura/ }));
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		await waitFor(() => expect(cust.linkMessenger).toHaveBeenCalledWith("c1", "p1", true));
	});
	it("the picked name survives a live update of the request", async () => {
		const client = new QueryClient();
		const ui = (r) => <QueryClientProvider client={client}><RequestSheet r={r} onClose={() => {}} /></QueryClientProvider>;
		const { rerender } = render(ui(fresh));
		await pickOld();
		fireEvent.click(screen.getByRole("radio", { name: /Min Thura/ }));
		rerender(ui({ ...fresh }));
		expect(screen.getByRole("radio", { name: /Min Thura/ }).checked).toBe(true);
	});
	it("a Messenger with its own customer merges the two: no second name is left", async () => {
		show({ ...fresh, customer: { id: "c9", name: "Minthura", messenger_psid: "p1", phone: "0865550119", total_orders: 2 } });
		await pickOld();
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		await waitFor(() => expect(cust.mergeCustomers).toHaveBeenCalledWith("c9", "c1", "c9"));
		expect(cust.linkMessenger).not.toHaveBeenCalled();
	});
	it("a customer on another Messenger can't be picked", async () => {
		cust.listCustomers.mockResolvedValue([{ ...old, messenger_psid: "other" }]);
		show(fresh);
		fireEvent.click(screen.getByRole("button", { name: /Merge/ }));
		expect((await screen.findByRole("button", { name: /Min Thura/ })).disabled).toBe(true);
	});
	it("a merged customer shows who they were", () => {
		show({ ...fresh, customer: { id: "c1", name: "Minthura", total_orders: 14, other_names: "Min Thura", messenger_psid: "p1" } });
		expect(screen.getByText("14 orders before this · was Min Thura")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Merge/ })).toBeNull();
	});
});

describe("RequestSheet: is this them? (approved mockup, 2026-12-25)", () => {
	beforeEach(() => vi.resetAllMocks());
	afterEach(cleanup);
	const matched = {
		...req, psid: "p9", messenger_name: "Aye Aye", fulfilment: "delivery", address: "Rich Park, 7C", phone: "089 555 0101", fee: 20, fee_done: true, customer: null, match_open: true,
		matches: [{ id: "m1", name: "Ma Aye", delivery_address: "Rich Park", phone: "0895550101", total_orders: 31, last_order_at: "2026-12-19T05:00:00Z" }],
	};
	it("holds Approve until the customer is settled, and marks what is the same", () => {
		show(matched);
		expect(screen.getByText("Is this Ma Aye?")).toBeTruthy();
		expect(screen.getByText("31 orders · last 19 Dec")).toBeTruthy();
		expect(screen.getByText("Settle the customer first")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Approve" }).disabled).toBe(true);
		expect(screen.getByText("Rich Park").tagName).toBe("MARK");
		expect(screen.getByText("0895550101").tagName).toBe("MARK");
	});
	it("several candidates ask which one", () => {
		show({ ...matched, matches: [...matched.matches, { id: "m2", name: "Aye Aye", total_orders: 1 }] });
		expect(screen.getByText("Is this one of them?")).toBeTruthy();
	});
	it("Merge shows the result first, then sends the customer and the name choice", async () => {
		show(matched);
		fireEvent.click(screen.getByRole("button", { name: "Merge with Ma Aye" }));
		expect(api.posAct).not.toHaveBeenCalled();
		expect(screen.getByText("Merge into one customer")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("match", { draft: "d1", customer: "m1", keep_old: false }));
	});
	it("a refused merge says why and goes back to the request", async () => {
		api.posAct.mockRejectedValue(Object.assign(new Error("x"), { code: "taken" }));
		show(matched);
		fireEvent.click(screen.getByRole("button", { name: "Merge with Ma Aye" }));
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		await waitFor(() => expect(showToast.error).toHaveBeenCalledWith("That customer is on another Messenger now."));
		expect(screen.getByText("Is this Ma Aye?")).toBeTruthy();
	});
	it("No, new customer sends none", async () => {
		show(matched);
		fireEvent.click(screen.getByRole("button", { name: "No, new customer" }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("match", { draft: "d1", customer: null }));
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
	it("a dish switched off meanwhile: Approve says which one", async () => {
		api.posAct.mockRejectedValue(Object.assign(new Error("x"), { code: "short", short: [{ name: "Mohinga", need: 2, left: 0, off: true }] }));
		show(req);
		fireEvent.click(screen.getByRole("button", { name: "Approve" }));
		expect(await screen.findByText("switched off")).toBeTruthy();
		expect(screen.getByText("Not available")).toBeTruthy();
		expect(screen.queryByText(/needs 2|Not enough left/)).toBeNull();
	});
	it("a count still open waits for the Stock Check card", () => {
		show({ ...req, stock_done: null, count_at: new Date().toISOString(), asks: [{ answer: null }] });
		expect(screen.getByText("1 item to count in Active orders")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Approve" }).disabled).toBe(true);
	});
});
