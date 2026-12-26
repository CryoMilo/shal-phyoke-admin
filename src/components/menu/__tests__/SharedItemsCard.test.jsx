// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import SharedItemsCard from "../SharedItemsCard";

const { toggle, save, remove } = vi.hoisted(() => ({
	toggle: vi.fn(),
	save: vi.fn(() => Promise.resolve()),
	remove: vi.fn(() => Promise.resolve()),
}));

const dish = (id, name_burmese, name_english, category = "Rice") => ({ id, name_burmese, name_english, category });
const ITEMS = [
	dish("d1", "ကြက်ပေါင်ကြော်", "Fried drumsticks", "Extra"),
	dish("d2", "ဆီစမ်း ကြက်ပေါင်", "Peanut Oil Rice + fried drumstick"),
	dish("d3", "ဖက်တီး (ကြက်ပေါင် 2တုံး)", "Phat Tee"),
	dish("k1", "အီကြာကွေး", "Burmese fried dough", "Snack"),
];
const SHARED = [
	{ id: "s1", name_burmese: "အီကြာကွေး", name_english: "Dough stick", in_stock: true, dish_ids: ["k1"] },
	{ id: "s3", name_burmese: "ဝက်ကြော်", name_english: "Fried pork", in_stock: true, dish_ids: ["d1", "d2", "d3"], counted: true, refill: true, left: 12, state: "ok" },
	{ id: "s2", name_burmese: "ကြက်ပေါင်", name_english: "Drumsticks", in_stock: false, dish_ids: ["d1", "d2", "d3"], uses: { d3: 2 }, left: null },
];

vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: ITEMS, shared: SHARED }),
	useToggleShared: () => ({ mutate: toggle }),
	useSaveShared: () => ({ mutateAsync: save, isPending: false }),
	useDeleteShared: () => ({ mutateAsync: remove, isPending: false }),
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

const line = (name) => screen.getByRole("button", { name: new RegExp(name) }).textContent;
const row = (over) => {
	SHARED.push({ id: "x", name_burmese: "X", name_english: "Extra one", in_stock: true, dish_ids: ["d1", "d2"], counted: true, refill: true, left: 0, state: "ok", ...over });
	render(<SharedItemsCard />);
	SHARED.pop();
	return line("Extra one");
};

// What is left, without opening each one (approved mockup, 2026-12-25).
describe("Shared items: what is left", () => {
	it("says how many are left", () => {
		render(<SharedItemsCard />);
		expect(line("Fried pork")).toContain("12 left · 3 dishes");
	});
	it("sold out for the day, ran out, cooking, or not counted yet", () => {
		const states = [
			[{ state: "done", refill: false }, "Sold out today · 2 dishes"],
			[{ state: "out" }, "Ran out · 2 dishes"],
			[{ state: "cooking", cook_until: new Date(Date.now() + 11.5 * 60_000).toISOString() }, "Cooking · 12 min · 2 dishes"],
			[{ left: null, state: null }, "Not counted yet · 2 dishes"],
		];
		for (const [over, text] of states) {
			expect(row(over)).toContain(text);
			cleanup();
		}
	});
});

describe("Shared item: the two switches", () => {
	const sw = (name) => screen.queryByRole("switch", { name });
	it("Count this item off hides the other two rows", () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Fried pork/ }));
		expect(sw("Cooked again when it runs out").getAttribute("aria-checked")).toBe("true");
		expect(screen.getByLabelText("Left today").value).toBe("12");
		fireEvent.click(sw("Count this item"));
		expect(sw("Cooked again when it runs out")).toBeNull();
		expect(screen.queryByLabelText("Left today")).toBeNull();
	});
	it("Save sends both switches, and Left today only when it was changed", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Fried pork/ }));
		fireEvent.click(sw("Cooked again when it runs out"));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(save).toHaveBeenCalled());
		expect(save.mock.calls[0][0]).toMatchObject({ id: "s3", counted: true, refill: false });
		expect(save.mock.calls[0][0]).not.toHaveProperty("stock_count");
	});
	it("One less and One more step Left today; blank is not counted", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Fried pork/ }));
		fireEvent.click(screen.getByRole("button", { name: "One less" }));
		expect(screen.getByLabelText("Left today").value).toBe("11");
		fireEvent.change(screen.getByLabelText("Left today"), { target: { value: "" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ stock_count: null })));
	});
});

describe("Shared items card", () => {
	it("lists each shared item with how many dishes use it, or how many it takes off", () => {
		render(<SharedItemsCard />);
		expect(line("Dough stick")).toContain("Not counted · 1 dish");
		expect(line("Drumsticks")).toContain("3 dishes off");
		expect(screen.getByText("Out")).toBeTruthy();
		expect(screen.getByRole("switch", { name: "In stock: ကြက်ပေါင်" }).getAttribute("aria-checked")).toBe("false");
	});

	it("the switch puts a shared item back in stock without opening it", () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("switch", { name: "In stock: ကြက်ပေါင်" }));
		expect(toggle).toHaveBeenCalledWith({ id: "s2", inStock: true });
		expect(screen.queryByLabelText("Burmese name")).toBeNull();
	});

	it("a shared item opens with its names and dishes; removing a dish and saving keeps the rest", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Drumsticks/ }));
		expect(screen.getByLabelText("Burmese name").value).toBe("ကြက်ပေါင်");
		expect(screen.getByLabelText("English name").value).toBe("Drumsticks");
		fireEvent.click(screen.getByRole("button", { name: "Remove ဖက်တီး (ကြက်ပေါင် 2တုံး)" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(save).toHaveBeenCalledWith({ id: "s2", name_burmese: "ကြက်ပေါင်", name_english: "Drumsticks", in_stock: false, counted: false, refill: false, safe_count: null, dish_ids: ["d1", "d2"], uses: { d1: 1, d2: 1 } })
		);
	});

	it("Add shared item: needs a Burmese name, and adds dishes from a search", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: "Add shared item" }));
		const saveButton = screen.getByRole("button", { name: "Save" });
		expect(saveButton.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Burmese name"), { target: { value: "ကြက်ကြော်ကြီး" } });
		fireEvent.click(screen.getByRole("button", { name: "Add a dish" }));
		fireEvent.change(screen.getByPlaceholderText("Search dishes"), { target: { value: "phat" } });
		fireEvent.click(screen.getByRole("button", { name: /Phat Tee/ }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(save).toHaveBeenCalledWith({ id: undefined, name_burmese: "ကြက်ကြော်ကြီး", name_english: "", in_stock: true, counted: false, refill: false, safe_count: null, dish_ids: ["d3"], uses: { d3: 1 } })
		);
	});

	it("Delete asks first, then deletes", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Dough stick/ }));
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
		await waitFor(() => expect(remove).toHaveBeenCalledWith("s1"));
	});
	it("each dish says how many it uses, and Left today saves a count (blank = not counted)", async () => {
		render(<SharedItemsCard />);
		fireEvent.click(screen.getByRole("button", { name: /Drumsticks/ }));
		expect(screen.getByLabelText("Uses: ဖက်တီး (ကြက်ပေါင် 2တုံး)").value).toBe("2");
		fireEvent.change(screen.getByLabelText("Uses: ကြက်ပေါင်ကြော်"), { target: { value: "3" } });
		fireEvent.click(screen.getByRole("switch", { name: "Count this item" }));
		fireEvent.change(screen.getByLabelText("Left today"), { target: { value: "12" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: "s2", uses: { d1: 3, d2: 1, d3: 2 }, stock_count: 12 }))
		);
	});
});
