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
		],
	}),
}));
const prune = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../../api/pillow", () => ({ homePictureUrl: (p) => `https://x/${p}`, uploadHomePicture: vi.fn(), pruneHomePictures: prune }));
vi.mock("../../../components/shell/useShellHeader", () => ({ useShellHeader: () => {} }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }) => <a>{children}</a> }));
import AppHomePage from "../AppHomePage";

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
			expect(q.mutateAsync).toHaveBeenCalledWith({ ...q.page, home: { ...q.page.home, cards: [{ cat: "Rice", on: true }, { cat: "Noodles", on: false }, { cat: "tag:new", on: false }] } }),
		);
	});
	it("arrow keys on a grip move the card", async () => {
		render(<AppHomePage />);
		fireEvent.keyDown(screen.getByRole("button", { name: "Move Noodles" }), { key: "ArrowUp" });
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards.map((c) => c.cat)).toEqual(["Noodles", "Rice", "tag:new"]));
	});
	it("a card's title saves trimmed; empty falls back to the app's own", async () => {
		render(<AppHomePage />);
		fireEvent.click(screen.getByText("ထမင်း Menu များ"));
		const sheet = screen.getByRole("dialog");
		fireEvent.change(within(sheet).getByLabelText("English title"), { target: { value: " Rice bowls " } });
		fireEvent.click(within(sheet).getByRole("radio", { name: "#e0584a" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[0]).toEqual({ cat: "Rice", on: true, my: "", en: "Rice bowls", color: "#e0584a" }));
	});
	it("a tag with dishes gets a card that starts off; its text colour saves", async () => {
		render(<AppHomePage />);
		expect(screen.getByRole("switch", { name: "Show New" }).getAttribute("aria-checked")).toBe("false");
		fireEvent.click(screen.getByText("New · 1 dish"));
		const sheet = screen.getByRole("dialog");
		fireEvent.click(within(sheet).getByRole("radio", { name: "#ffffff" }));
		fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(q.mutateAsync.mock.calls[0][0].home.cards[2]).toMatchObject({ cat: "tag:new", on: false, text: "#ffffff" }));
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
