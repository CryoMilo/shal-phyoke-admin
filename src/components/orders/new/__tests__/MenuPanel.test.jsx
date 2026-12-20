// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
vi.mock("../../../../queries/customers", () => ({ useCustomerSearch: () => ({ data: undefined }) }));
import MenuPanel from "../MenuPanel";
import useOrderStore from "../../../../stores/orderStore";

const menu = [
	{ id: "a", name_burmese: "ရှမ်းခေါက်ဆွဲ", name_english: "Shan noodles", price: 59, category: "Noodles", is_regular: true, is_active: true, tags: [] },
	{ id: "b", name_burmese: "အုန်းနို့ခေါက်ဆွဲ", name_english: "Coconut noodle", price: 69, category: "Noodles", is_regular: true, is_active: false, tags: [] },
	{ id: "p", name_burmese: "ဖက်တီး", name_english: "Phat Tee", price: 99, category: "Noodles", is_regular: true, is_active: true, tags: [], out_by: ["ကြက်ပေါင်"] },
];

const setup = (props = {}) => {
	const onItem = vi.fn();
	const onDrafts = vi.fn();
	render(<MenuPanel allMenuItems={menu} isAdmin={false} showDrafts onItem={onItem} onDrafts={onDrafts} {...props} />);
	return { onItem, onDrafts };
};

beforeEach(() =>
	useOrderStore.setState({ orderType: "dine_in", cart: [], drafts: [], isNightMode: false }),
);
afterEach(cleanup);

describe("MenuPanel", () => {
	it("no Dine in button: staff get Takeaway, admins also Delivery", () => {
		setup({ showType: true });
		expect(screen.queryByRole("button", { name: "Dine in" })).toBeNull();
		expect(screen.getByRole("button", { name: "Takeaway" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Delivery" })).toBeNull();
		cleanup();
		setup({ isAdmin: true, showType: true });
		expect(screen.getByRole("button", { name: "Delivery" })).toBeTruthy();
	});

	it("Takeaway toggles: on sets takeaway, tapping again goes back to dine in", () => {
		setup({ showType: true });
		const t = screen.getByRole("button", { name: "Takeaway" });
		fireEvent.click(t);
		expect(useOrderStore.getState().orderType).toBe("takeaway");
		expect(t.getAttribute("aria-pressed")).toBe("true");
		fireEvent.click(t);
		expect(useOrderStore.getState().orderType).toBe("dine_in");
	});

	it("without showType or showDrafts the top row is gone", () => {
		setup({ showType: false, showDrafts: false });
		expect(screen.queryByRole("button", { name: "Takeaway" })).toBeNull();
		expect(screen.queryByRole("button", { name: /Drafts/ })).toBeNull();
	});

	it("a card shows its price and how many are in the cart", () => {
		useOrderStore.setState({ cart: [{ cart_id: "1", menu_item_id: "a", quantity: 2, extras: [] }] });
		setup();
		const card = screen.getByRole("button", { name: /Shan noodles/ });
		expect(within(card).getByText("฿59")).toBeTruthy();
		expect(within(card).getByText("2")).toBeTruthy();
	});

	it("tapping a dish adds it, a sold-out dish does nothing", () => {
		const { onItem } = setup();
		fireEvent.click(screen.getByRole("button", { name: /Shan noodles/ }));
		expect(onItem).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
		fireEvent.click(screen.getByRole("button", { name: /Coconut noodle/ }));
		expect(onItem).toHaveBeenCalledTimes(1);
		expect(screen.getByText("Sold out")).toBeTruthy();
	});

	it("a dish held off by a shared item reads Out with its name and can't be added", () => {
		const { onItem } = setup();
		fireEvent.click(screen.getByRole("button", { name: /Phat Tee/ }));
		expect(onItem).not.toHaveBeenCalled();
		expect(screen.getByText("Out: ကြက်ပေါင်")).toBeTruthy();
	});

	it("Drafts shows the count; there is no Sync button", () => {
		useOrderStore.setState({ drafts: [{ id: "d1" }, { id: "d2" }] });
		const { onDrafts } = setup();
		fireEvent.click(screen.getByRole("button", { name: /Drafts/ }));
		expect(screen.getByRole("button", { name: /Drafts/ }).textContent).toMatch("2");
		expect(onDrafts).toHaveBeenCalled();
		expect(screen.queryByRole("button", { name: "Sync menu" })).toBeNull();
	});
});

describe("MenuPanel customer fields and search", () => {
	it("Takeaway asks for a name and Delivery for the address, right under the buttons", () => {
		setup({ isAdmin: true, showType: true });
		expect(screen.queryByLabelText("Customer name (optional)")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Takeaway" }));
		fireEvent.change(screen.getByLabelText("Customer name (optional)"), { target: { value: "Ko Aung" } });
		expect(useOrderStore.getState().customerInfo.name).toBe("Ko Aung");
		fireEvent.click(screen.getByRole("button", { name: "Delivery" }));
		expect(screen.getByLabelText("Name (required)")).toBeTruthy();
		expect(screen.queryByText("Deliver to")).toBeNull();
		// In a gray box, apart from the menu.
		expect(screen.getByTestId("customer-fields").className).toContain("bg-base-200");
	});

	it("the lens swaps the categories for a search bar; X goes back", () => {
		setup();
		fireEvent.click(screen.getByRole("button", { name: "Search the menu" }));
		expect(screen.queryByRole("button", { name: "Noodles" })).toBeNull();
		const box = screen.getByRole("searchbox", { name: "Search the menu" });
		expect(screen.queryByText("Shan noodles")).toBeNull(); // nothing until something is typed
		fireEvent.change(box, { target: { value: "shan" } });
		expect(screen.getByText("Shan noodles")).toBeTruthy();
		expect(screen.queryByText("Coconut noodle")).toBeNull();
		fireEvent.change(box, { target: { value: "zzz" } });
		expect(screen.getByText("No dishes match")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Stop searching" }));
		expect(screen.getByRole("button", { name: "Noodles" })).toBeTruthy();
	});
});

describe("MenuPanel combos", () => {
	it("a combo whose fixed dish is out reads sold out with the dish", () => {
		const soup = { id: "m", name_burmese: "Mohinga (small)", price: 50, category: "Noodles", is_regular: true, is_active: false, tags: [] };
		const set = {
			id: "c", name_burmese: "SET A", price: 99, category: "Noodles", is_regular: true, is_active: true, is_combo: true, tags: [],
			combo_steps: [{ id: "s1", label: "Soup", min_pick: 1, max_pick: 1, options: [{ menu_item_id: "m", extra_price: 0, quantity: 1 }] }],
		};
		render(<MenuPanel allMenuItems={[soup, set]} isAdmin={false} onItem={vi.fn()} onDrafts={vi.fn()} />);
		const card = screen.getByRole("button", { name: /SET A/ });
		expect(card.disabled).toBe(true);
		expect(card.textContent).toContain("Sold out · Mohinga (small) is out");
	});
});
