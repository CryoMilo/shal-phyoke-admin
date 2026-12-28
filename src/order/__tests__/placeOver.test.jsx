// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const pal = { id: "p", category: "Snack", name_burmese: "Pal", name_english: "Pal", price: 40, tags: [], is_active: true, left: 1, held: false, extras: [], steps: [] };
const draft = { id: "d1", source: "page", status: "collecting", fulfilment: null, stock_done: null, sold_out: [], items: [{ menu_item_id: "p", quantity: 3 }] };
const api = vi.hoisted(() => ({ act: vi.fn() }));
vi.mock("../../api/orderPage", () => ({
	readMenu: async () => ({ pillow_on: true, hours: { 0: { on: true, from: "00:00", to: "23:59" } }, places: [], picks: [], popular: [], cart_extras: [], home: { banners: [] }, items: [pal] }),
	readState: async () => ({ draft, name: "Ma Thida", given: [], stamps: { per: 10, card: 0, coupons: 0 } }),
	listenOrder: () => () => {},
	readMark: async () => "mark",
	readHistory: async () => [],
	act: api.act,
	uploadSlip: vi.fn(),
	pictureUrl: (n) => n,
}));
import App from "../App";
afterEach(() => {
	cleanup();
	sessionStorage.clear();
});
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });

it("sent while the last ones went: back in the cart with the line marked", async () => {
	window.scrollTo = () => {};
	localStorage.setItem("lang", "en");
	const line = { key: "a", menu_item_id: "p", quantity: 3, note: null, unit: 40, extras: [], choices: [] };
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "place", browse: true, draftId: "d1", cart: [line] }));
	api.act.mockRejectedValue(Object.assign(new Error("over"), { status: 422, body: { code: "over", over: [{ index: 0, max: 1 }] } }));
	render(<App token="tok" />);
	await settle();
	fireEvent.click(document.querySelectorAll('[role="radio"]')[1]);
	fireEvent.click(document.querySelector(".cta"));
	await settle();
	expect(api.act).toHaveBeenCalledWith("place", "tok", { fulfilment: "pickup", name: "Ma Thida" });
	expect(screen.getByRole("alert")).toBeTruthy();
	expect(JSON.parse(sessionStorage.getItem("order:tok"))).toMatchObject({ screen: "cart", over: { a: 1 } });
});
