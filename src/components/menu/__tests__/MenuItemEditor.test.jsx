// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { useFormContext } from "react-hook-form";
import MenuItemEditor from "../MenuItemEditor";
import { useMenuItemEditor } from "../useMenuItemEditor";

const { state, navigate, update, create, removeImage } = vi.hoisted(() => ({
	state: { itemId: "m1", outlet: null, blocker: null, menu: null },
	navigate: vi.fn(),
	update: vi.fn(() => Promise.resolve({ id: "m1" })),
	create: vi.fn(() => Promise.resolve({ id: "new1" })),
	removeImage: vi.fn(() => Promise.resolve()),
}));

vi.mock("@tanstack/react-router", () => ({
	useParams: () => ({ itemId: state.itemId }),
	useNavigate: () => navigate,
	Outlet: () => state.outlet,
	useBlocker: (opts) => {
		state.blocker = opts;
	},
	Link: ({ to, children, ...rest }) => (
		<a href={to} {...rest}>
			{children}
		</a>
	),
}));
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => state.menu,
	useUpdateMenuItem: () => ({ mutateAsync: update, isPending: false }),
	useCreateMenuItem: () => ({ mutateAsync: create, isPending: false }),
}));
vi.mock("../../../api/storage", () => ({ removeImageByUrl: removeImage }));

const DISH = { id: "m1", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 60, category: "Noodles", tags: [], aliases: [], quick_note_ids: [], image_url: "https://x/old.jpg", is_active: true, is_regular: true };

const NameField = () => <input aria-label="English name" {...useFormContext().register("name_english")} />;
const Other = () => <p>other page</p>;
let api;
let form;
const Grab = () => {
	api = useMenuItemEditor();
	form = useFormContext();
	return null;
};

beforeEach(() => {
	vi.clearAllMocks();
	state.itemId = "m1";
	state.menu = { items: [DISH], archived: [], isPending: false };
});
afterEach(cleanup);

describe("MenuItemEditor", () => {
	it("an unknown item shows a way back instead of a blank page", () => {
		state.itemId = "gone";
		state.outlet = <Other />;
		render(<MenuItemEditor />);
		expect(screen.getByText("This item isn't on the menu")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Back to Menu" }).getAttribute("href")).toBe("/regular-menu");
	});

	it("keeps the draft while hopping between the dish's pages", () => {
		state.outlet = <NameField />;
		const { rerender } = render(<MenuItemEditor />);
		fireEvent.change(screen.getByLabelText("English name"), { target: { value: "Fish soup" } });
		state.outlet = <Other />;
		rerender(<MenuItemEditor />);
		state.outlet = <NameField />;
		rerender(<MenuItemEditor />);
		expect(screen.getByLabelText("English name").value).toBe("Fish soup");
	});

	it("blocks leaving with unsaved edits, but not a hop to its own page", () => {
		state.outlet = <NameField />;
		render(<MenuItemEditor />);
		fireEvent.change(screen.getByLabelText("English name"), { target: { value: "Fish soup" } });
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		expect(state.blocker.shouldBlockFn({ next: { pathname: "/regular-menu/m1/extras" } })).toBe(false);
		expect(state.blocker.shouldBlockFn({ next: { pathname: "/orders" } })).toBe(true);
		expect(confirm).toHaveBeenCalledWith("Discard changes?");
	});

	it("saves the draft, removes a replaced photo after the save, then returns to the list", async () => {
		state.outlet = (
			<>
				<NameField />
				<Grab />
			</>
		);
		render(<MenuItemEditor />);
		fireEvent.change(screen.getByLabelText("English name"), { target: { value: "Fish soup" } });
		act(() => form.setValue("image_url", "", { shouldDirty: true }));
		await act(() => api.save());
		expect(update).toHaveBeenCalledWith({ id: "m1", data: expect.objectContaining({ name_english: "Fish soup", image_url: "" }) });
		expect(removeImage).toHaveBeenCalledWith("menu_items", "https://x/old.jpg");
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu" });
	});

	it("a failed save keeps the page and the old photo", async () => {
		update.mockRejectedValueOnce(new Error("offline"));
		state.outlet = <Grab />;
		render(<MenuItemEditor />);
		act(() => form.setValue("image_url", "", { shouldDirty: true }));
		await act(() => api.save());
		expect(removeImage).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it("a new dish is created", async () => {
		state.itemId = "new";
		state.outlet = <Grab />;
		render(<MenuItemEditor />);
		expect(api.isNew).toBe(true);
		act(() => {
			form.setValue("name_burmese", "ထမင်း");
			form.setValue("name_english", "Rice");
			form.setValue("price", 40);
		});
		await act(() => api.save());
		await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ name_english: "Rice", price: 40, is_regular: true })));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu" });
	});
});
