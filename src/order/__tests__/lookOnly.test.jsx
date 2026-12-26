// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Category } from "../screens/Menu";
import { DishSheet } from "../components/DishSheet";

const t = (k, v = {}) => ({ add: "Add", from_price: `from ฿${v.p}`, kinds: `${v.n} kinds`, add_ons_title: "Add-ons", note_title: "Note", close: "Close", less: "Less", more: "More" })[k] ?? k;
const dish = (id, name, more = {}) => ({ id, name_burmese: name, name_english: name, price: 40, category: "Rice", extras: [], steps: [], tags: [], is_active: true, ...more });
const egg = { id: "egg", name_burmese: "Egg", name_english: "Egg", price: 9 };
const plain = dish("p", "Plain");
const withAddOn = dish("a", "With add-on", { extras: [egg] });
const members = [dish("g1", "Bowl(A)", { group_name: "Bowl", extras: [egg] }), dish("g2", "Bowl(B)", { group_name: "Bowl" })];
const combo = dish("c", "SET A", { is_combo: true, steps: [{ id: "s", label: "Tea", min: 1, max: 1, options: [{ id: "tea", name_burmese: "Tea", name_english: "Tea", price: 0, default: true, available: true }] }] });
const items = [plain, withAddOn, ...members, combo];
const cart = [{ key: "k", menu_item_id: "p", quantity: 2, extras: [], choices: [], unit: 40 }];
const list = (props) => {
	const onPick = vi.fn();
	const view = render(<Category t={t} lang="en" cat="Rice" cats={["Rice"]} items={items} popular={[]} cart={cart} onCategory={() => {}} onPick={onPick} onDrop={() => {}} {...props} />);
	return { onPick, ...view };
};

describe("Order App while Pillow takes no orders", () => {
	afterEach(cleanup);
	it("has no plus, minus or count, also for a dish left in the cart; prices stay", () => {
		const { container } = list({ canOrder: false });
		expect(container.querySelectorAll(".pl, .lstep").length).toBe(0);
		expect(screen.getAllByText("฿40").length).toBe(2);
		expect(screen.getByText("from ฿40")).toBeTruthy();
	});
	it("groups, combos and dishes with add-ons open; a plain dish does not", () => {
		const { onPick } = list({ canOrder: false });
		for (const name of ["Bowl", "With add-on", "Plain"]) fireEvent.click(screen.getByText(name).closest("button"));
		expect(onPick.mock.calls.map(([i]) => i.name_burmese)).toEqual(["Bowl", "With add-on"]);
		cleanup();
		const combos = list({ canOrder: false, cat: "Combos" });
		fireEvent.click(screen.getByText("SET A").closest("button"));
		expect(combos.onPick).toHaveBeenCalledTimes(1);
	});
	it("open hours are unchanged", () => {
		const { container } = list({ canOrder: true });
		expect(container.querySelectorAll(".pl").length).toBe(4);
	});
	it("the sheet shows parts and add-ons but nothing to add with", () => {
		render(<DishSheet item={{ ...combo, extras: [egg] }} cart={[]} lang="en" t={t} look onAdd={() => {}} onClose={() => {}} />);
		expect(screen.getAllByText("Tea").length).toBeGreaterThan(0);
		expect(screen.getByText("Egg")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull();
		expect(screen.queryByRole("button", { name: "+" })).toBeNull();
		expect(screen.queryByRole("textbox")).toBeNull();
	});
	it("a group's add-ons show after a pick", () => {
		render(<DishSheet item={{ isGroup: true, id: "g", name_burmese: "Bowl", price: 40, members }} cart={[]} lang="en" t={t} look onAdd={() => {}} onClose={() => {}} />);
		fireEvent.click(screen.getByRole("radio", { name: /Bowl\(A\)/ }));
		expect(screen.getByText("Egg")).toBeTruthy();
	});
});
