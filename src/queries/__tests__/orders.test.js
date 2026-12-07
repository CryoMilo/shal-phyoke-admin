// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../api/orders", () => ({ listKitchenOrders: vi.fn() }));

import * as api from "../../api/orders";
import { useKitchenLoad } from "../orders";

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
