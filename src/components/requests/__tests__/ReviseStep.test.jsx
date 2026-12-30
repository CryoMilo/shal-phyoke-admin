// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ posAct: vi.fn(), requestFoods: vi.fn() }));
vi.mock("../../../api/requests", () => api);
vi.mock("../../../api/customers", () => ({ listCustomers: vi.fn(), linkMessenger: vi.fn(), mergeCustomers: vi.fn(), mergeError: () => undefined }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { RequestSheet } from "../RequestSheet";
import { showToast } from "../../../utils/toastUtils";

const req = {
	id: "d1", status: "approval_wait", messenger_name: "Moe Moe", fulfilment: "pickup", fee: 0, fee_done: true, stock_done: true,
	asks: [], lines: [], items: [], sold_out: [], stage_at: new Date().toISOString(), discount: 0, quote: { discount: 0, total: 118 },
};
const foods = [
	{ key: "shared:p", name: "Pork", qty: 3, in: ["Pork rice", "Lunch set"], also: ["Big pork"] },
	{ key: "dish:t", name: "Tea salad", qty: 1, in: [], also: [] },
];
const onClose = vi.fn();
const show = (r = req) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RequestSheet r={r} onClose={onClose} /></QueryClientProvider>);
const button = (name) => screen.getByRole("button", { name });
const revise = async () => {
	fireEvent.click(button("Revise"));
	return screen.findByRole("checkbox", { name: /Pork/ });
};

describe("Revise (approved mockup, 2026-12-30)", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		api.requestFoods.mockResolvedValue(foods);
	});
	afterEach(cleanup);

	it("lists the foods and says what else goes off once ticked", async () => {
		show();
		const pork = await revise();
		expect(api.requestFoods).toHaveBeenCalledWith("d1");
		expect(pork.textContent).toBe("PorkIn Pork rice, Lunch set3x");
		fireEvent.click(pork);
		expect(pork.getAttribute("aria-checked")).toBe("true");
		expect(pork.textContent).toContain("Also turns off Big pork");
		expect(screen.getByRole("checkbox", { name: /Tea salad/ }).textContent).toBe("Tea salad1x");
	});
	it("sends the ticked foods back and closes", async () => {
		api.posAct.mockResolvedValue();
		show();
		const pork = await revise();
		expect(button("Send back").disabled).toBe(true);
		fireEvent.click(screen.getByRole("checkbox", { name: /Tea salad/ }));
		fireEvent.click(pork);
		fireEvent.click(pork);
		fireEvent.click(button("Send back"));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(api.posAct).toHaveBeenCalledWith("revise", { draft: "d1", foods: ["dish:t"] });
		expect(showToast.success).toHaveBeenCalledWith("Sent back to Moe Moe");
	});
	it("stays open with the ticks when it fails", async () => {
		api.posAct.mockRejectedValue(new Error("Couldn't send, try again"));
		show();
		fireEvent.click(await revise());
		fireEvent.click(button("Send back"));
		await waitFor(() => expect(showToast.error).toHaveBeenCalledWith("Couldn't send, try again"));
		expect(onClose).not.toHaveBeenCalled();
		expect(screen.getByRole("checkbox", { name: /Pork/ }).getAttribute("aria-checked")).toBe("true");
	});
	it("Back returns to the request", async () => {
		show();
		await revise();
		fireEvent.click(button("Back"));
		expect(button("Approve")).toBeTruthy();
	});
	it("works while the stock count and the fee are still open, and says when the list can't load", async () => {
		api.requestFoods.mockRejectedValue(new Error("Network problem, try again"));
		show({ ...req, fulfilment: "delivery", fee_done: null, asks: [{ answer: null }] });
		expect(button("Approve").disabled).toBe(true);
		fireEvent.click(button("Revise"));
		expect(await screen.findByText("Network problem, try again")).toBeTruthy();
	});
	it("is only there before approving", () => {
		for (const status of ["pay_wait", "slip_wait"]) {
			show({ ...req, status });
			expect(screen.queryByRole("button", { name: "Revise" })).toBeNull();
			cleanup();
		}
	});
});
