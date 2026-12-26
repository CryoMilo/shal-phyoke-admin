// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import ComboPage from "../combo/ComboPage";
import { MenuItemEditorContext } from "../useMenuItemEditor";
import { toFormValues } from "../menuDraft";

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => vi.fn(),
	Link: ({ to, children, ...rest }) => (
		<a href={to} {...rest}>
			{children}
		</a>
	),
}));
const dish = (id, name, price) => ({ id, name_burmese: name, name_english: name, price, is_active: true, archived_at: null });
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({ items: [dish("m", "Mohinga", 50), dish("d", "Dough", 10), dish("s", "Samosa", 12)] }),
	useArchiveMenuItem: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDeleteMenuItem: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("../../../queries/quickNotes", () => ({ useQuickNotes: () => ({ notes: [] }), notesByIds: () => [] }));

const COMBO = {
	id: "c1",
	name_burmese: "SET A",
	name_english: "SET A",
	price: 55,
	is_combo: true,
	is_active: true,
	combo_steps: [
		{ id: "s1", label: "Soup", min_pick: 1, max_pick: 1, options: [{ menu_item_id: "m", extra_price: 0, quantity: 1, is_default: true }] },
		{ id: "s2", label: "Snack", min_pick: 1, max_pick: 1, options: [{ menu_item_id: "d", extra_price: 0, quantity: 1, is_default: true }] },
	],
};

let form;
const Harness = () => {
	form = useForm({ defaultValues: toFormValues(COMBO) });
	const ctx = { item: COMBO, itemId: "c1", isNew: false, isCombo: true, archived: false, title: "SET A", save: vi.fn(), saving: false, leave: vi.fn() };
	return (
		<FormProvider {...form}>
			<MenuItemEditorContext.Provider value={ctx}>
				<ComboPage />
			</MenuItemEditorContext.Provider>
		</FormProvider>
	);
};

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(cleanup);

describe("ComboPage", () => {
	it("a set has the Stock check switch too", () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole("switch", { name: /Stock check/ }));
		expect(screen.getByLabelText("Left today")).toBeTruthy();
		expect(form.getValues("requires_stock_check")).toBe(true);
	});

	it("shows the combo, what its dishes cost and its steps in order", () => {
		render(<Harness />);
		expect(screen.getByText("฿55 · Dishes ฿60 · saves ฿5")).toBeTruthy();
		const steps = within(screen.getByRole("region", { name: "Steps" })).getAllByRole("button", { pressed: false });
		expect(steps.map((b) => b.textContent)).toEqual([expect.stringContaining("Soup"), expect.stringContaining("Snack")]);
	});

	it("a dish added to a step turns it into a choice; moving keeps the step's id", () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole("button", { name: /^Dish\s*Snack/ }));
		fireEvent.change(screen.getByPlaceholderText("Add a dish to this step"), { target: { value: "Sam" } });
		fireEvent.click(screen.getByRole("button", { name: /Samosa/ }));
		expect(screen.getByText("Pick 1 of 2")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Move step up" }));
		const steps = form.getValues("steps");
		expect(steps.map((s) => s.id)).toEqual(["s2", "s1"]);
		expect(steps[0].options.map((o) => o.menu_item_id)).toEqual(["d", "s"]);
	});

	it("+ adds an empty step and opens it", () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole("button", { name: "Add a step" }));
		expect(form.getValues("steps")).toHaveLength(3);
		expect(screen.getByText("Edit step")).toBeTruthy();
	});
});
