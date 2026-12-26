// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DishSheet } from "../components/DishSheet";
import { addCap, lineCap, reorderLines, withSets } from "../logic";

const dish = (id, more = {}) => ({ id, name_burmese: id, name_english: id, price: 20, extras: [], steps: [], is_active: true, left: null, ...more });
const opt = (id, more = {}) => ({ id, name_burmese: id, name_english: id, price: 0, default: false, available: true, ...more });
const setA = dish("SET A", { price: 99, is_combo: true, steps: [{ id: "s1", label: "Soup", min: 1, max: 1, options: [opt("mohinga")] }, { id: "s2", label: "Side", min: 1, max: 1, options: [opt("dough", { default: true }), opt("samosa")] }] });
const menu = (more = {}) => withSets([setA, dish("mohinga", more.mohinga), dish("dough", more.dough), dish("samosa", more.samosa)]);
const line = (id, quantity, choices = []) => ({ key: id, menu_item_id: id, quantity, extras: [], choices: choices.map((c) => ({ step_id: "s", menu_item_id: c })) });
const t = (k) => ({ sold_out: "Sold out", add: "Add", continue: "Continue" })[k] ?? k;

describe("sets in the Order App", () => {
	afterEach(cleanup);
	it("a fixed dish sold out or switched off closes the set, a choice does not", () => {
		expect(menu({ mohinga: { left: 0, out: "today" } })[0]).toMatchObject({ left: 0, out: "today" });
		expect(menu({ mohinga: { is_active: false } })[0]).toMatchObject({ left: 0, out: "today" });
		const s = menu({ dough: { left: 0, out: "today" } })[0];
		expect(s.left).toBeNull();
		expect(s.steps[1].options.map((o) => o.available)).toEqual([false, true]);
	});
	it("dishes in the cart, on their own or in a set, leave fewer sets", () => {
		const s = menu({ mohinga: { left: 4 } })[0];
		expect(addCap(s, [])).toBe(4);
		expect(addCap(s, [line("mohinga", 1), line("SET A", 2, ["mohinga", "samosa"])])).toBe(1);
	});
	it("the picked choice limits its own line", () => {
		const s = menu({ dough: { left: 1 } })[0];
		expect(lineCap(s, ["mohinga", "dough"], [])).toBe(1);
		expect(lineCap(s, ["mohinga", "samosa"], [])).toBe(Infinity);
	});
	it("order again leaves out a set whose old pick ran out", () => {
		const old = { ...line("SET A", 1), name: "SET A", choices: [{ step_id: "s1", menu_item_id: "mohinga" }, { step_id: "s2", menu_item_id: "dough" }] };
		expect(reorderLines([old], menu({ dough: { left: 0, out: "today" } }), []).left).toHaveLength(1);
		expect(reorderLines([{ ...old, quantity: 3 }], menu({ dough: { left: 2 } }), []).lines[0].quantity).toBe(2);
	});
	it("the pop-up greys the choice that ran out and stops at what is left of the picked one", () => {
		render(<DishSheet item={menu({ dough: { left: 0, out: "today" }, samosa: { left: 2 } })[0]} cart={[]} lang="en" t={t} onAdd={() => {}} onClose={() => {}} />);
		expect(screen.getByRole("radio", { name: /dough/ }).disabled).toBe(true);
		fireEvent.click(screen.getByRole("radio", { name: /samosa/ }));
		const plus = screen.getByRole("button", { name: "+" });
		fireEvent.click(plus);
		expect(plus.disabled).toBe(true);
	});
});
