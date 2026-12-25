// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import MenuCard from "../MenuCard";

afterEach(cleanup);
const show = (more, props) => {
	render(<MenuCard item={{ id: "a", name_burmese: "မုန့်ဟင်းခါး", price: 60, left: null, kept: 0, cook_until: null, out: null, ...more }} available onClick={() => {}} {...props} />);
	return screen.getByRole("button");
};

// Every counted dish shows what is left (approved mockup, 2026-12-25).
describe("MenuCard counts", () => {
	it("shows how many are left, however many", () => {
		expect(show({ left: 12 }).textContent).toContain("12 left");
	});
	it("an uncounted dish shows nothing", () => expect(show({}).textContent).not.toMatch(/left|Sold/));
	it("can't be pressed once the cart has them all", () => expect(show({ left: 2 }, { qty: 2 }).disabled).toBe(true));
	it("0 left while app orders have the last ones", () => {
		const b = show({ left: 0, kept: 3, out: "today" });
		expect(b.textContent).toContain("0 left · 3 for app order");
		expect(b.disabled).toBe(true);
	});
	it("cooking: the minutes, and it can still be pressed", () => {
		const b = show({ cook_until: new Date(Date.now() + 11.5 * 60_000).toISOString() });
		expect(b.textContent).toContain("Cooking · 12 min");
		expect(b.disabled).toBe(false);
	});
	it("a count of 0 is sold out; one that is cooked again just ran out", () => {
		expect(show({ left: 0, out: "today" }).textContent).toContain("Sold out");
		cleanup();
		const b = show({ left: 0, out: "soon" });
		expect(b.textContent).toContain("Ran out");
		expect(b.disabled).toBe(true);
	});
});
