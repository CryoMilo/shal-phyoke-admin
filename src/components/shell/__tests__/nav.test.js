import { describe, it, expect } from "vitest";
import { NAV_GROUPS, visibleNav, pageTitle } from "../nav";

const names = (r) => r.groups.flatMap((g) => g.items.map((i) => i.name));

describe("visibleNav", () => {
	it("keeps the approved order for an admin who sees everything", () => {
		const all = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.path));
		const r = visibleNav(all);
		expect(names(r)).toEqual(["Orders", "Order requests", "Dashboard", "Customers", "Menu", "Quick notes", "Closing stock", "My items", "Procurement", "Count cash", "Cash", "Daily expenses", "Monthly overheads", "Employees"]);
		expect(r.groups.map((g) => g.title)).toEqual([null, "Service", "Menu", "Money", "Team"]);
		expect(r.showTitles).toBe(true);
	});
	it("hides group titles at 5 pages or fewer", () => {
		const r = visibleNav(["/orders", "/customers", "/regular-menu", "/daily-expenses"]);
		expect(r.showTitles).toBe(false);
	});
	it("shows group titles at 6 pages", () => {
		expect(visibleNav(["/orders", "/customers", "/regular-menu", "/quick-note-settings", "/daily-expenses", "/monthly-overheads"]).showTitles).toBe(true);
	});
	it("drops groups with nothing allowed", () => {
		expect(visibleNav(["/regular-menu", "/quick-note-settings"]).groups.map((g) => g.title)).toEqual(["Menu"]);
	});
	it("gives an empty list when nothing is allowed", () => {
		expect(visibleNav([])).toEqual({ groups: [], showTitles: false });
	});
	it("ignores allowed paths that are not in the nav", () => {
		expect(names(visibleNav(["/staff-access-settings", "/orders"]))).toEqual(["Orders"]);
	});
});

describe("pageTitle", () => {
	it("names nav pages", () => expect(pageTitle("/quick-note-settings")).toBe("Quick notes"));
	it("names Settings and My profile", () => (expect(pageTitle("/settings")).toBe("Settings"), expect(pageTitle("/me")).toBe("My profile")));
	it("titles an employee profile Employees", () => expect(pageTitle("/employees/abc")).toBe("Employees"));
	it("falls back to the shop name", () => expect(pageTitle("/ui-preview")).toBe("Shal Phyoke"));
});

describe("Menu pages", () => {
	it("titles the nested Menu pages Menu and has no Combos page", () => {
		expect(pageTitle("/regular-menu/abc/quick-notes")).toBe("Menu");
		expect(NAV_GROUPS.flatMap((g) => g.items).some((i) => i.path === "/combo-manager")).toBe(false);
	});
});
