// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import RegularMenu from "../RegularMenu";
import MenuRow from "../../components/menu/MenuRow";

const { navigate, toggle, state } = vi.hoisted(() => ({ navigate: vi.fn(), toggle: vi.fn(), state: { menu: null } }));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isStaff: state.isStaff }) }));
vi.mock("../../components/menu/StaffMenu", () => ({ default: () => <div>staff list</div> }));
vi.mock("../../queries/menu", () => ({
	useMenuItems: () => state.menu,
	useToggleMenuActive: () => ({ mutate: toggle }),
}));
vi.mock("../../components/menu/NightMenuSwitch", () => ({ default: () => <div>night switch</div> }));
vi.mock("../../components/menu/SharedItemsCard", () => ({ default: () => <div>shared items</div> }));

// Matches a line whose text is split across spans.
const line = (text) => (_, el) => el?.tagName === "SPAN" && el.textContent === text;
const item = (o) => ({ name_thai: "", tags: [], aliases: [], is_regular: true, is_combo: false, is_active: true, category: "Rice", image_url: "", ...o });
const ITEMS = [
	item({ id: "r1", name_burmese: "ထမင်းကြော်", name_english: "Fried rice", price: 60 }),
	item({ id: "r2", name_burmese: "ဝက်သားထမင်း", name_english: "Pork rice", price: 75, is_active: false }),
	item({ id: "n1", name_burmese: "ရှမ်းခေါက်ဆွဲ", name_english: "Shan noodles", price: 65, category: "Noodles" }),
	item({ id: "c1", name_burmese: "ဆက်", name_english: "Set", price: 99, is_combo: true, category: "Combo" }),
];

beforeAll(() => {
	window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
});
beforeEach(() => {
	vi.clearAllMocks();
	state.isStaff = false;
	state.menu = { items: ITEMS, archived: [], isPending: false, isError: false };
});
afterEach(cleanup);

describe("Menu list", () => {
	it("shows groups with counts and a row per item", () => {
		render(<RegularMenu />);
		const rice = screen.getByRole("heading", { name: /Rice Dishes/ });
		expect(rice.textContent).toMatch(/2/);
		expect(screen.getByRole("heading", { name: /Combos/ })).toBeTruthy();
		expect(screen.getByText("Fried rice")).toBeTruthy();
		expect(screen.getByText(line("Sold out · Pork rice"))).toBeTruthy();
	});

	it("a dish held off by a shared item reads Out with its name; its own switch stays on", () => {
		render(<MenuRow item={item({ id: "p", name_burmese: "ဖက်တီး", name_english: "Phat Tee", price: 99, out_by: ["ကြက်ပေါင်"] })} onOpen={() => {}} onToggle={() => {}} />);
		expect(screen.getByText(line("Out: ကြက်ပေါင် · Phat Tee"))).toBeTruthy();
		expect(screen.getByRole("switch", { name: "Available: ဖက်တီး" }).checked).toBe(true);
	});

	it("staff get the short list and none of the editing", () => {
		state.isStaff = true;
		render(<RegularMenu />);
		expect(screen.getByText("staff list")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "New item" })).toBeNull();
	});

	it("the Shared items card sits on the Menu page", () => {
		render(<RegularMenu />);
		expect(screen.getByText("shared items")).toBeTruthy();
	});

	it("the switch marks an item sold out without opening it", () => {
		render(<RegularMenu />);
		fireEvent.click(screen.getByRole("switch", { name: "Available: ထမင်းကြော်" }));
		expect(toggle).toHaveBeenCalledWith({ id: "r1", isActive: false });
		expect(navigate).not.toHaveBeenCalled();
	});

	it("a dish row and a combo row each open their page", () => {
		render(<RegularMenu />);
		fireEvent.click(screen.getByRole("button", { name: /ရှမ်းခေါက်ဆွဲ/ }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId", params: { itemId: "n1" } });
		fireEvent.click(screen.getByRole("button", { name: /ဆက်/ }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId", params: { itemId: "c1" } });
	});

	it("search narrows the rows; no match offers Reset", () => {
		render(<RegularMenu />);
		fireEvent.change(screen.getByPlaceholderText("Name, price or tag"), { target: { value: "65" } });
		expect(screen.queryByText("Fried rice")).toBeNull();
		expect(screen.getByText("Shan noodles")).toBeTruthy();
		fireEvent.change(screen.getByPlaceholderText("Name, price or tag"), { target: { value: "zzz" } });
		expect(screen.getByText("No items match")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Reset" }));
		expect(screen.getByText("Fried rice")).toBeTruthy();
	});

	it("+ then Dish opens a new dish page", () => {
		render(<RegularMenu />);
		fireEvent.click(screen.getByRole("button", { name: "New item" }));
		fireEvent.click(screen.getByRole("button", { name: /Dish/ }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId", params: { itemId: "new" }, search: {} });
	});

	it("+ then Combo opens a new combo page", () => {
		render(<RegularMenu />);
		fireEvent.click(screen.getByRole("button", { name: "New item" }));
		fireEvent.click(screen.getByRole("button", { name: /Combo/ }));
		expect(navigate).toHaveBeenCalledWith({ to: "/regular-menu/$itemId", params: { itemId: "new" }, search: { kind: "combo" } });
	});

	it("an archived row has no switch and reads Archived", () => {
		render(<MenuRow item={item({ id: "a1", name_burmese: "ဟောင်း", name_english: "Old", price: 50, archived_at: "2026-12-01" })} onOpen={() => {}} onToggle={() => {}} />);
		expect(screen.queryByRole("switch")).toBeNull();
		expect(screen.getByText(line("Archived · Old"))).toBeTruthy();
	});
});
