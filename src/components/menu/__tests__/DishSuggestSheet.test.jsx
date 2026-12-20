// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import DishSuggestSheet from "../DishSuggestSheet";

vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({
		items: [
			{ id: "m1", name_burmese: "ဖက်တီး (ကြက်)", name_english: "Phat Tee chicken" },
			{ id: "m2", name_burmese: "ဖက်တီး (ကြက်ပေါင် 2တုံး)", name_english: "Phat Tee drumsticks" },
			{ id: "c1", name_burmese: "ဆက်", name_english: "Set", is_combo: true },
		],
	}),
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

describe("If out, suggest sheet", () => {
	it("searches the other dishes and picks one, or None", () => {
		const onPick = vi.fn();
		render(<DishSuggestSheet open onOpenChange={() => {}} dishId="m1" onPick={onPick} />);
		expect(screen.queryByRole("button", { name: /Phat Tee chicken/ })).toBeNull();
		fireEvent.change(screen.getByPlaceholderText("Search dishes"), { target: { value: "drum" } });
		fireEvent.click(screen.getByRole("button", { name: /Phat Tee drumsticks/ }));
		expect(onPick).toHaveBeenCalledWith("m2");
		fireEvent.click(screen.getByRole("button", { name: "None" }));
		expect(onPick).toHaveBeenLastCalledWith(null);
	});
});
