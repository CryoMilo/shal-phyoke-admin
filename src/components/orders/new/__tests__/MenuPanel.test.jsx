// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import MenuPanel from "../MenuPanel";
import useOrderStore from "../../../../stores/orderStore";

const menu = [
	{ id: "a", name_burmese: "ရှမ်းခေါက်ဆွဲ", name_english: "Shan noodles", price: 59, category: "Noodles", is_regular: true, is_active: true, tags: [] },
	{ id: "b", name_burmese: "အုန်းနို့ခေါက်ဆွဲ", name_english: "Coconut noodle", price: 69, category: "Noodles", is_regular: true, is_active: false, tags: [] },
];

const setup = (props = {}) => {
	const onItem = vi.fn();
	const onDrafts = vi.fn();
	const onSync = vi.fn();
	render(<MenuPanel allMenuItems={menu} isAdmin={false} onItem={onItem} onDrafts={onDrafts} onSync={onSync} {...props} />);
	return { onItem, onDrafts, onSync };
};

beforeEach(() =>
	useOrderStore.setState({ orderType: "dine_in", cart: [], drafts: [], isNightMode: false }),
);
afterEach(cleanup);

describe("MenuPanel", () => {
	it("staff get Dine in and Takeaway, admins also Delivery", () => {
		setup();
		expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Dine in", "Takeaway"]);
		cleanup();
		setup({ isAdmin: true });
		expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Dine in", "Takeaway", "Delivery"]);
	});

	it("choosing Takeaway sets the order type", () => {
		setup();
		fireEvent.click(screen.getByRole("radio", { name: "Takeaway" }));
		expect(useOrderStore.getState().orderType).toBe("takeaway");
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

	it("Drafts shows the count, Sync refreshes the menu", () => {
		useOrderStore.setState({ drafts: [{ id: "d1" }, { id: "d2" }] });
		const { onDrafts, onSync } = setup();
		fireEvent.click(screen.getByRole("button", { name: /Drafts/ }));
		expect(screen.getByRole("button", { name: /Drafts/ }).textContent).toMatch("2");
		expect(onDrafts).toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Sync menu" }));
		expect(onSync).toHaveBeenCalled();
	});
});
