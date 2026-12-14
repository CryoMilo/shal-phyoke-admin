// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMediaQuery, WIDE, DESKTOP } from "../useMediaQuery";

const original = window.matchMedia;
afterEach(() => (window.matchMedia = original));

describe("useMediaQuery", () => {
	it("follows the screen as it changes", () => {
		let listener;
		const mql = { matches: false, addEventListener: (_e, fn) => (listener = fn), removeEventListener: () => {} };
		window.matchMedia = () => mql;
		const { result } = renderHook(() => useMediaQuery(WIDE));
		expect(result.current).toBe(false);
		act(() => {
			mql.matches = true;
			listener();
		});
		expect(result.current).toBe(true);
	});

	it("is false where matchMedia doesn't exist", () => {
		window.matchMedia = undefined;
		const { result } = renderHook(() => useMediaQuery(WIDE));
		expect(result.current).toBe(false);
	});
});

describe("DESKTOP", () => {
	it("starts at 1024px", () => expect(DESKTOP).toBe("(min-width: 1024px)"));
});
