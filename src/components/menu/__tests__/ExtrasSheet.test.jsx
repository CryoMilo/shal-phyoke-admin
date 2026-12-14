// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import ExtrasSheet from "../ExtrasSheet";

const { add, update, remove } = vi.hoisted(() => ({
	add: vi.fn(() => Promise.resolve()),
	update: vi.fn(() => Promise.resolve()),
	remove: vi.fn(() => Promise.resolve()),
}));

const EGG = { id: "x1", name_burmese: "ကြက်ဥ", name_english: "Fried egg", price: 15, category: "Extra" };
const PORK = { id: "x2", name_burmese: "ဝက်သား", name_english: "Pork", price: 25, category: "Extra" };
const TOFU = { id: "x3", name_burmese: "တိုဟူး", name_english: "Tofu", price: 10, category: "Extra" };
const EXTRAS = {
	data: [
		{ id: "e1", extra_item_id: "x1", sort_order: 0, additional_price: 15, max_quantity: 2, is_default: false, extra_item: EGG },
		{ id: "e2", extra_item_id: "x2", sort_order: 1, additional_price: 20, max_quantity: 1, is_default: true, extra_item: PORK },
	],
	isPending: false,
};

vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: [EGG, PORK, TOFU, { id: "m1", name_burmese: "ထမင်း", category: "Rice", price: 40 }] }),
	// One stable result, as react-query gives between renders.
	useMenuExtras: () => EXTRAS,
	useAddExtra: () => ({ mutateAsync: add, isPending: false }),
	useUpdateExtra: () => ({ mutate: update, mutateAsync: update, isPending: false }),
	useRemoveExtra: () => ({ mutateAsync: remove, isPending: false }),
}));

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const open = () => render(<ExtrasSheet open onOpenChange={() => {}} menuItemId="m1" />);

describe("ExtrasSheet", () => {
	it("lists the dish's extras with price, limit and default", () => {
		open();
		expect(screen.getByText("ကြက်ဥ")).toBeTruthy();
		expect(screen.getByText("+฿15 · up to 2")).toBeTruthy();
		expect(screen.getByText("+฿20 · up to 1 · Included")).toBeTruthy();
	});

	it("moves an extra down and saves the new order", () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: "Move ကြက်ဥ down" }));
		expect(update).toHaveBeenCalledWith({ id: "e2", updates: { sort_order: 0 } });
		expect(update).toHaveBeenCalledWith({ id: "e1", updates: { sort_order: 1 } });
	});

	it("adds an extra picked from the Extra items not already on the dish", async () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: "Add extra" }));
		expect(screen.queryByRole("button", { name: /Fried egg/ })).toBeNull();
		fireEvent.change(screen.getByPlaceholderText("Search extras"), { target: { value: "tof" } });
		fireEvent.click(screen.getByRole("button", { name: /Tofu/ }));
		expect(screen.getByLabelText("Extra price").value).toBe("10");
		fireEvent.click(screen.getByRole("button", { name: "Add" }));
		await waitFor(() =>
			expect(add).toHaveBeenCalledWith({ menu_item_id: "m1", extra_item_id: "x3", additional_price: 10, max_quantity: 1, is_default: false, sort_order: 2 }),
		);
		await waitFor(() => expect(screen.getByRole("button", { name: "Add extra" })).toBeTruthy());
	});

	it("Add stays off until an extra is picked", () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: "Add extra" }));
		expect(screen.getByRole("button", { name: "Add" }).disabled).toBe(true);
	});

	it("edits an extra's price and limit", async () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: /^ဝက်သား/ }));
		fireEvent.change(screen.getByLabelText("Extra price"), { target: { value: "30" } });
		fireEvent.change(screen.getByLabelText("Most per order"), { target: { value: "3" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(update).toHaveBeenCalledWith({ id: "e2", updates: { additional_price: 30, max_quantity: 3, is_default: true } }));
	});

	it("removes an extra only after confirming", async () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: /^ကြက်ဥ/ }));
		fireEvent.click(screen.getByRole("button", { name: "Remove" }));
		expect(remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Confirm remove" }));
		await waitFor(() => expect(remove).toHaveBeenCalledWith("e1"));
	});
});
