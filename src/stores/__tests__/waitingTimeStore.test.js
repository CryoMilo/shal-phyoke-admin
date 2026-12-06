import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn() } }));
vi.mock("../../hooks/useShopOrdersChannel", () => ({ subscribeShopOrders: vi.fn() }));

import { supabase } from "../../services/supabase";
import { subscribeShopOrders } from "../../hooks/useShopOrdersChannel";
import useWaitingTimeStore from "../waitingTimeStore";

const mockOrders = (orders) => {
	const gte = vi.fn().mockResolvedValue({ data: orders, error: null });
	const inFn = vi.fn().mockReturnValue({ gte });
	const select = vi.fn().mockReturnValue({ in: inFn });
	select.in = inFn;
	supabase.from.mockReturnValue({ select });
	return select;
};

describe("waitingTimeStore", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		useWaitingTimeStore.setState({ dishCount: 0, timeWindow: "10 – 15 mins", status: "quick", loading: false, lastUpdated: null });
	});

	it("initializes with default wait time", () => {
		expect(useWaitingTimeStore.getState().timeWindow).toBe("10 – 15 mins");
		expect(useWaitingTimeStore.getState().dishCount).toBe(0);
	});

	it("computes the window from active orders' item lines", async () => {
		const select = mockOrders([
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
		const res = await useWaitingTimeStore.getState().fetchWaitingTime();
		expect(select).toHaveBeenCalledWith(expect.stringContaining("order_lines("));
		// Only statuses that exist in order_status (stage 3 rejects 'preparing'/'ready').
		expect(select.in).toHaveBeenCalledWith("pos_order_status", ["pending"]);
		expect(res.dishCount).toBe(5);
		expect(res.timeWindow).toBe("15 – 20 mins");
		expect(useWaitingTimeStore.getState().loading).toBe(false);
	});

	it("listens on shop:orders and refetches on any message, including RESYNC", async () => {
		mockOrders([]);
		const unsubscribe = vi.fn();
		subscribeShopOrders.mockReturnValue(unsubscribe);
		const stop = useWaitingTimeStore.getState().subscribeToOrders();
		expect(subscribeShopOrders).toHaveBeenCalledTimes(1);
		expect(supabase.from).toHaveBeenCalledTimes(1); // initial fetch

		const onMessage = subscribeShopOrders.mock.calls[0][0];
		onMessage({ op: "RESYNC" });
		expect(supabase.from).toHaveBeenCalledTimes(2);

		stop();
		expect(unsubscribe).toHaveBeenCalled();
	});
});
