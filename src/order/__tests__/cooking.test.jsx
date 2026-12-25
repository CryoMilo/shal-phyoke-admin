// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Category } from "../screens/Menu";
import { Cart } from "../screens/Flow";
import { addCap, cartOver, cartWait } from "../logic";
import { STRINGS } from "../i18n";
import { heroOf } from "../../track/hero";
import { waitMin } from "../../utils/waitingTimeUtils";

// Items that ran out and are cooked again (design 2026-12-25).
const NOW = Date.parse("2026-12-25T05:00:00Z");
const at = (min, sec = 0) => new Date(NOW + min * 60_000 + sec * 1000).toISOString();
const t = (k, v = {}) => String(STRINGS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
const item = (id, name, more = {}) => ({ id, name_burmese: name, name_english: name, price: 30, category: "Snack", is_active: true, left: null, held: false, cook_until: null, out: null, extras: [], steps: [], ...more });
const line = (key, id, more = {}) => ({ key, menu_item_id: id, quantity: 1, note: null, extras: [], choices: [], unit: 30, ...more });

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("waitMin", () => {
	it("rounds up, and never under 5 minutes", () => {
		expect(waitMin(at(12, 40), NOW)).toBe(13);
		expect(waitMin(at(2), NOW)).toBe(5);
		expect(waitMin(at(-9), NOW)).toBe(5);
	});
});

const byId = { drum: item("drum", "Drum", { cook_until: at(12) }), egg: item("egg", "Egg", { cook_until: at(20) }), pork: item("pork", "Pork"), few: item("few", "Few", { left: 2 }) };

describe("the wait a cart adds", () => {
	it("is the longest one, extras and set choices included", () => {
		const cart = [line("a", "drum", { quantity: 3 }), line("b", "pork", { extras: [{ menu_item_id: "egg", quantity: 1 }] }), line("c", "pork", { choices: [{ step_id: "s", menu_item_id: "drum" }] }), line("d", "pork")];
		expect(cartWait(cart, byId, NOW)).toEqual({ lines: { a: 12, b: 20, c: 12 }, total: 20 });
	});
	it("is 0 when nothing cooks", () => expect(cartWait([line("a", "pork")], byId, NOW)).toEqual({ lines: {}, total: 0 }));
	it("a cooking dish can be added without limit; one that is out cannot", () => {
		expect(addCap(byId.drum, [])).toBe(Infinity);
		expect(addCap(item("x", "X", { left: 0, out: "soon" }), [])).toBe(0);
		expect(addCap(item("x", "X", { left: 0, out: "today" }), [])).toBe(0);
	});
});

describe("cartOver: a cart sent back, against today's counts", () => {
	it("marks the line that wants too many, counting earlier lines", () => {
		expect(cartOver([line("a", "few", { quantity: 1 }), line("b", "few", { quantity: 3 }), line("c", "drum", { quantity: 9 })], byId)).toEqual({ b: 1 });
		expect(cartOver([line("a", "few", { quantity: 2 })], byId)).toEqual({});
	});
});

describe("the dish list", () => {
	it("says how long, back soon, or sold out today", () => {
		const items = [item("a", "Cooking one", { cook_until: at(12) }), item("b", "Soon one", { left: 0, out: "soon" }), item("c", "Gone one", { left: 0, out: "today" })];
		render(<Category t={t} lang="en" cat="Snack" cats={["Snack"]} items={items} popular={[]} cart={[]} canOrder onCategory={() => {}} onPick={() => {}} onDrop={() => {}} />);
		expect(screen.getByText("Temporarily out · adds about 12 min").closest("button").disabled).toBe(false);
		expect(screen.getByText("Temporarily out · back soon").closest("button").disabled).toBe(true);
		expect(screen.getByText("Sold out today").closest("button").disabled).toBe(true);
	});
});

describe("the cart", () => {
	const props = { t, lang: "en", byId, gone: [], over: {}, stamps: null, coupon: false, busy: false, block: null, onCoupon() {}, onRemove() {}, onSetQty() {}, onContinue() {} };
	it("shows the wait on the line and for the order", () => {
		render(<Cart {...props} cart={[line("a", "drum", { quantity: 3 }), line("b", "pork")]} />);
		expect(screen.getByText("Adds about 12 min")).toBeTruthy();
		expect(screen.getByText("This order takes about 12 min longer")).toBeTruthy();
	});
	it("sent back: asks to change it, and Continue opens once fixed", () => {
		const { rerender } = render(<Cart {...props} cart={[line("a", "few", { quantity: 3 })]} over={{ a: 1 }} />);
		expect(screen.getByRole("alert").textContent).toBe("Some food was just taken. Please change your cart.");
		expect(screen.getByRole("button", { name: /Continue/ }).disabled).toBe(true);
		rerender(<Cart {...props} cart={[line("a", "few", { quantity: 1 })]} over={{ a: undefined }} />);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getByRole("button", { name: /Continue/ }).disabled).toBe(false);
	});
	it("sent back with no line to blame still says so", () => {
		render(<Cart {...props} cart={[line("a", "pork")]} sentBack />);
		expect(screen.getByRole("alert")).toBeTruthy();
	});
});

describe("the status page", () => {
	const o = { state: "open", order_type: "delivery", status: "pending", provider: "in_house", payment_status: "paid", lines: [], kitchen: [] };
	it("adds the cooking time to the kitchen's", () => {
		const h = heroOf({ ...o, cooking: [{ name: "ကြက်ပေါင်", name_english: "Fried drumstick", until: at(12) }] }, "en");
		expect(h.eta).toBe("About 22–27 min");
		expect(h.waits).toEqual(["Fried drumstick: ready in about 12 min"]);
	});
	it("is unchanged with nothing cooking, or from a server without it", () => {
		expect(heroOf({ ...o, cooking: [] }, "en")).toMatchObject({ eta: "About 10–15 min", waits: [] });
		expect(heroOf(o, "en")).toMatchObject({ eta: "About 10–15 min", waits: [] });
	});
});
