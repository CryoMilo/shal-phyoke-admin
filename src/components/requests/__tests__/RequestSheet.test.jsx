// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ listStockChecks: vi.fn(), posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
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
