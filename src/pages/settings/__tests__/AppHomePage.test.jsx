// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const q = vi.hoisted(() => ({
	mutateAsync: vi.fn(() => Promise.resolve()),
	error: null,
	page: { fees: [20], home: { banners: [{ id: "b1", name: "Set C promo", path: "home/b1.jpg", on: true }] } },
}));
vi.mock("../../../queries/pillow", () => ({
	useOrderPage: () => (q.error ? { error: q.error, refetch: () => {} } : { data: q.page }),
	useSaveOrderPage: () => ({ mutateAsync: q.mutateAsync, isPending: false }),
}));
vi.mock("../../../queries/menu", () => ({
	useMenuItems: () => ({
		items: [
			{ id: "1", category: "Rice", is_regular: true },
			{ id: "2", category: "Rice", is_regular: true },
			{ id: "3", category: "Noodles", is_regular: true, tags: ["new"] },
			{ id: "e1", category: "Extra", is_regular: true, name_burmese: "ကြက်ဥကြော်", name_english: "Fried Egg", price: 10 },
			{ id: "e2", category: "Extra", is_regular: true, name_burmese: "ထမင်း", name_english: "Plain rice", price: 10 },
			{ id: "e3", category: "Extra", is_regular: true, name_burmese: "စမူစာ", name_english: "Extra Samosa", price: 15 },
		],
	}),
}));
const prune = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../../api/pillow", () => ({ homePictureUrl: (p) => `https://x/${p}`, uploadHomePicture: vi.fn(), uploadCardPicture: vi.fn(), pruneHomePictures: prune }));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import AppHomePage from "../AppHomePage";

Element.prototype.setPointerCapture ??= () => {}; // jsdom has none

