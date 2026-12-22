// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "../../../api/client";

const api = vi.hoisted(() => ({ listStockChecks: vi.fn(), posAct: vi.fn() }));
vi.mock("../../../api/requests", () => api);
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { showToast } from "../../../utils/toastUtils";
import { StockCheckSection } from "../StockCheckSection";

const check = {
	id: "d1",
	count_at: new Date().toISOString(),
	asks: [{ index: 0, kind: "dish", source_id: "m1", name: "မုန့်ဟင်းခါး", need: 1, dishes: [] }],
};
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StockCheckSection /></QueryClientProvider>);

describe("StockCheckSection", () => {
	beforeEach(() => vi.clearAllMocks());
	afterEach(cleanup);
	it("shows the dishes to count, and nothing about the customer", async () => {
		api.listStockChecks.mockResolvedValue([check]);
		show();
		expect(await screen.findByText("မုန့်ဟင်းခါး")).toBeTruthy();
		expect(screen.getByText("Stock Check Request")).toBeTruthy();
		expect(screen.queryByText(/Minzayya|฿/)).toBeNull();
	});
	it("renders nothing with no checks", async () => {
		api.listStockChecks.mockResolvedValue([]);
		const { container } = show();
		await waitFor(() => expect(api.listStockChecks).toHaveBeenCalled());
		expect(container.textContent).toBe("");
	});
	it("closes the bar when another phone answered first", async () => {
		api.listStockChecks.mockResolvedValueOnce([check]).mockResolvedValue([]);
		api.posAct.mockRejectedValue(new ApiError("Already handled", { code: "not_yours" }));
		show();
		fireEvent.click(await screen.findByRole("button", { name: /Enough/ }));
		fireEvent.click(screen.getByRole("button", { name: /Send count/ }));
		await waitFor(() => expect(showToast.success).toHaveBeenCalledWith("Stock check answered on another phone"));
		await waitFor(() => expect(screen.queryByText("Stock Check Request")).toBeNull());
	});
});
