// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Cart } from "../screens/Flow";
import { cartExtras } from "../logic";
import { STRINGS } from "../i18n";

const t = (k, v = {}) => String(STRINGS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
const item = (id, name, price, more = {}) => ({ id, name_burmese: name, name_english: name, price, is_active: true, left: null, held: false, extras: [], steps: [], ...more });
const x = (id, name, price) => ({ id, name_burmese: name, name_english: name, price });
const items = [
	item("m", "Mohinga", 59, { extras: [x("egg", "Egg", 9), x("cake", "Fish cake", 10)] }),
	item("r", "Pea rice", 69, { extras: [x("egg", "Egg", 9), x("pork", "Fried pork", 60)] }),
	item("egg", "Egg", 10),
	item("cake", "Fish cake", 10),
	item("pork", "Fried pork", 90),
	item("samosa", "Extra Samosa", 15),
];
const line = (key, id, unit, more = {}) => ({ key, menu_item_id: id, quantity: 1, note: null, extras: [], choices: [], unit, ...more });
const list = (cart, fixed = [], its = items, gone = []) => cartExtras(cart, its, fixed, gone);
const brief = (l) => l.map((e) => [e.id, e.price, e.count, e.full]);

// Damian, 2026-12-24: an extra tapped in the cart is a line of its own, at its menu price, never added onto a dish.
describe("cartExtras: the row above the cart button", () => {
	it("the dishes' own extras first, then the fixed ones, all at menu price; none twice", () => {
		expect(brief(list([line("a", "m", 59), line("b", "r", 69)], ["samosa", "egg"]))).toEqual([
			["egg", 10, 0, false],
			["cake", 10, 0, false],
			["pork", 90, 0, false],
			["samosa", 15, 0, false],
		]);
	});
	it("sold out, held and off-menu extras are left out, and so are those of a dish marked sold out", () => {
		const its = items.filter((i) => i.id !== "pork").map((i) => (i.id === "egg" ? { ...i, is_active: false } : i.id === "cake" ? { ...i, left: 0 } : i.id === "samosa" ? { ...i, held: true } : i));
		expect(brief(list([line("a", "m", 59), line("b", "r", 69)], ["samosa", "deleted"], its))).toEqual([]);
		expect(brief(list([line("a", "m", 59)], [], items, ["a"]))).toEqual([]);
	});
	it("an empty cart has no row", () => expect(list([], ["samosa"])).toEqual([]));
	it("counts its own lines, not the ones picked inside a dish", () => {
		const cart = [line("a", "m", 68, { quantity: 2, extras: [{ menu_item_id: "egg", quantity: 1 }] }), line("s", "samosa", 15, { quantity: 3 })];
		expect(brief(list(cart, ["samosa"]))).toEqual([["egg", 10, 0, false], ["cake", 10, 0, false], ["samosa", 15, 3, false]]);
	});
	it("is full when the cart has all that's left, those inside dishes included", () => {
		const its = items.map((i) => (i.id === "egg" ? { ...i, left: 3 } : i));
		const dish = line("a", "m", 68, { quantity: 2, extras: [{ menu_item_id: "egg", quantity: 1 }] });
		expect(brief(list([dish], [], its))[0]).toEqual(["egg", 10, 0, false]);
		expect(brief(list([dish, line("e", "egg", 10)], [], its))[0]).toEqual(["egg", 10, 1, true]);
	});
});

describe("Cart with extras", () => {
	afterEach(cleanup);
	const props = { t, lang: "en", byId: Object.fromEntries(items.map((i) => [i.id, i])), gone: [], over: {}, stamps: null, coupon: false, busy: false, block: null, onCoupon() {}, onRemove() {}, onSetQty() {}, onContinue() {} };
	it("shows a card for each and hands back the one tapped", () => {
		const onExtra = vi.fn();
		const cart = [line("a", "m", 59)];
		const extras = list(cart, ["samosa"]);
		render(<Cart {...props} cart={cart} extras={extras} onExtra={onExtra} />);
		expect(screen.getByRole("group", { name: "Extras" }).querySelectorAll("button").length).toBe(3);
		fireEvent.click(screen.getByRole("button", { name: /Extra Samosa/ }));
		expect(onExtra).toHaveBeenCalledWith(extras[2]);
	});
	it("one with none left to add can't be tapped", () => {
		const its = items.map((i) => (i.id === "samosa" ? { ...i, left: 1 } : i));
		const cart = [line("s", "samosa", 15)];
		render(<Cart {...props} cart={cart} extras={list(cart, ["samosa"], its)} onExtra={() => {}} />);
		expect(screen.getByRole("button", { name: /Extra Samosa/ }).disabled).toBe(true);
	});
	it("no extras, no row", () => {
		render(<Cart {...props} cart={[line("a", "samosa", 15)]} />);
		expect(screen.queryByRole("group", { name: "Extras" })).toBeNull();
	});
});
