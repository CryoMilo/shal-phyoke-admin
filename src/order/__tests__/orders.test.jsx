// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const api = vi.hoisted(() => ({ fetchStatus: vi.fn() }));
vi.mock("../../api/track", () => ({ fetchStatus: api.fetchStatus, proofUrl: (p) => p }));
import { Nav } from "../components/Nav";
import { Live } from "../screens/Live";
import { AgainSheet, Orders } from "../screens/Orders";

const t = (k, v = {}) => ({ order_again: "Order again", sold_out: "Sold out today", more_dishes: `+ ${v.n} more`, again_has: `Your cart has ${v.n} dishes`, again_replace: "Replace", again_add: "Add to it", cancel_order: "Cancel", track: "Track your order", ongoing: "Ongoing", past_orders: "Past orders", my_orders: "My orders", my_orders_n: `My orders, ${v.n} ongoing`, deliver: "Deliver" })[k] ?? k;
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

// Damian, 2026-12-24: the status link's page inside the app, and ongoing orders on top of My orders.
describe("Ongoing orders", () => {
	afterEach(cleanup);
	const status = (over) => ({ data: { state: "open", order_number: "ORD-1", order_type: "delivery", status: "pending", provider: "in_house", payment_status: "paid", payment_method: "promptpay", subtotal: 99, total_amount: 99, created_at: new Date().toISOString(), lines: [], kitchen: [], ...over }, error: null });
	const props = { t, lang: "en", items: [curry], byId: { curry }, canOrder: true, onAgain: () => {}, onOpen: () => {}, onEnded: () => {} };
	const live = (id) => ({ ...order(id, [line("curry")]), track_token: `tok-${id}` });
	const show = async (ui) => {
		render(ui);
		await act(async () => {});
	};

	it("sit on top with where each one is and Track, past ones below with Order again", async () => {
		api.fetchStatus.mockImplementation(async (tok) => (tok === "tok-1" ? status() : status({ status: "out_for_delivery", out_for_delivery_at: "2026-12-24T05:02:00Z" })));
		const onOpen = vi.fn();
		const [one, two] = [live("1"), live("2")];
		await show(<Orders {...props} history={[one, two, order("3", [line("curry")])]} onOpen={onOpen} />);
		const text = document.body.textContent;
		expect(text.indexOf("Ongoing")).toBeLessThan(text.indexOf("ORD-1"));
		expect(text.indexOf("ORD-2")).toBeLessThan(text.indexOf("Past orders"));
		expect(text.indexOf("Past orders")).toBeLessThan(text.indexOf("ORD-3"));
		const card = (n) => screen.getByText(n).closest("section");
		expect(card("ORD-1").textContent).toMatch(/Your food is cooking.*About \d+–\d+ min/);
		expect(card("ORD-2").textContent).toMatch(/On the way to you.*12:02/);
		expect(screen.getAllByRole("button", { name: "Order again" })).toHaveLength(1);
		fireEvent.click(within(card("ORD-2")).getByRole("button", { name: "Track your order" }));
		expect(onOpen).toHaveBeenCalledWith(two);
	});
	it("no headings when nothing is ongoing", async () => {
		await show(<Orders {...props} history={[order("3", [line("curry")])]} />);
		expect(screen.queryByText("Ongoing")).toBeNull();
		expect(screen.queryByText("Past orders")).toBeNull();
	});
	it("a status that can't load keeps the card and its button", async () => {
		api.fetchStatus.mockResolvedValue({ data: null, error: { message: "offline" } });
		await show(<Orders {...props} history={[live("1")]} />);
		expect(screen.getByText("ORD-1")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Track your order" })).toBeTruthy();
	});
	it("asks for the history again once an order turns out finished", async () => {
		for (const done of [status({ status: "completed", closed_at: new Date().toISOString() }), { data: { state: "expired" }, error: null }]) {
			const onEnded = vi.fn();
			api.fetchStatus.mockResolvedValue(done);
			await show(<Orders {...props} history={[live("1")]} onEnded={onEnded} />);
			expect(onEnded).toHaveBeenCalledOnce();
			cleanup();
		}
	});
	it("the clock counts them", () => {
		const nav = (n) => <Nav t={t} lang="en" setLang={() => {}} onCoupons={() => {}} onHistory={() => {}} ongoing={n} />;
		render(nav(2));
		expect(screen.getByRole("button", { name: "My orders, 2 ongoing" }).textContent).toBe("2");
		cleanup();
		render(nav(0));
		expect(screen.getByRole("button", { name: "My orders" }).textContent).toBe("");
	});
	it("the ongoing order shows its number and status, or a retry", async () => {
		api.fetchStatus.mockResolvedValue(status());
		const o = { token: "tok-1", order_number: "ORD-1", fulfilment: "delivery" };
		await show(<Live t={t} lang="en" order={o} />);
		expect(screen.getByText("ORD-1")).toBeTruthy();
		expect(screen.getByText("Deliver")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Your food is cooking" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
		cleanup();
		api.fetchStatus.mockResolvedValue({ data: null, error: { message: "offline" } });
		await show(<Live t={t} lang="en" order={o} />);
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
	});
});
