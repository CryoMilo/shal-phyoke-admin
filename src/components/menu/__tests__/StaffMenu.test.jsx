// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import StaffMenu from "../StaffMenu";

const { toggleDish, toggleShared, setLeft, night, state } = vi.hoisted(() => ({
	toggleDish: vi.fn(),
	toggleShared: vi.fn(),
	setLeft: vi.fn(() => Promise.resolve()),
	night: vi.fn(),
	state: { items: [], shared: [], asks: [], more: {} },
}));
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: state.items, shared: state.shared, ...state.more }),
	useToggleMenuActive: () => ({ mutate: toggleDish }),
	useToggleShared: () => ({ mutate: toggleShared }),
	useSetLeft: () => ({ mutateAsync: setLeft, isPending: false }),
}));
vi.mock("../../../queries/stock", () => ({ useStockBoard: () => ({ data: { asks: state.asks } }) }));
vi.mock("../../../stores/orderStore", () => ({ default: (pick) => pick({ isNightMode: false, toggleNightMode: night }) }));

const dish = (id, o) => ({ id, name_burmese: `မ-${id}`, name_english: id, price: 59, category: "Noodles", is_regular: true, is_active: true, shared_ids: [], out_by: [], left: null, ...o });

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
beforeEach(() => {
	vi.clearAllMocks();
	state.more = {};
	state.asks = [];
	state.items = [
		dish("coconut", { requires_stock_check: true, left: 5 }),
		dish("rakhine", { requires_stock_check: true }),
		dish("egg", { requires_stock_check: true, left: 0 }),
		dish("shan"),
		dish("tea", { is_active: false }),
		dish("porkrice", { category: "Rice", shared_ids: ["pork"], out_by: ["ဝက်ကြော်"] }),
	];
	state.shared = [
		{ id: "pork", name_burmese: "ဝက်ကြော်", in_stock: false, counted: false, left: null },
		{ id: "drum", name_burmese: "ကြက်ပေါင်", in_stock: true, counted: true, left: 6, state: "ok" },
	];
});
afterEach(cleanup);
const sw = (name) => screen.getByRole("switch", { name: `In stock: ${name}` });

describe("the Menu page for staff", () => {
	it("shows no prices and nothing to edit; categories start folded", () => {
		const { container } = render(<StaffMenu />);
		expect(container.textContent).not.toMatch(/฿|59|Add|Edit/);
		expect(screen.queryByText("မ-shan")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Noodles/ }));
		fireEvent.click(sw("မ-shan"));
		expect(toggleDish).toHaveBeenCalledWith({ id: "shan", isActive: false });
	});

	it("shared items have a section of their own, after the counted dishes", () => {
		render(<StaffMenu />);
		expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Sold out now", "How many left", "Shared items", "Everything else"]);
		expect(within(screen.getByRole("heading", { name: "Shared items" }).nextSibling).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["ကြက်ပေါင်: 6 left"]);
	});

	it("puts a dish and a shared item back on sale from Sold out now", () => {
		render(<StaffMenu />);
		fireEvent.click(sw("မ-tea"));
		expect(toggleDish).toHaveBeenCalledWith({ id: "tea", isActive: true });
		fireEvent.click(sw("ဝက်ကြော်"));
		expect(toggleShared).toHaveBeenCalledWith({ id: "pork", inStock: true });
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("a dish off with a shared item says so, and its switch can't be used", () => {
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: /Rice/ }));
		expect(screen.getByText("Off with ဝက်ကြော်")).toBeTruthy();
		expect(sw("မ-porkrice").disabled).toBe(true);
		expect(sw("မ-porkrice").getAttribute("aria-checked")).toBe("false");
	});

	it("saves a new count, and closes without saving an unchanged one", async () => {
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: "မ-coconut: 5 left" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(setLeft).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "မ-coconut: 5 left" }));
		fireEvent.click(screen.getByRole("button", { name: "One less" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setLeft).toHaveBeenCalledWith({ kind: "dish", id: "coconut", n: 4, ask: undefined }));
	});

	it("nothing counted yet: starts blank and can't be saved until there is a number", async () => {
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: "မ-rakhine: Count" }));
		expect(screen.getByLabelText("How many are left").value).toBe("");
		expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "10" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setLeft).toHaveBeenCalledWith({ kind: "dish", id: "rakhine", n: 10, ask: undefined }));
	});

	it("Sold out in the pop-up is a count of 0", async () => {
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: "ကြက်ပေါင်: 6 left" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sold out" }));
		await waitFor(() => expect(setLeft).toHaveBeenCalledWith({ kind: "shared", id: "drum", n: 0, ask: undefined }));
	});

	it("a dish at 0 asks for a number to come back", () => {
		render(<StaffMenu />);
		fireEvent.click(sw("မ-egg"));
		expect(toggleDish).not.toHaveBeenCalled();
		expect(screen.getByRole("dialog")).toBeTruthy();
		expect(screen.getByLabelText("How many are left").value).toBe("");
	});

	it("the count also answers an app order waiting for that dish", async () => {
		state.asks = [{ id: "draft1", asks: [{ index: 0, kind: "dish", source_id: "x" }, { index: 1, kind: "dish", source_id: "rakhine" }] }];
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: "မ-rakhine: Count" }));
		fireEvent.click(screen.getByRole("button", { name: "3" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setLeft).toHaveBeenCalledWith({ kind: "dish", id: "rakhine", n: 3, ask: { draft: "draft1", index: 1 } }));
	});

	it("stays open when the count couldn't be saved", async () => {
		setLeft.mockRejectedValueOnce(new Error("no network"));
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("button", { name: "မ-rakhine: Count" }));
		fireEvent.click(screen.getByRole("button", { name: "5" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setLeft).toHaveBeenCalled());
		expect(screen.getByRole("dialog")).toBeTruthy();
	});

	it("search finds a folded dish by its English name; nothing found says so", () => {
		render(<StaffMenu />);
		fireEvent.change(screen.getByPlaceholderText("Search"), { target: { value: "shan" } });
		expect(screen.getByText("မ-shan")).toBeTruthy();
		expect(screen.queryByText("မ-coconut")).toBeNull();
		fireEvent.change(screen.getByPlaceholderText("Search"), { target: { value: "zzz" } });
		expect(screen.getByText("No dishes match")).toBeTruthy();
	});

	it("the Night menu switch is still there", () => {
		render(<StaffMenu />);
		fireEvent.click(screen.getByRole("switch", { name: "Night menu" }));
		expect(night).toHaveBeenCalled();
	});
});
