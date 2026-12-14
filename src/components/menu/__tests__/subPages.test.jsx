// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { FormProvider, useForm, useFormContext } from "react-hook-form";
import QuickNotesPage from "../QuickNotesPage";
import DetailsPage from "../DetailsPage";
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
vi.mock("../../../queries/quickNotes", async (orig) => {
	const real = await orig();
	return {
		...real,
		useQuickNotes: () => ({
			notes: [
				{ id: "n1", label: "Spice level", type: "radio", options: ["No", "Mild", "Hot"], is_active: true },
				{ id: "n2", label: "Egg", type: "multiple", options: ["Fried egg", "Boiled"], is_active: true },
				{ id: "n3", label: "Old note", type: "radio", options: [], is_active: false },
			],
		}),
	};
});

const DISH = { id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 60, category: "Noodles", quick_note_ids: ["n1"] };
let ids;
const Peek = () => {
	ids = useFormContext().watch("quick_note_ids");
	return null;
};
const Harness = ({ children }) => {
	const form = useForm({ defaultValues: toFormValues(DISH) });
	const ctx = { item: DISH, itemId: "m1", isNew: false, archived: false, title: "Mohinga" };
	return (
		<FormProvider {...form}>
			<MenuItemEditorContext.Provider value={ctx}>
				{children}
				<Peek />
			</MenuItemEditorContext.Provider>
		</FormProvider>
	);
};

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
});
afterEach(cleanup);

describe("QuickNotesPage", () => {
	it("lists active notes with their type and ticks them into the draft", () => {
		render(<Harness><QuickNotesPage /></Harness>);
		expect(screen.queryByText("Old note")).toBeNull();
		expect(screen.getByText("One choice")).toBeTruthy();
		const egg = screen.getByRole("checkbox", { name: /Egg/ });
		fireEvent.click(egg);
		expect(ids).toEqual(["n1", "n2"]);
		fireEvent.click(screen.getByRole("checkbox", { name: /Spice level/ }));
		expect(ids).toEqual(["n2"]);
	});

	it("search narrows by label or option; ticks outside the search stay", () => {
		render(<Harness><QuickNotesPage /></Harness>);
		fireEvent.change(screen.getByPlaceholderText("Search notes"), { target: { value: "FRIED" } });
		expect(screen.queryByRole("checkbox", { name: /Spice level/ })).toBeNull();
		expect(screen.getByRole("checkbox", { name: /Egg/ })).toBeTruthy();
		expect(ids).toEqual(["n1"]);
		fireEvent.change(screen.getByPlaceholderText("Search notes"), { target: { value: "zzz" } });
		expect(screen.getByText("No notes match")).toBeTruthy();
	});
});

describe("DetailsPage", () => {
	it("has the kept details and none of the dropped ones", () => {
		render(<Harness><DetailsPage /></Harness>);
		for (const l of ["Thai name", "Description", "Search words", "Vegan", "Must have an add-on"]) expect(screen.getByLabelText(new RegExp(l))).toBeTruthy();
		expect(screen.queryByText(/taste/i)).toBeNull();
		expect(screen.queryByText(/sensitive|allergen/i)).toBeNull();
	});
});
