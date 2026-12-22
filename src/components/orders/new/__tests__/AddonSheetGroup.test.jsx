// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AddonSheet from "../AddonSheet";

const egg = { id: "egg", name_burmese: "ကြက်ဥကြော်", unit_price: 9 };
const group = {
	isGroup: true, id: "group:ဇလုံ", name_burmese: "ဇလုံ",
	members: [
		{ id: "z-a", name_burmese: "ဇလုံ(ခရမ်းချဉ်သီး)", price: 40, extras: [] },
		{ id: "z-b", name_burmese: "ဇလုံ(ချဉ်ပေါင်)", price: 40, extras: [egg] },
		{ id: "z-c", name_burmese: "ဇလုံ(ပဲ)", price: 45, extras: [], out: true },
	],
};

describe("AddonSheet on a menu group", () => {
	afterEach(cleanup);
	it("nothing is picked at first; Add to order stays off", () => {
		render(<AddonSheet item={group} open onClose={() => {}} onConfirm={() => {}} />);
		expect(screen.getByText("Its add-ons show here once you pick one")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Add to order" }).disabled).toBe(true);
	});
	it("picking one shows its add-ons and adds the real item with them", () => {
		const onConfirm = vi.fn();
		render(<AddonSheet item={group} open onClose={() => {}} onConfirm={onConfirm} />);
		fireEvent.click(screen.getByText("ဇလုံ(ချဉ်ပေါင်)"));
		fireEvent.click(screen.getByRole("button", { name: /ကြက်ဥကြော်/ }));
		fireEvent.click(screen.getByRole("button", { name: "Add to order · ฿49" }));
		expect(onConfirm.mock.calls[0][0]).toMatchObject({ item: { id: "z-b" }, extras: [{ menu_item_id: "egg" }], quantity: 1 });
	});
	it("another flavour drops add-ons it doesn't have", () => {
		const onConfirm = vi.fn();
		render(<AddonSheet item={group} open onClose={() => {}} onConfirm={onConfirm} />);
		fireEvent.click(screen.getByText("ဇလုံ(ချဉ်ပေါင်)"));
		fireEvent.click(screen.getByRole("button", { name: /ကြက်ဥကြော်/ }));
		fireEvent.click(screen.getByText("ဇလုံ(ခရမ်းချဉ်သီး)"));
		fireEvent.click(screen.getByRole("button", { name: "Add to order · ฿40" }));
		expect(onConfirm.mock.calls[0][0]).toMatchObject({ item: { id: "z-a" }, extras: [] });
	});
});
