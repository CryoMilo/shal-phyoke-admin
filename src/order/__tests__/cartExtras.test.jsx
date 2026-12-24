// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Cart } from "../screens/Flow";
import { cartExtras, tapExtra } from "../logic";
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
const brief = (l) => l.map((e) => [e.id, e.price, e.count, e.dish]);

describe("cartExtras: the row above the cart button (2026-12-24)", () => {
	it("the dishes' own extras first at their add-on price, then the fixed ones; none twice", () => {
		expect(brief(list([line("a", "m", 59), line("b", "r", 69)], ["samosa", "egg"]))).toEqual([
			["egg", 9, 0, true],
			["cake", 10, 0, true],
			["pork", 60, 0, true],
			["samosa", 15, 0, false],
		]);
	});
	it("sold out, held and unknown extras are left out, and so are those of a dish marked sold out", () => {
		const its = items.map((i) => (i.id === "egg" ? { ...i, is_active: false } : i.id === "cake" ? { ...i, left: 0 } : i.id === "samosa" ? { ...i, held: true } : i));
		expect(brief(list([line("a", "m", 59)], ["samosa", "deleted"], its))).toEqual([]);
		expect(brief(list([line("a", "m", 59)], [], items, ["a"]))).toEqual([]);
	});
	it("an empty cart has no row", () => expect(list([], ["samosa"])).toEqual([]));
	it("counts what the cart already has", () => {
		const cart = [line("a", "m", 68, { quantity: 2, extras: [{ menu_item_id: "egg", quantity: 1 }] }), line("s", "samosa", 15, { quantity: 3 })];
		expect(brief(list(cart, ["samosa"]))).toEqual([["egg", 9, 2, true], ["cake", 10, 0, true], ["samosa", 15, 3, false]]);
	});
});

describe("tapExtra", () => {
	const egg = { id: "egg", price: 9, dish: true };
	const shape = (c) => c.map((l) => [l.menu_item_id, l.quantity, l.unit, l.extras.length]);
	it("goes on the first dish that offers it, at the add-on price", () => {
		expect(shape(tapExtra([line("a", "m", 59), line("b", "r", 69)], egg, items))).toEqual([["m", 1, 68, 1], ["r", 1, 69, 0]]);
	});
	it("a second tap goes on the next dish; when all have it, a tap takes it off", () => {
		const two = tapExtra(tapExtra([line("a", "m", 59), line("b", "r", 69)], egg, items), egg, items);
		expect(shape(two)).toEqual([["m", 1, 68, 1], ["r", 1, 78, 1]]);
		expect(shape(tapExtra(two, egg, items))).toEqual([["m", 1, 59, 0], ["r", 1, 69, 0]]);
	});
	it("two of a dish: one gets it; tapped again, both do, on one line", () => {
		const once = tapExtra([line("a", "m", 59, { quantity: 2 })], egg, items);
		expect(shape(once)).toEqual([["m", 1, 59, 0], ["m", 1, 68, 1]]);
		expect(new Set(once.map((l) => l.key)).size).toBe(2);
		expect(shape(tapExtra(once, egg, items))).toEqual([["m", 2, 68, 1]]);
	});
	it("skips a dish marked sold out", () => {
		expect(shape(tapExtra([line("a", "m", 59), line("b", "r", 69)], egg, items, ["a"]))).toEqual([["m", 1, 59, 0], ["r", 1, 78, 1]]);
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
	it("no extras, no row", () => {
		render(<Cart {...props} cart={[line("a", "samosa", 15)]} />);
		expect(screen.queryByRole("group", { name: "Extras" })).toBeNull();
	});
});
