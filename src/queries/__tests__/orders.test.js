// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../api/orders", () => ({ listKitchenOrders: vi.fn(), uploadRefundPhoto: vi.fn(), cancelOrder: vi.fn() }));
vi.mock("../../utils/compressImage", () => ({ compressImage: async (f) => f }));

import * as api from "../../api/orders";
import { useCancelOrder, useKitchenLoad } from "../orders";

const wrap = (client) => ({ children }) => React.createElement(QueryClientProvider, { client }, children);

describe("queries/orders useKitchenLoad", () => {
	it("turns pending orders into a dish count and a time window", async () => {
		api.listKitchenOrders.mockResolvedValue([
			{
				id: "ord-1",
				pos_order_status: "pending",
				created_at: new Date(Date.now() - 3000).toISOString(),
				order_lines: [
					{ kind: "item", quantity: 2, name_english: "Shan Noodles", menu_items: { category: "Noodles" } },
					{ kind: "item", quantity: 3, name_english: "Fried Rice", menu_items: { category: "Rice" } },
				],
			},
		]);
		const { result } = renderHook(() => useKitchenLoad(), { wrapper: wrap(new QueryClient()) });
		expect(result.current.timeWindow).toBe("10 – 15 mins"); // before the answer: the quiet-kitchen default
		await waitFor(() => expect(result.current.dishCount).toBe(5));
		expect(result.current.timeWindow).toBe("15 – 20 mins");
		expect(api.listKitchenOrders).toHaveBeenCalledWith(expect.any(String));
	});
});

describe("queries/orders useCancelOrder", () => {
	const photo = new File(["x"], "refund.jpg", { type: "image/jpeg" });

	it("uploads the refund photo, then cancels with its path", async () => {
		api.uploadRefundPhoto.mockResolvedValue("o1/p.jpg");
		api.cancelOrder.mockResolvedValue({});
		const { result } = renderHook(() => useCancelOrder(), { wrapper: wrap(new QueryClient()) });
		await result.current.mutateAsync({ id: "o1", reason: "spilled", photo });
		expect(api.uploadRefundPhoto).toHaveBeenCalledWith("o1", photo);
		expect(api.cancelOrder).toHaveBeenCalledWith("o1", "spilled", "o1/p.jpg");
	});

	it("cancels nothing when the upload fails", async () => {
		api.cancelOrder.mockClear();
		api.uploadRefundPhoto.mockRejectedValue(new Error("offline"));
		const { result } = renderHook(() => useCancelOrder(), { wrapper: wrap(new QueryClient()) });
		await expect(result.current.mutateAsync({ id: "o1", reason: "spilled", photo })).rejects.toThrow("offline");
		expect(api.cancelOrder).not.toHaveBeenCalled();
	});
});
