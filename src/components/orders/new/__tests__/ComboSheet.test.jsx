// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ComboSheet from "../ComboSheet";

vi.mock("../../../../queries/quickNotes", () => ({
	useQuickNotes: () => ({ notes: [{ id: "q", options: ["No onion"] }] }),
	notesByIds: (notes, ids) => notes.filter((n) => ids.includes(n.id)),
}));

const dish = (id, name, extra = {}) => ({ id, name_burmese: name, price: 10, is_active: true, archived_at: null, ...extra });
const byId = {
	m: dish("m", "Mohinga", { quick_note_ids: ["q"] }),
	d: dish("d", "Dough"),
	s: dish("s", "Samosa"),
	p: dish("p", "Pe kyaw", { is_active: false }),
};
const opt = (id, extra = {}) => ({ menu_item_id: id, extra_price: 0, quantity: 1, is_default: false, ...extra });
const SET = {
	id: "c", name_burmese: "SET A", price: 99,
	combo_steps: [
		{ id: "s1", label: "Soup", min_pick: 1, max_pick: 1, options: [opt("m")] },
		{ id: "s2", label: "Snack", min_pick: 1, max_pick: 1, options: [opt("d", { is_default: true }), opt("s", { extra_price: 5 }), opt("p")] },
	],
};

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(cleanup);

const open = (props = {}) => {
	const onConfirm = vi.fn();
	render(<ComboSheet combo={SET} byId={byId} onConfirm={onConfirm} onClose={vi.fn()} {...props} />);
	return onConfirm;
};

describe("ComboSheet", () => {
	it("opens with the defaults picked", () => {
		open();
		expect(screen.getByRole("button", { name: /Dough/ }).getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByRole("button", { name: /Add to order · ฿99/ })).toBeTruthy();
	});

	it("a default whose count is 0 is not picked and can't be", () => {
		open({ byId: { ...byId, d: dish("d", "Dough", { left: 0 }) } });
		const dough = screen.getByRole("button", { name: /Dough/ });
		expect(dough.getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(dough);
		expect(dough.getAttribute("aria-pressed")).toBe("false");
		expect(screen.getByRole("button", { name: /Add to order/ }).disabled).toBe(true);
	});

	it("picking Samosa swaps the snack and adds its charge; a sold-out dish can't be picked", () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: /Samosa/ }));
		expect(screen.getByRole("button", { name: /Dough/ }).getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(screen.getByRole("button", { name: /Pe kyaw/ }));
		expect(screen.getByRole("button", { name: /Pe kyaw/ }).getAttribute("aria-pressed")).toBe("false");
		expect(screen.getByRole("button", { name: /Add to order · ฿104/ })).toBeTruthy();
	});

	it("Add sends each pick with its step, charge and note", () => {
		const onConfirm = open();
		fireEvent.click(screen.getAllByRole("button", { name: "+ Note" })[0]);
		fireEvent.click(screen.getByRole("button", { name: "No onion" }));
		fireEvent.click(screen.getByRole("button", { name: "More" }));
		fireEvent.click(screen.getByRole("button", { name: /Add to order/ }));
		expect(onConfirm).toHaveBeenCalledWith({
			quantity: 2,
			choices: [
				{ step_id: "s1", menu_item_id: "m", name_burmese: "Mohinga", quantity: 1, extra_price: 0, note: "No onion" },
				{ step_id: "s2", menu_item_id: "d", name_burmese: "Dough", quantity: 1, extra_price: 0, note: null },
			],
		});
	});

	it("a step with nothing picked blocks Add", () => {
		open();
		fireEvent.click(screen.getByRole("button", { name: /Dough/ }));
		expect(screen.getByRole("button", { name: /Add to order/ }).disabled).toBe(true);
	});
});
