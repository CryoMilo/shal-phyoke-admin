// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const handlers = {};
vi.mock("../../api/realtime", () => ({
	subscribeShop: vi.fn((topic, fn) => {
		handlers[topic] = fn;
		return () => delete handlers[topic];
	}),
}));

import { REFRESH, useShopRealtime } from "../realtime";

const setup = () => {
	const client = new QueryClient();
	const spy = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
	const wrapper = ({ children }) => React.createElement(QueryClientProvider, { client }, children);
	renderHook(() => useShopRealtime(), { wrapper });
	return spy;
};
const calls = (spy, key) => spy.mock.calls.filter(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify(key)).length;

describe("useShopRealtime", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("merges a burst of order messages into one refresh per key", () => {
		const spy = setup();
		for (let i = 0; i < 25; i++) {
			vi.advanceTimersByTime(36);
			handlers["shop:orders"]({ id: `o${i}`, op: "UPDATE" });
		}
		vi.advanceTimersByTime(1000);
		expect(calls(spy, ["orders"])).toBe(1);
		expect(calls(spy, ["kitchenLoad"])).toBe(1);
	});

	it("messages 1.5 s apart refresh twice", () => {
		const spy = setup();
		handlers["shop:orders"]({ op: "UPDATE" });
		vi.advanceTimersByTime(1500);
		handlers["shop:orders"]({ op: "UPDATE" });
		vi.advanceTimersByTime(1000);
		expect(calls(spy, ["orders"])).toBe(2);
	});

	it("a menu message refreshes the menu and quick notes", () => {
		const spy = setup();
		handlers["shop:menu"]({ table: "menu_items", op: "UPDATE" });
		vi.advanceTimersByTime(1000);
		expect(calls(spy, ["menu"])).toBe(1);
		expect(calls(spy, ["quickNotes"])).toBe(1);
	});

	it("RESYNC refreshes the topic's lists at once, even ones fetched seconds ago", () => {
		const spy = setup();
		handlers["shop:orders"]({ op: "RESYNC" });
		// messages may have been missed while hidden, so freshness doesn't matter here
		expect(calls(spy, ["orders"])).toBe(1);
		expect(calls(spy, ["kitchenLoad"])).toBe(1);
		expect(calls(spy, ["menu"])).toBe(0);
		expect(spy.mock.calls.some(([f]) => f?.stale)).toBe(false);
	});

	it("waking up reads the stock once, not once per topic", () => {
		const spy = setup();
		for (const topic of ["shop:orders", "shop:menu", "shop:requests"]) {
			handlers[topic]({ op: "RESYNC" });
			vi.advanceTimersByTime(200);
		}
		vi.advanceTimersByTime(1000);
		expect(calls(spy, ["stock"])).toBe(1);
		for (const key of [["orders"], ["menu"], ["requests"]]) expect(calls(spy, key)).toBe(1);
	});

	it("orders, the menu and app orders each refresh what is left", () => {
		for (const topic of ["shop:orders", "shop:menu", "shop:requests"]) expect(REFRESH[topic]).toContainEqual(["stock"]);
	});
});
