// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import DishUsesSheet from "../DishUsesSheet";

const { setShared } = vi.hoisted(() => ({ setShared: vi.fn(() => Promise.resolve()) }));

vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({
		shared: [
			{ id: "s1", name_burmese: "ကြက်ပေါင်", name_english: "Drumsticks", in_stock: false, dish_ids: ["m1"] },
			{ id: "s2", name_burmese: "အီကြာကွေး", name_english: "Dough stick", in_stock: true, dish_ids: [] },
		],
	}),
	useSetDishShared: () => ({ mutateAsync: setShared, isPending: false }),
}));

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
afterEach(cleanup);

describe("Dish uses sheet", () => {
	it("picks the dish's shared items and saves them", async () => {
		const onOpenChange = vi.fn();
		render(<DishUsesSheet open onOpenChange={onOpenChange} menuItemId="m1" sharedIds={["s1"]} />);
		expect(screen.getByRole("checkbox", { name: /ကြက်ပေါင်/ }).checked).toBe(true);
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ပေါင်/ }));
		fireEvent.click(screen.getByRole("checkbox", { name: /အီကြာကွေး/ }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setShared).toHaveBeenCalledWith({ menuItemId: "m1", sharedIds: ["s2"] }));
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});
});
