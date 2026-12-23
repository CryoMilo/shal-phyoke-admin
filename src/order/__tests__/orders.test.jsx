// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AgainSheet, Orders } from "../screens/Orders";

const t = (k, v = {}) => ({ order_again: "Order again", sold_out: "Sold out today", more_dishes: `+ ${v.n} more`, again_has: `Your cart has ${v.n} dishes`, again_replace: "Replace", again_add: "Add to it", cancel_order: "Cancel" })[k] ?? k;
const curry = { id: "curry", name_burmese: "Curry", price: 60, left: null, extras: [], steps: [] };
const line = (id, name = id) => ({ menu_item_id: id, quantity: 1, note: null, extras: [], choices: [], name });
const order = (id, lines) => ({ id, order_number: `ORD-${id}`, at: "2026-12-21T18:40", fulfilment: "pickup", total: 99, lines });

describe("My orders (2026-12-23)", () => {
	afterEach(cleanup);
	const props = { t, lang: "en", items: [curry], byId: { curry }, canOrder: true };
	it("shows three dishes, then how many more, and marks ones not available today", () => {
		render(<Orders {...props} history={[order("1", [line("curry"), line("gone", "Bean"), line("curry"), line("curry")])]} onAgain={() => {}} />);
		const card = screen.getByText("ORD-1").closest("section");
		expect(within(card).getByText("+ 1 more")).toBeTruthy();
		expect(within(card).getByText("Bean").closest("li").textContent).toContain("Sold out today");
		expect(within(card).getByText("21 Dec · 18:40")).toBeTruthy();
	});
	it("Order again hands the order over, and is off when closed or nothing can come back", () => {
		const onAgain = vi.fn();
		const o = order("1", [line("curry")]);
		render(<Orders {...props} history={[o, order("2", [line("gone")])]} onAgain={onAgain} />);
		const [first, second] = screen.getAllByRole("button", { name: "Order again" });
		fireEvent.click(first);
		expect(onAgain).toHaveBeenCalledWith(o);
		expect(second.disabled).toBe(true);
		cleanup();
		render(<Orders {...props} canOrder={false} history={[o]} onAgain={onAgain} />);
		expect(screen.getByRole("button", { name: "Order again" }).disabled).toBe(true);
	});
	it("asks Replace or Add to it when the cart has dishes", () => {
		const onReplace = vi.fn();
		const onAdd = vi.fn();
		render(<AgainSheet t={t} count={3} order={order("1", [])} onReplace={onReplace} onAdd={onAdd} onClose={() => {}} />);
		expect(screen.getByRole("dialog", { name: "Your cart has 3 dishes" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Replace" }));
		fireEvent.click(screen.getByRole("button", { name: "Add to it" }));
		expect(onReplace).toHaveBeenCalledOnce();
		expect(onAdd).toHaveBeenCalledOnce();
	});
});
