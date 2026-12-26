// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "../../../api/client";

const api = vi.hoisted(() => ({ posAct: vi.fn(), stockBoard: vi.fn() }));
vi.mock("../../../api/requests", () => ({ posAct: api.posAct }));
vi.mock("../../../api/stock", () => ({ stockBoard: api.stockBoard }));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));
import { showToast } from "../../../utils/toastUtils";
import { StockCheckSection } from "../StockCheckSection";

// The Stock Check card, the same for staff and admins (approved mockup, 2026-12-25).
const at = (min) => new Date(Date.now() + min * 60_000).toISOString();
const ask = (over) => ({ index: 0, kind: "shared", source_id: "s1", name: "Drumstick", need: 3, dishes: [], used: [{ as: "dish", line: "Drum dish", qty: 3, each: 1 }], ...over });
const EMPTY = { asks: [], items: [] };
const item = (over) => ({ asks: [], items: [{ id: "s1", name: "Drumstick", state: "out", since: at(0), until: null, ordered: 0, ...over }] });
const show = (board) => {
	api.stockBoard.mockResolvedValueOnce(board).mockResolvedValue(EMPTY);
	return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StockCheckSection /></QueryClientProvider>);
};
const btn = (name) => screen.getByRole("button", { name });
const box = () => screen.getByLabelText("How many now");

beforeEach(() => {
	vi.resetAllMocks();
	api.posAct.mockResolvedValue();
});
afterEach(cleanup);

describe("the first count", () => {
	it("is a number, empty at first, with no limit of 20", async () => {
		show({ asks: [{ id: "d1", count_at: at(0), asks: [ask()] }], items: [] });
		expect(await screen.findByText("Count what's left")).toBeTruthy();
		expect(screen.getByText("This app order needs 3")).toBeTruthy();
		expect(screen.queryByText("Enough")).toBeNull();
		expect(box().value).toBe("");
		expect(btn(/Send count/).disabled).toBe(true);
		fireEvent.change(box(), { target: { value: "25" } });
		fireEvent.click(btn(/Send count/));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("count", { draft: "d1", index: 0, n: 25 }));
		await waitFor(() => expect(screen.queryByText("Count what's left")).toBeNull());
	});
	it("two orders waiting for the same item are one card", async () => {
		show({ asks: [{ id: "d1", count_at: at(0), asks: [ask()] }, { id: "d2", count_at: at(0), asks: [ask({ need: 2 }), ask({ index: 1, source_id: "s2", name: "Dough" })] }], items: [] });
		expect(await screen.findByText("App orders need 3 + 2")).toBeTruthy();
		expect(screen.getAllByText("Count what's left").length).toBe(2);
	});
	it("0 can be sent", async () => {
		show({ asks: [{ id: "d1", count_at: at(0), asks: [ask()] }], items: [] });
		fireEvent.click(await screen.findByRole("button", { name: "0" }));
		fireEvent.click(btn(/Send count/));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("count", { draft: "d1", index: 0, n: 0 }));
	});
});

describe("safe to sell first (approved mockup, 2026-12-27)", () => {
	const safe = (over) => ({ kind: "dish", source_id: "t1", name: "Tofu", safe: 3, sold: 3, since: at(0), ...over });
	it("at the number: a count, or Still plenty", async () => {
		show({ ...EMPTY, safe: [safe()] });
		expect(await screen.findByText("3 sold since the last check")).toBeTruthy();
		expect(screen.getByText(/Still plenty sells 3 more, then asks again/)).toBeTruthy();
		fireEvent.click(btn("5"));
		fireEvent.click(btn(/Send count/));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { kind: "dish", item: "t1", action: "safe", n: 5 }));
	});
	it("Still plenty needs no number", async () => {
		show({ ...EMPTY, safe: [safe()] });
		fireEvent.click(await screen.findByRole("button", { name: "Still plenty" }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { kind: "dish", item: "t1", action: "safe", n: null }));
	});
	it("an app order asking for the same dish is the same card", async () => {
		show({ asks: [{ id: "d1", count_at: at(0), asks: [ask({ kind: "dish", source_id: "t1", name: "Tofu", need: 2 })] }], items: [], safe: [safe()] });
		expect(await screen.findByText("This app order needs 2")).toBeTruthy();
		expect(screen.getAllByText("Count what's left").length).toBe(1);
		fireEvent.click(btn("Still plenty"));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { kind: "dish", item: "t1", action: "safe", n: null }));
	});
	it("no safe number, no Still plenty", async () => {
		show({ asks: [{ id: "d1", count_at: at(0), asks: [ask()] }], items: [], safe: [] });
		await screen.findByText("Count what's left");
		expect(screen.queryByRole("button", { name: "Still plenty" })).toBeNull();
	});
});

