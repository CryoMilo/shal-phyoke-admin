import { describe, it, expect, vi } from "vitest";

vi.mock("../../services/supabase", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import { supabase } from "../../services/supabase";
import { listOrdersForDay, createOrder } from "../orders";
import { getBangkokDayRange } from "../../utils/dateUtils";

const recorder = (data) => {
	const calls = [];
	const q = { then: (res, rej) => Promise.resolve({ data, error: null }).then(res, rej) };
	for (const m of ["select", "in", "gte", "lte", "order", "limit", "eq"]) q[m] = (...a) => (calls.push([m, ...a]), q);
	return { q, calls };
};

describe("api/orders", () => {
	it("listOrdersForDay sends the Bangkok day range and limit(1000)", async () => {
		const { q, calls } = recorder([]);
		supabase.from.mockReturnValue(q);
		const day = new Date("2026-12-07T20:00:00Z"); // already the 8th in Bangkok
		await listOrdersForDay(day);
		const { start, end } = getBangkokDayRange(day);
		expect(calls).toContainEqual(["gte", "created_at", start]);
		expect(calls).toContainEqual(["lte", "created_at", end]);
		expect(calls).toContainEqual(["in", "pos_order_status", ["completed", "cancelled"]]);
		expect(calls).toContainEqual(["limit", 1000]);
	});

	it("createOrder calls create_order and throws an ApiError on failure", async () => {
		supabase.rpc.mockResolvedValue({ data: null, error: { message: "Item not available" } });
		await expect(createOrder({ lines: [] })).rejects.toMatchObject({ name: "ApiError", message: "Item not available" });
		expect(supabase.rpc).toHaveBeenCalledWith("create_order", { p: { lines: [] } });
	});
});
