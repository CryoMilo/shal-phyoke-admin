// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { getLastUsername, rememberUsername, forgetUsername } from "../lastUsername";

afterEach(() => {
	vi.restoreAllMocks();
	localStorage.clear();
});

describe("lastUsername", () => {
	it("remembers and forgets", () => {
		expect(getLastUsername()).toBe("");
		rememberUsername("mya");
		expect(getLastUsername()).toBe("mya");
		forgetUsername();
		expect(getLastUsername()).toBe("");
	});

	it('reads "" and does not throw when storage throws', () => {
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
			throw new Error("blocked");
		});
		expect(getLastUsername()).toBe("");
		expect(() => rememberUsername("mya")).not.toThrow();
		expect(() => forgetUsername()).not.toThrow();
	});
});