describe("ran out", () => {
	it("offers seven times and nothing else; Cooking waits for one", async () => {
		show(item());
		await screen.findByText("Ran out");
		expect(["5 min", "10 min", "15 min", "20 min", "30 min", "45 min", "1 hour"].every((n) => btn(n))).toBe(true);
		expect(screen.queryByRole("textbox")).toBeNull();
		expect(btn("Cooking").disabled).toBe(true);
		fireEvent.click(btn("1 hour"));
		fireEvent.click(btn("Cooking"));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { item: "s1", action: "cook", n: 60 }));
	});
	it("No more today", async () => {
		show(item());
		fireEvent.click(await screen.findByRole("button", { name: "No more today" }));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { item: "s1", action: "done" }));
	});
});

describe("cooking", () => {
	it("counts down, with +5 min and Ready now", async () => {
		show(item({ state: "cooking", since: null, until: at(12), ordered: 5 }));
		expect(await screen.findByText("5 already ordered")).toBeTruthy();
		expect(screen.getByText(/^1[12]:\d\d$/)).toBeTruthy();
		fireEvent.click(btn("+5 min"));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { item: "s1", action: "more" }));
	});
	it("time up: asks for the whole batch and says what is left to sell", async () => {
		show(item({ state: "cooking", since: at(-0.1), until: at(-0.1), ordered: 5 }));
		expect(await screen.findByText("Ready: how many now?")).toBeTruthy();
		fireEvent.change(box(), { target: { value: "25" } });
		expect(screen.getByText("20 to sell")).toBeTruthy();
		fireEvent.change(box(), { target: { value: "3" } });
		expect(screen.getByText("2 short")).toBeTruthy();
		fireEvent.click(btn(/Send count/));
		await waitFor(() => expect(api.posAct).toHaveBeenCalledWith("stock", { item: "s1", action: "count", n: 3 }));
	});
});

describe("the section", () => {
	it("is nothing when nothing is asked", async () => {
		const { container } = show(EMPTY);
		await waitFor(() => expect(api.stockBoard).toHaveBeenCalled());
		expect(container.textContent).toBe("");
	});
	it("closes quietly when another phone answered first", async () => {
		api.posAct.mockRejectedValue(new ApiError("Already handled", { code: "no_longer" }));
		show(item());
		fireEvent.click(await screen.findByRole("button", { name: "No more today" }));
		await waitFor(() => expect(screen.queryByText("Ran out")).toBeNull());
		expect(showToast.error).not.toHaveBeenCalled();
	});
	it("says so when it could not be sent, and stays", async () => {
		api.posAct.mockRejectedValue(new ApiError("Couldn't send, try again", { code: "500" }));
		api.stockBoard.mockResolvedValue(item());
		render(<QueryClientProvider client={new QueryClient()}><StockCheckSection /></QueryClientProvider>);
		fireEvent.click(await screen.findByRole("button", { name: "No more today" }));
		await waitFor(() => expect(showToast.error).toHaveBeenCalledWith("Couldn't send, try again"));
		expect(screen.getByText("Ran out")).toBeTruthy();
	});
});
