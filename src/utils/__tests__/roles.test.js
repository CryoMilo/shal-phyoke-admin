import { describe, it, expect } from "vitest";
import { roleOf, allowedPathsFor, homePathFor, canOpenPath } from "../roles";

describe("roleOf", () => {
	it("ignores a role in user_metadata (user-editable)", () => {
		expect(roleOf({ user_metadata: { role: "admin" }, app_metadata: {} }).role).toBeNull();
	});
	it("reads the role from app_metadata", () => {
		expect(roleOf({ app_metadata: { role: "staff" } })).toEqual({ role: "staff", modules: [] });
	});
	it("rejects unknown roles", () => {
		expect(roleOf({ app_metadata: { role: "owner" } }).role).toBeNull();
	});
	it("gives devices their modules", () => {
		expect(roleOf({ app_metadata: { role: "device", allowed_modules: ["pos"] } }).modules).toEqual(["pos"]);
	});
});

describe("allowedPathsFor", () => {
	const permissions = { admin: ["/dashboard"], staff: ["/orders", "/daily-expenses"] };
	it("limits a menu device to menu pages", () => {
		expect(allowedPathsFor("device", ["menu"], permissions)).toEqual(["/regular-menu"]);
	});
	it("uses the staff access settings for staff", () => {
		expect(allowedPathsFor("staff", [], permissions)).toEqual(["/orders", "/daily-expenses", "/count-cash"]);
	});
	it("gives no pages to a user without a role", () => {
		expect(allowedPathsFor(null, [], permissions)).toEqual([]);
	});
});

describe("homePathFor", () => {
	it("sends a menu-only device to the menu", () => {
		expect(homePathFor("device", ["menu"])).toBe("/regular-menu");
	});
});

describe("canOpenPath", () => {
	it("allows an exact path and the pages nested under it", () => {
		expect(canOpenPath(["/regular-menu"], "/regular-menu")).toBe(true);
		expect(canOpenPath(["/regular-menu"], "/regular-menu/abc/extras")).toBe(true);
	});
	it("does not allow a path that only starts with the same letters", () => {
		expect(canOpenPath(["/regular-menu"], "/regular-menu-x")).toBe(false);
		expect(canOpenPath(["/orders"], "/regular-menu")).toBe(false);
	});
});
