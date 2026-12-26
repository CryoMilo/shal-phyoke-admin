// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import DishPage from "../DishPage";
import { MenuItemEditorContext } from "../useMenuItemEditor";
import { toFormValues } from "../menuDraft";

const { archive, remove, navigate } = vi.hoisted(() => ({
	archive: vi.fn(() => Promise.resolve()),
	remove: vi.fn(() => Promise.resolve()),
	navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => navigate,
	Link: ({ to, children, ...rest }) => (
		<a href={to} {...rest}>
			{children}
		</a>
	),
}));
vi.mock("../../../queries/menu", () => ({
	useArchiveMenuItem: () => ({ mutateAsync: archive, isPending: false }),
	useDeleteMenuItem: () => ({ mutateAsync: remove, isPending: false }),
	useMenuExtras: () => ({ data: [{ id: "e1" }, { id: "e2" }] }),
	useMenuItems: () => ({
		items: [
			{ id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga" },
			{ id: "m2", name_burmese: "ဖက်တီး (ကြက်ပေါင် 2တုံး)", name_english: "Phat Tee drumsticks" },
		],
		shared: [
			{ id: "s1", name_burmese: "ကြက်ပေါင်", name_english: "Drumsticks", in_stock: false, dish_ids: ["m1"] },
			{ id: "s2", name_burmese: "အီကြာကွေး", name_english: "Dough stick", in_stock: true, counted: true, dish_ids: [] },
		],
	}),
}));
vi.mock("../SharedItemSheet", () => ({ default: ({ item }) => <div>sheet of {item.name_burmese}</div> }));
vi.mock("../DishUsesSheet", () => ({ default: ({ open }) => (open ? <div>uses sheet</div> : null) }));
vi.mock("../../../queries/quickNotes", () => ({ useQuickNotes: () => ({ notes: [] }), notesByIds: () => [] }));
vi.mock("../ExtrasSheet", () => ({ default: ({ open }) => (open ? <div>extras sheet</div> : null) }));
vi.mock("../../../api/storage", () => ({ uploadImage: vi.fn(), removeImageByUrl: vi.fn() }));

const DISH = { id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 60, category: "Noodles", tags: ["night"], aliases: [], quick_note_ids: [], is_active: true };
const leave = vi.fn();

const Harness = ({ item, itemId = item?.id ?? "new" }) => {
	const form = useForm({ defaultValues: toFormValues(item) });
	const ctx = { item, itemId, isNew: !item, archived: Boolean(item?.archived_at), title: item?.name_english ?? "New dish", save: vi.fn(), saving: false, leave };
	return (
		<FormProvider {...form}>
			<MenuItemEditorContext.Provider value={ctx}>
				<DishPage />
			</MenuItemEditorContext.Provider>
		</FormProvider>
	);
};

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("DishPage", () => {
	it("Uses lists the dish's shared items and opens their picker", () => {
		render(<Harness item={{ ...DISH, shared_ids: ["s1"], out_by: ["ကြက်ပေါင်"] }} />);
		const row = screen.getByRole("button", { name: /Uses/ });
		expect(row.textContent).toMatch("ကြက်ပေါင် · Drumsticks");
		expect(row.textContent).toMatch("Out");
		fireEvent.click(row);
		expect(screen.getByText("uses sheet")).toBeTruthy();
	});

	it("Stock check on shows Left today; off hides it", () => {
		render(<Harness item={{ ...DISH, requires_stock_check: true, left: 4 }} />);
		expect(screen.getByLabelText("Left today").value).toBe("4");
		fireEvent.click(screen.getByRole("button", { name: "One more" }));
		expect(screen.getByLabelText("Left today").value).toBe("5");
		fireEvent.click(screen.getByRole("switch", { name: /Stock check/ }));
		expect(screen.queryByLabelText("Left today")).toBeNull();
	});

	it("a dish using only uncounted shared items keeps its own switch", () => {
		render(<Harness item={{ ...DISH, shared_ids: ["s1"] }} />);
		expect(screen.getByRole("switch", { name: /Stock check/ }).checked).toBe(false);
	});

	it("a dish counted through a shared item says so and opens that item", () => {
		render(<Harness item={{ ...DISH, requires_stock_check: true, shared_ids: ["s1", "s2"], left: 5 }} />);
		expect(screen.queryByRole("switch", { name: /Stock check/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Counted as အီကြာကွေး in Shared items/ }));
		expect(screen.getByText("sheet of အီကြာကွေး")).toBeTruthy();
	});

	it("no If out, suggest row: Pillow no longer offers swaps (2026-12-23)", () => {
		render(<Harness item={DISH} />);
		expect(screen.queryByRole("button", { name: /If out, suggest/ })).toBeNull();
	});

	it("the Available card says when a shared item holds the dish out", () => {
		render(<Harness item={{ ...DISH, shared_ids: ["s1"], out_by: ["ကြက်ပေါင်"] }} />);
		expect(screen.getByText(/On, but out while/).textContent).toBe("On, but out while ကြက်ပေါင် is out");
	});

	it("a new dish saves first before it can use shared items", () => {
		render(<Harness item={null} />);
		expect(screen.getByText("Uses").parentElement.textContent).toMatch("Save the dish first");
	});

	it("shows the item's own category beside the six, selected", () => {
		render(<Harness item={{ ...DISH, category: "Discontinued" }} />);
		expect(screen.getByRole("button", { name: "Discontinued" }).getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByRole("button", { name: "Rice Dishes" }).getAttribute("aria-pressed")).toBe("false");
	});

	it("shows tags without emoji", () => {
		render(<Harness item={DISH} />);
		expect(screen.getByRole("button", { name: "Night" }).getAttribute("aria-pressed")).toBe("true");
	});

	it("a new dish can't open Extras yet", () => {
		render(<Harness item={null} />);
		expect(screen.getAllByText("Save the dish first")).toHaveLength(2);
		expect(screen.queryByRole("button", { name: /Extras \/ toppings/ })).toBeNull();
		expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
	});

	it("a saved dish opens its extras in a sheet and its other pages by route", () => {
		render(<Harness item={DISH} />);
		fireEvent.click(screen.getByRole("button", { name: /Extras \/ toppings/ }));
		expect(screen.getByText("extras sheet")).toBeTruthy();
		expect(navigate).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: /Quick notes/ }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId/quick-notes", params: { itemId: "m1" } });
	});

	it("an archived dish is read-only except Restore and Delete", () => {
		render(<Harness item={{ ...DISH, archived_at: "2026-12-01" }} />);
		// The fieldset disables its inputs; the DOM property only shows the input's own attribute.
		expect(screen.getByLabelText("English name").matches(":disabled")).toBe(true);
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Restore" }));
		expect(archive).toHaveBeenCalledWith({ id: "m1", archive: false });
		expect(screen.getByRole("button", { name: "Delete" }).matches(":disabled")).toBe(false);
	});

	it("deletes only after confirming, then leaves", async () => {
		render(<Harness item={DISH} />);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		expect(remove).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
		await waitFor(() => expect(leave).toHaveBeenCalled());
		expect(remove).toHaveBeenCalledWith("m1");
	});
});

describe("DishPage layout", () => {
	it("the form can shrink to a phone's width (a fieldset won't by default)", () => {
		const { container } = render(<Harness item={DISH} />);
		expect(container.querySelector("fieldset").className).toMatch(/\bmin-w-0\b/);
	});

	it("puts Available and Photo before the names on phones", () => {
		render(<Harness item={DISH} />);
		const available = screen.getByText("Available");
		const name = screen.getByLabelText("Burmese name");
		expect(available.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});
