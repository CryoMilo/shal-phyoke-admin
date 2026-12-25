// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const q = vi.hoisted(() => ({ list: vi.fn(), pairs: vi.fn(), notSame: vi.fn(), sheet: vi.fn(), auth: { isAdmin: true } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => q.auth }));
vi.mock("../../queries/customers", () => ({
	useCustomers: q.list,
	useCustomerOverview: () => ({ data: { total_customers: 2, repeat_customers: 1 } }),
	useActiveCustomerCount: () => ({ data: 1 }),
	useLookAlikes: (on) => ({ data: on ? q.pairs() : undefined }),
	useNotSame: () => ({ mutate: q.notSame, isPending: false }),
}));
vi.mock("../../components/customers/CustomerSheet", () => ({
	default: (p) => (q.sheet(p), p.customer ? <p>open {p.customer.name}</p> : null),
	SidePanel: ({ children }) => <section>{children}</section>,
}));
import Customers from "../Customers";

const app = { id: "a", name: "Aye Aye", messenger_psid: "p", delivery_address: "Rich Park, 7C", total_orders: 2 };
const old = { id: "b", name: "Aye aye", delivery_address: "Lumpini", total_orders: 18, last_order_at: "2026-12-19T05:00:00Z" };
const wide = (on) => (window.matchMedia = (media) => ({ matches: on, media, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
	wide(false);
	q.auth.isAdmin = true;
	q.pairs.mockReturnValue([{ a: app, b: old }]);
	q.list.mockReturnValue({ data: { pages: [[app, old]] }, isPending: false, isError: false, hasNextPage: false });
});
afterEach(cleanup);

describe("Customers", () => {
	it("Order App and Repeat are one tap on the page", () => {
		render(<Customers />);
		expect(screen.getByText("18 orders")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Order App" }));
		expect(q.list).toHaveBeenLastCalledWith(expect.objectContaining({ onlyApp: true, onlyRepeat: false }));
		fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
		expect(q.list).toHaveBeenLastCalledWith(expect.objectContaining({ onlyApp: false, onlyRepeat: true }));
		fireEvent.change(screen.getByLabelText("Sort"), { target: { value: "name" } });
		expect(q.list).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: "name" }));
	});
	it("look-alikes: check a pair, mark it as two people or merge it", () => {
		render(<Customers />);
		fireEvent.click(screen.getByRole("button", { name: /1 may be the same person/ }));
		expect(screen.getByText("Same name only, so check first")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Not the same" }));
		expect(q.notSame).toHaveBeenCalledWith({ a: "a", b: "b" });
		fireEvent.click(screen.getByRole("button", { name: "Merge" }));
		expect(q.sheet).toHaveBeenLastCalledWith(expect.objectContaining({ customer: app, mergeWith: old }));
	});
	it("staff see no look-alikes", () => {
		q.auth.isAdmin = false;
		render(<Customers />);
		expect(screen.queryByText(/may be the same person/)).toBeNull();
	});
	it("a computer keeps the list open beside the customer", () => {
		wide(true);
		render(<Customers />);
		fireEvent.click(screen.getByRole("button", { name: /Lumpini/ }));
		expect(screen.getByText("open Aye aye")).toBeTruthy();
		expect(screen.getByRole("button", { name: /Lumpini/ }).getAttribute("aria-pressed")).toBe("true");
		expect(q.sheet).toHaveBeenLastCalledWith(expect.objectContaining({ side: true }));
	});
});