describe("Order requests › App home", () => {
	afterEach(() => {
		cleanup();
		q.mutateAsync.mockClear();
	});
	it("lists banners and one card per category with its dish count", () => {
		render(<AppHomePage />);
		expect(screen.getByText("Set C promo")).toBeTruthy();
		expect(screen.getByText("Rice · 2 dishes")).toBeTruthy();
		expect(screen.getByText("Noodles · 1 dish")).toBeTruthy();
	});
	it("turning a card off saves the whole list and keeps the other settings", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByRole("switch", { name: "Show Noodles" }));
		await waitFor(() =>
			expect(q.mutateAsync).toHaveBeenCalledWith({ ...q.page, home: { ...q.page.home, cards: [{ cat: "picks", on: true }, { cat: "Rice", on: true }, { cat: "Noodles", on: false }, { cat: "Extra", on: true }, { cat: "tag:new", on: false }] } }),
		);
	});
	it("arrow keys on a grip move the card", async () => {
		render(<AppHomePage />);
		fireEvent.keyDown(screen.getByRole("button", { name: "Move Noodles" }), { key: "ArrowUp" });
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards.map((c) => c.cat)).toEqual(["picks", "Noodles", "Rice", "Extra", "tag:new"]));
	});
	it("a card's title saves trimmed; empty falls back to the app's own", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("ထမင်း"));
		const sheet = screen.getByRole("dialog");
		fireEvent.change(within(sheet).getByLabelText("English title"), { target: { value: " Rice bowls " } });
		fireEvent.click(within(sheet).getByRole("radio", { name: "#3b7d3e" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[1]).toEqual({ cat: "Rice", on: true, my: "", en: "Rice bowls", color: "#3b7d3e" }));
	});
	it("a card's width saves, starting from its own default", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("Rice · 2 dishes"));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByRole("radio", { name: "Full width" }).getAttribute("aria-checked")).toBe("true");
		fireEvent.click(within(sheet).getByRole("radio", { name: "Half width" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[1]).toMatchObject({ cat: "Rice", width: "half" }));
	});
	const withRice = (extra) => (q.page = { ...q.page, home: { ...q.page.home, cards: [{ cat: "Rice", on: true, path: "home/r.webp", ...extra }] } });
	const bare = () => (q.page = { ...q.page, home: { banners: q.page.home.banners } });
	it("the dish moves, grows and saves; Reset puts it back", async () => {
		withRice();
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("Rice · 2 dishes"));
		const sheet = screen.getByRole("dialog");
		const dish = within(sheet).getByRole("group", { name: /Dish position/ });
		fireEvent.keyDown(dish, { key: "ArrowLeft" });
		fireEvent.keyDown(dish, { key: "ArrowUp" });
		fireEvent.change(within(sheet).getByLabelText("Dish size"), { target: { value: "130" } });
		expect(dish.querySelector("img").style.transform).toBe("translate(-2%, -2%) scale(1.3)");
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards.find((c) => c.cat === "Rice").pos).toEqual({ x: -2, y: -2, z: 1.3 }));
		bare();
	});
	it("dragging moves the dish by its share of the box", () => {
		withRice({ pos: { x: 10, y: 0, z: 1 } });
		const size = (k, v) => vi.spyOn(HTMLElement.prototype, k, "get").mockReturnValue(v);
		const spies = [size("offsetWidth", 200), size("offsetHeight", 100)];
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("Rice · 2 dishes"));
		const dish = within(screen.getByRole("dialog")).getByRole("group", { name: /Dish position/ });
		fireEvent(dish, new MouseEvent("pointerdown", { bubbles: true, clientX: 50, clientY: 50 }));
		fireEvent(dish, new MouseEvent("pointermove", { bubbles: true, clientX: 90, clientY: 40 }));
		expect(dish.querySelector("img").style.transform).toBe("translate(30%, -10%) scale(1)");
		fireEvent(dish, new MouseEvent("pointerup", { bubbles: true }));
		fireEvent(dish, new MouseEvent("pointermove", { bubbles: true, clientX: 0, clientY: 0 }));
		expect(dish.querySelector("img").style.transform).toBe("translate(30%, -10%) scale(1)");
		spies.forEach((s) => s.mockRestore());
		bare();
	});
	it("Whole Home shows every card with the unsaved change", () => {
		withRice();
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("Rice · 2 dishes"));
		const sheet = screen.getByRole("dialog");
		fireEvent.change(within(sheet).getByLabelText("Burmese title"), { target: { value: "ထမင်းပွဲ" } });
		fireEvent.click(within(sheet).getByRole("radio", { name: "Whole Home" }));
		expect(within(sheet).getByText("ထမင်းပွဲ")).toBeTruthy();
		expect(within(sheet).getByText("ခေါက်ဆွဲ")).toBeTruthy();
		bare();
	});
	it("a tag with dishes gets a card that starts off; its text colour saves", async () => {
		render(<AppHomePage />);
		expect(screen.getByRole("switch", { name: "Show New" }).getAttribute("aria-checked")).toBe("false");
		fireEvent.click(screen.getByText("New · 1 dish"));
		const sheet = screen.getByRole("dialog");
		fireEvent.click(within(sheet).getByRole("radio", { name: "#ffffff" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[4]).toMatchObject({ cat: "tag:new", on: false, text: "#ffffff" }));
	});
	it("Your Picks is a card like the others: listed and renamed", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("Your Picks · each customer’s own dishes"));
		const sheet = screen.getByRole("dialog");
		fireEvent.change(within(sheet).getByLabelText("English title"), { target: { value: "Your usual" } });
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[0]).toMatchObject({ cat: "picks", on: true, en: "Your usual" }));
	});
	it("Your Picks can be turned off", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByRole("switch", { name: "Show Your Picks" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[0]).toEqual({ cat: "picks", on: false }));
	});
	it("fixed cart extras: add, remove and move, keeping the other settings", async () => {
		q.page = { ...q.page, cart_extras: ["e1", "deleted", "e3"] };
		render(<AppHomePage />);
		expect(screen.getByText("Fried Egg · ฿10")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Remove Fried Egg" }));
		await waitFor(() => expect(q.mutateAsync).toHaveBeenLastCalledWith({ ...q.page, cart_extras: ["e3"] }));
		fireEvent.keyDown(screen.getByRole("button", { name: "Move Extra Samosa" }), { key: "ArrowUp" });
		await waitFor(() => expect(q.mutateAsync).toHaveBeenLastCalledWith({ ...q.page, cart_extras: ["e3", "e1"] }));
		fireEvent.click(screen.getByRole("button", { name: /Add extra/ }));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).queryByText(/Fried Egg/)).toBeNull(); // already in the list
		fireEvent.click(within(sheet).getByRole("button", { name: /Plain rice/ }));
		await waitFor(() => expect(q.mutateAsync).toHaveBeenLastCalledWith({ ...q.page, cart_extras: ["e1", "e3", "e2"] }));
		q.page = { fees: q.page.fees, home: q.page.home };
	});
	it("after a save, unused pictures are cleaned up", async () => {
		prune.mockClear();
		render(<AppHomePage />);
		fireEvent.click(screen.getByRole("switch", { name: "Show Noodles" }));
		await waitFor(() => expect(prune).toHaveBeenCalled());
	});
	it("a saved card whose category has no dishes right now is kept, picture and all", async () => {
		q.page = { ...q.page, home: { ...q.page.home, cards: [{ cat: "Drink", on: true, path: "home/d.jpg" }] } };
		render(<AppHomePage />);
		fireEvent.click(screen.getByRole("switch", { name: "Show Noodles" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards).toContainEqual({ cat: "Drink", on: true, path: "home/d.jpg" }));
		q.page = { ...q.page, home: { banners: q.page.home.banners } };
	});
	it("a failed read shows an error, not an editable page that would save over the other settings", () => {
		q.error = new Error("offline");
		render(<AppHomePage />);
		expect(screen.queryByRole("switch")).toBeNull();
		expect(screen.getByText(/offline/)).toBeTruthy();
		q.error = null;
	});
	it("a new banner can't be saved without a picture, and says Cancel", () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByRole("button", { name: /Add banner/ }));
		const sheet = screen.getByRole("dialog");
		expect(within(sheet).getByRole("button", { name: "Save" }).disabled).toBe(true);
		expect(within(sheet).getByRole("button", { name: "Cancel" })).toBeTruthy();
	});
});
