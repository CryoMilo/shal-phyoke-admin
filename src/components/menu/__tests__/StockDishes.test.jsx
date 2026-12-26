// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import StockDishesCard from "../StockDishesCard";

const { toggle, update, setStock, navigate, state } = vi.hoisted(() => ({
	toggle: vi.fn(),
	update: vi.fn(() => Promise.resolve()),
	setStock: vi.fn(() => Promise.resolve()),
	navigate: vi.fn(),
	state: { items: [] },
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: state.items, shared: [{ id: "s1", name_burmese: "ကြက်ပေါင်", counted: true }, { id: "s2", name_burmese: "မုန့်ဖတ်", counted: false }] }),
	useToggleMenuActive: () => ({ mutate: toggle }),
	useUpdateMenuItem: () => ({ mutateAsync: update, isPending: false }),
	useSetDishStock: () => ({ mutateAsync: setStock, isPending: false }),
}));
const dish = (id, name_english, o) => ({ id, name_burmese: `မ-${id}`, name_english, price: 59, is_active: true, requires_stock_check: true, shared_ids: [], out_by: [], left: null, ...o });

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
beforeEach(() => {
	vi.clearAllMocks();
	state.items = [
		dish("a", "Mohinga", { left: 12, shared_ids: ["s2"] }),
		dish("b", "Egg"),
		dish("c", "Noodle", { is_active: false, left: 1 }),
		dish("d", "Drumstick", { shared_ids: ["s1", "s2"], left: 5 }),
		dish("e", "Shan", { requires_stock_check: false }),
		dish("f", "Salad", { left: 0 }),
	];
});
afterEach(cleanup);
const row = (name) => screen.getByRole("button", { name: new RegExp(name) });

describe("Stock-checked dishes", () => {
	it("lists dishes that count themselves, with what is left", () => {
		render(<StockDishesCard />);
		expect(row("Mohinga").textContent).toMatch("12 left");
		expect(row("Egg").textContent).toMatch("Not counted yet");
		expect(row("Noodle").textContent).toMatch(/Sold out$/);
		expect(row("Salad").textContent).toMatch("Sold out today");
		expect(screen.queryByText(/Drumstick|Shan/)).toBeNull();
	});
	it("no such dish: no empty list", () => {
		state.items = [dish("e", "Shan", { requires_stock_check: false })];
		expect(render(<StockDishesCard />).container.textContent).toBe("");
	});
	it("the row's switch is the dish's own Available", () => {
		render(<StockDishesCard />);
		fireEvent.click(screen.getByRole("switch", { name: "In stock: မ-a" }));
		expect(toggle).toHaveBeenCalledWith({ id: "a", isActive: false });
	});
	it("the pop-up saves a changed count, and only a changed one", async () => {
		render(<StockDishesCard />);
		fireEvent.click(row("Mohinga"));
		fireEvent.click(screen.getByRole("button", { name: "One less" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(setStock).toHaveBeenCalledWith({ id: "a", count: 11 }));
		expect(update).toHaveBeenCalledWith({ id: "a", data: { is_active: true, requires_stock_check: true } });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		setStock.mockClear();
		fireEvent.click(row("Mohinga"));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(setStock).not.toHaveBeenCalled();
	});
	it("switching Stock check off saves that and sends no count", async () => {
		render(<StockDishesCard />);
		fireEvent.click(row("Mohinga"));
		fireEvent.click(screen.getByRole("button", { name: "One less" }));
		fireEvent.click(screen.getByRole("switch", { name: "Stock check" }));
		expect(screen.queryByLabelText("Left today")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(update).toHaveBeenCalledWith({ id: "a", data: { is_active: true, requires_stock_check: false } }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(setStock).not.toHaveBeenCalled();
	});
	it("Edit dish opens its page", () => {
		render(<StockDishesCard />);
		fireEvent.click(row("Egg"));
		fireEvent.click(screen.getByRole("button", { name: "Edit dish" }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId", params: { itemId: "b" } });
	});
});
