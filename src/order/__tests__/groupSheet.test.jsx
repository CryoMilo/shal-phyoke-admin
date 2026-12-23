// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DishSheet } from "../components/DishSheet";

const t = (k, v = {}) => ({ add: "Add", from_price: `from ฿${v.p}`, pick_one: "Choose one", addons_after: "Add-ons show after a pick", required: "Required", done: "Done", continue: "Continue", add_ons_title: "Add-ons", optional: "optional", note_title: "Note", for_kitchen: "for the kitchen", note_ph: "", close: "Close", each: "" })[k] ?? k;
const egg = { id: "egg", name_burmese: "ကြက်ဥကြော်", price: 9 };
const group = {
	isGroup: true, id: "group:ဇလုံ", name_burmese: "ဇလုံ", price: 40,
	members: [
		{ id: "z-a", name_burmese: "ဇလုံ(ခရမ်းချဉ်သီး)", price: 40, extras: [], steps: [] },
		{ id: "z-b", name_burmese: "ဇလုံ(ချဉ်ပေါင်)", price: 40, extras: [egg], steps: [] },
		{ id: "z-c", name_burmese: "ဇလုံ(ပဲ)", price: 45, extras: [], steps: [], is_active: false },
	],
};

describe("Order App dish sheet on a menu group", () => {
	afterEach(cleanup);
	it("nothing picked: add-ons wait, Add is off, a sold-out dish can't be picked", () => {
		render(<DishSheet item={group} cart={[]} lang="en" t={t} onAdd={() => {}} onClose={() => {}} />);
		expect(screen.getByText("from ฿40")).toBeTruthy();
		expect(screen.getByText("Add-ons show after a pick")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Add" }).disabled).toBe(true);
		expect(screen.getByRole("radio", { name: /ဇလုံ\(ပဲ\)/ }).disabled).toBe(true);
	});
	it("picking a dish shows its add-ons and adds the real dish", () => {
		const onAdd = vi.fn();
		render(<DishSheet item={group} cart={[]} lang="en" t={t} onAdd={onAdd} onClose={() => {}} />);
		fireEvent.click(screen.getByRole("radio", { name: /ချဉ်ပေါင်/ }));
		fireEvent.click(screen.getByRole("checkbox", { name: /ကြက်ဥကြော်/ }));
		fireEvent.click(screen.getByRole("button", { name: /Add/ }));
		expect(onAdd.mock.calls[0][0]).toMatchObject({ menu_item_id: "z-b", extras: [{ menu_item_id: "egg", quantity: 1 }], unit: 49 });
	});
});
