// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { useFormContext } from "react-hook-form";
import MenuItemEditor from "../MenuItemEditor";
import { useMenuItemEditor } from "../useMenuItemEditor";
import { answer, useQuestion } from "../../../utils/askFirst";

const { state, navigate, update, create, removeImage, saveSteps, setStock, toastError } = vi.hoisted(() => ({
	state: { itemId: "m1", kind: undefined, outlet: null, blocker: null, menu: null },
	saveSteps: vi.fn(() => Promise.resolve()),
	setStock: vi.fn(() => Promise.resolve()),
	toastError: vi.fn(),
	navigate: vi.fn(),
	update: vi.fn(() => Promise.resolve({ id: "m1" })),
	create: vi.fn(() => Promise.resolve({ id: "new1" })),
	removeImage: vi.fn(() => Promise.resolve()),
}));

vi.mock("@tanstack/react-router", () => ({
	useParams: () => ({ itemId: state.itemId }),
	useSearch: () => ({ kind: state.kind }),
	useNavigate: () => navigate,
	Navigate: ({ to }) => <p>sent to {to}</p>,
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
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => ({ isStaff: state.isStaff }) }));
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => state.menu,
	useUpdateMenuItem: () => ({ mutateAsync: update, isPending: false }),
	useCreateMenuItem: () => ({ mutateAsync: create, isPending: false }),
	useSaveComboSteps: () => ({ mutateAsync: saveSteps, isPending: false }),
	useSetDishStock: () => ({ mutateAsync: setStock, isPending: false }),
}));
vi.mock("../../../utils/toastUtils", () => ({ showToast: { error: toastError, success: vi.fn() } }));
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
	state.kind = undefined;
	state.isStaff = false;
	state.menu = { items: [DISH], archived: [], isPending: false };
});
afterEach(cleanup);

describe("MenuItemEditor", () => {
	it("sends staff back to the Menu page, for a dish or a new one", () => {
		state.isStaff = true;
		state.outlet = <Other />;
		for (const id of ["m1", "new"]) {
			state.itemId = id;
			render(<MenuItemEditor />);
			expect(screen.getByText("sent to /regular-menu")).toBeTruthy();
			expect(screen.queryByText("other page")).toBeNull();
			cleanup();
		}
	});

	it("an unknown item shows a way back instead of a blank page", () => {
		state.itemId = "gone";
		state.outlet = <Other />;
		render(<MenuItemEditor />);
		expect(screen.getByText("This item isn't on the menu")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Back to Menu" }).getAttribute("href")).toBe("/regular-menu");
	});

	it("saves Left today only when it was changed and Stock check is on", async () => {
		state.menu = { items: [{ ...DISH, requires_stock_check: true, left: 4 }], archived: [], isPending: false };
		state.outlet = <Grab />;
		const saveWith = async (values) => {
			vi.clearAllMocks();
			cleanup();
			render(<MenuItemEditor />);
			await act(async () => {
				for (const [k, v] of Object.entries(values)) form.setValue(k, v, { shouldDirty: true });
				await api.save();
			});
			expect(update).toHaveBeenCalled();
		};
		await saveWith({ left: "9" });
		expect(setStock).toHaveBeenCalledWith({ id: "m1", count: 9 });
		await saveWith({ left: "" });
		expect(setStock).toHaveBeenCalledWith({ id: "m1", count: null });
		await saveWith({ name_english: "Soup" });
		expect(setStock).not.toHaveBeenCalled();
		await saveWith({ left: "9", requires_stock_check: false });
		expect(setStock).not.toHaveBeenCalled();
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

	it("blocks leaving with unsaved edits, but not a hop to its own page", async () => {
		state.outlet = <NameField />;
		render(<MenuItemEditor />);
		fireEvent.change(screen.getByLabelText("English name"), { target: { value: "Fish soup" } });
		expect(state.blocker.shouldBlockFn({ next: { pathname: "/regular-menu/m1/extras" } })).toBe(false);
		const leave = (yes) => {
			const blocked = state.blocker.shouldBlockFn({ next: { pathname: "/orders" } });
			expect(useQuestion.getState().question).toMatchObject({ title: "Discard changes?", action: "Discard" });
			answer(yes);
			return blocked;
		};
		expect(await leave(false)).toBe(true);
		expect(await leave(true)).toBe(false);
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

	const STEP = { id: "s1", label: "Main", min_pick: 1, max_pick: 1, options: [{ menu_item_id: "m1", extra_price: 0, quantity: 1, is_default: true }] };
	const COMBO = { id: "c1", name_burmese: "SET A", name_english: "SET A", price: 99, category: "Rice", tags: [], aliases: [], quick_note_ids: [], is_active: true, is_regular: true, is_combo: true, combo_steps: [STEP] };

	it("a combo saves the item in its first dish's category, then its steps", async () => {
		state.itemId = "c1";
		state.menu = { items: [DISH, COMBO], archived: [], isPending: false };
		update.mockResolvedValueOnce({ id: "c1" });
		state.outlet = <Grab />;
		render(<MenuItemEditor />);
		expect(api.isCombo).toBe(true);
		act(() => form.setValue("steps", [{ ...STEP, label: "Soup" }], { shouldDirty: true }));
		await act(() => api.save());
		expect(update).toHaveBeenCalledWith({ id: "c1", data: expect.objectContaining({ is_combo: true, category: "Noodles" }) });
		expect(saveSteps).toHaveBeenCalledWith({ comboId: "c1", steps: [expect.objectContaining({ id: "s1", label: "Soup" })] });
	});

	it("a new combo opens from ?kind=combo and won't save without a step", async () => {
		state.itemId = "new";
		state.kind = "combo";
		state.outlet = <Grab />;
		render(<MenuItemEditor />);
		expect(api.isCombo).toBe(true);
		expect(api.title).toBe("New combo");
		act(() => {
			form.setValue("name_burmese", "SET");
			form.setValue("name_english", "SET");
		});
		await act(() => api.save());
		expect(toastError).toHaveBeenCalledWith("Add at least one step");
		expect(create).not.toHaveBeenCalled();
	});
});
