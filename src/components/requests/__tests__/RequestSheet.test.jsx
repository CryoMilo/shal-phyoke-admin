// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ listStockChecks: vi.fn(), posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
const cust = vi.hoisted(() => ({ listCustomers: vi.fn(), linkMessenger: vi.fn() }));
vi.mock("../../../api/customers", () => cust);
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
const clip = vi.hoisted(() => ({ copyText: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../utils/clipboard", () => clip);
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

describe("RequestSheet: the Other place's plus code (2026-12-23)", () => {
	afterEach(cleanup);
	const other = { ...req, fulfilment: "delivery", fee: null, fee_done: null, address: "The Room, Tower B", phone: "0891234567", plus_code: "QJ8V+C2 Bangkok" };
	it("shows the code with Copy and Open in Maps, above the address", async () => {
		show(other);
		expect(screen.getByText("QJ8V+C2 Bangkok")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Copy plus code" }));
		await waitFor(() => expect(clip.copyText).toHaveBeenCalledWith("QJ8V+C2 Bangkok"));
		expect(screen.getByRole("link", { name: /Open in Maps/ }).getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=QJ8V%2BC2%20Bangkok");
		expect(screen.getByText("The Room, Tower B")).toBeTruthy();
	});
	it("shows nothing extra without a code", () => {
		show({ ...other, plus_code: null });
		expect(screen.queryByRole("button", { name: "Copy plus code" })).toBeNull();
	});
});
