// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useLanguage } from "../../../i18n/language";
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
let attention = [];
vi.mock("../../../queries/employees", () => ({
	useAttention: () => ({ data: attention }),
	useMyEmployee: () => ({ data: { id: "e1", name: "Ma Hnin", photo_path: null } }),
	usePhotoUrls: () => ({}),
}));
let unpaidOverheads = 0;
let cashStep = { next: "done", closes: 2 };
vi.mock("../../../queries/cash", () => ({ useCashNextStep: () => ({ data: cashStep }) }));
vi.mock("../../../queries/overheads", () => ({ useUnpaidOverheads: () => ({ data: unpaidOverheads }) }));
vi.mock("../../../queries/requests", () => ({ useOrderRequests: () => ({ data: [] }) }));
let mine;
vi.mock("../../../queries/buying", () => ({ useMine: ({ enabled }) => ({ data: enabled ? mine : undefined }) }));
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

const ALL = ["/orders", "/dashboard", "/customers", "/regular-menu", "/quick-note-settings", "/daily-expenses", "/monthly-overheads", "/employees"];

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
	attention = [];
});
afterEach(cleanup);

describe("AppShell", () => {
	it("admin on desktop sees every page, Settings and Sign out, no Change PIN", () => {
		setWide(true);
		auth = authFor("admin");
		render(<AppShell />);
		expect(navLinks()).toHaveLength(8); // every page but Count cash, which is on the Cash page
		expect(screen.getByText("Settings")).toBeTruthy();
		expect(screen.queryByLabelText("needs attention")).toBeNull();
		expect(screen.getByText("Sign out")).toBeTruthy();
		expect(screen.queryByText("Change PIN")).toBeNull();
		expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
	});

	it("staff sees only the pages Staff Access allows", () => {
		setWide(true);
		auth = authFor("staff");
		permissions = { admin: ALL, staff: ["/orders", "/daily-expenses"] };
		render(<AppShell />);
		expect(navLinks()).toEqual(["Orders", "Count cash", "Daily expenses"]);
		expect(screen.queryByText("Money")).toBeNull();
		// Staff: one profile row to /me replaces Change PIN and Sign out.
		expect(screen.getByRole("link", { name: /Ma Hnin/ }).getAttribute("href")).toBe("/me");
		expect(screen.queryByText("Change PIN")).toBeNull();
		expect(screen.queryByText("Sign out")).toBeNull();
		expect(screen.queryByText("Settings")).toBeNull();
	});

	it("a stock task sits under the phone top bar for staff, not for admins", () => {
		mine = { emergency: { open: true, names: ["Oil"] }, rounds: [], arrivals: [], help: [] };
		setWide(false);
		auth = authFor("staff");
		render(<AppShell />);
		expect(within(screen.getByRole("banner")).getByRole("link", { name: /Oil ကုန်နေပြီ/ }).getAttribute("href")).toBe("/stock/emergency");
		cleanup();
		auth = authFor("admin");
		render(<AppShell />);
		expect(screen.queryByRole("link", { name: /Oil/ })).toBeNull();
		mine = undefined;
	});

	it("the language switch is in the phone top bar, and beside the logo on computers", () => {
		setWide(false);
		auth = authFor("staff");
		render(<AppShell />);
		fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "Switch to English" }));
		expect(JSON.parse(localStorage.getItem("language")).state.chosen).toBe("en");
		cleanup();
		setWide(true);
		render(<AppShell />);
		fireEvent.click(screen.getByRole("button", { name: "မြန်မာလို ပြောင်းမယ်" }));
		expect(screen.getByRole("button", { name: "Switch to English" })).toBeTruthy();
		act(() => useLanguage.setState({ chosen: null }));
	});

	it("admins see a red dot on Employees when a document is expired or due", () => {
		setWide(true);
		auth = authFor("admin");
		attention = [{ employee_id: "e1", expired: 0, expiring: 1, waiting: 0 }];
		render(<AppShell />);
		const employees = screen.getByRole("link", { name: /Employees/ });
		expect(within(employees).getByLabelText("needs attention")).toBeTruthy();
	});

	it("admins open Count cash from the Cash page, not the sidebar, and get no dot", () => {
		setWide(true);
		auth = authFor("admin");
		cashStep = { next: "opening", closes: 0 };
		render(<AppShell />);
		expect(navLinks()).not.toContain("Count cash");
		expect(screen.queryByLabelText("needs attention")).toBeNull();
		cashStep = { next: "done", closes: 2 };
	});

	it("shows a red dot on Count cash while the opening count is missing", () => {
		setWide(true);
		auth = authFor("staff");
		permissions = { admin: ALL, staff: ["/orders"] };
		cashStep = { next: "opening", closes: 0 };
		render(<AppShell />);
		expect(within(screen.getByRole("link", { name: /Count cash/ })).getByLabelText("needs attention")).toBeTruthy();
		cashStep = { next: "done", closes: 2 };
	});

	it("admins see a red dot on Monthly overheads while a record is unpaid", () => {
		setWide(true);
		auth = authFor("admin");
		unpaidOverheads = 1;
		render(<AppShell />);
		expect(within(screen.getByRole("link", { name: /Monthly overheads/ })).getByLabelText("needs attention")).toBeTruthy();
		unpaidOverheads = 0;
	});

	it("a device keeps Change PIN and Sign out", () => {
		setWide(true);
		auth = authFor("device", { modules: ["pos"] });
		render(<AppShell />);
		expect(screen.getByText("Change PIN")).toBeTruthy();
		expect(screen.getByText("Sign out")).toBeTruthy();
	});

	it("a menu device sees Menu", () => {
		setWide(true);
		auth = authFor("device", { modules: ["menu"] });
		render(<AppShell />);
		expect(navLinks()).toEqual(["Menu"]);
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
