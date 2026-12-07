// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import AppShell from "../AppShell";

let pathname = "/orders";
let auth;
let permissions;

vi.mock("@tanstack/react-router", () => ({
	Link: ({ to, children, onClick, ...rest }) => (
		<a href={to} onClick={(e) => (e.preventDefault(), onClick?.(e))} {...rest}>
			{children}
		</a>
	),
	useLocation: () => ({ pathname }),
	Outlet: () => <div>page</div>,
}));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../../queries/settings", () => ({
	useStaffAccess: () => ({ data: { permissions } }),
	DEFAULT_PERMISSIONS: { admin: [], staff: [] },
}));
vi.mock("../../accounts/ChangePinModal", () => ({
	default: ({ forced }) => <div>change pin forced={String(forced)}</div>,
}));

const setWide = (wide) => {
	window.matchMedia = (q) => ({
		matches: q.includes("1024") ? wide : false,
		media: q,
		addEventListener() {},
		removeEventListener() {},
		addListener() {},
		removeListener() {},
	});
};

const ALL = [
	"/orders", "/dashboard", "/customers", "/delivery-trips", "/regular-menu", "/combo-manager",
	"/quick-note-settings", "/daily-expenses", "/monthly-overheads", "/employee-management", "/trip-summary",
];

const authFor = (role, extra = {}) => ({
	profile: { full_name: "Mya", email: "mya@x", role },
	signOut: vi.fn(),
	isAdmin: role === "admin",
	role,
	modules: [],
	mustChangePin: false,
	adoptSession: vi.fn(),
	...extra,
});

const navLinks = () => within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link").map((a) => a.textContent.trim());

beforeAll(() => {
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
beforeEach(() => {
	pathname = "/orders";
	permissions = { admin: ALL, staff: [] };
});
afterEach(cleanup);

describe("AppShell", () => {
	it("admin on desktop sees every page, Staff access and Sign out, no Change PIN", () => {
		setWide(true);
		auth = authFor("admin");
		render(<AppShell />);
		expect(navLinks()).toHaveLength(11);
		expect(screen.getByText("Staff access")).toBeTruthy();
		expect(screen.getByText("Sign out")).toBeTruthy();
		expect(screen.queryByText("Change PIN")).toBeNull();
		expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
	});

	it("staff sees only the pages Staff Access allows", () => {
		setWide(true);
		auth = authFor("staff");
		permissions = { admin: ALL, staff: ["/orders", "/daily-expenses"] };
		render(<AppShell />);
		expect(navLinks()).toEqual(["Orders", "Daily expenses"]);
		expect(screen.queryByText("Money")).toBeNull();
		expect(screen.getByText("Change PIN")).toBeTruthy();
		expect(screen.queryByText("Staff access")).toBeNull();
	});

	it("a menu device sees Menu items and Combos", () => {
		setWide(true);
		auth = authFor("device", { modules: ["menu"] });
		render(<AppShell />);
		expect(navLinks()).toEqual(["Menu items", "Combos"]);
	});

	it("marks the current page", () => {
		setWide(true);
		auth = authFor("admin");
		render(<AppShell />);
		expect(screen.getByRole("link", { name: "Orders" }).getAttribute("aria-current")).toBe("page");
		expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBeNull();
	});

	it("on a phone the menu opens from the right and closes on a tap", async () => {
		setWide(false);
		auth = authFor("admin");
		render(<AppShell />);
		expect(screen.getByText("Orders", { selector: "header p" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
		expect(document.querySelector('[data-vaul-drawer-direction="right"]')).not.toBeNull();
		fireEvent.click(screen.getByRole("link", { name: "Orders" }));
		await waitFor(() => expect(document.querySelector("[data-vaul-drawer]").getAttribute("data-state")).toBe("closed"));
	});

	it("keeps the menu button and drawer clear of a sideways notch", () => {
		setWide(false);
		auth = authFor("admin");
		render(<AppShell />);
		expect(screen.getByRole("button", { name: "Open menu" }).parentElement.className).toMatch(/safe-area-inset-right/);
		fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
		expect(document.querySelector("[data-vaul-drawer]").className).toMatch(/safe-area-inset-right/);
	});

	it("the forced PIN change opens without a tap", () => {
		setWide(true);
		auth = authFor("staff", { mustChangePin: true });
		render(<AppShell />);
		expect(screen.getByText("change pin forced=true")).toBeTruthy();
	});
});
