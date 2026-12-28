// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const item = (id, name, price, more = {}) => ({ id, category: "Noodles", name_burmese: name, name_english: name, price, tags: [], is_active: true, left: null, held: false, extras: [], steps: [], ...more });
vi.mock("../../api/orderPage", () => ({
	readMenu: async () => ({
		pillow_on: true, hours: { 0: { on: true, from: "00:00", to: "23:59" } }, places: [], picks: [], popular: [], cart_extras: [], home: { banners: [] },
		items: [item("m", "Mohinga", 59, { extras: [{ id: "egg", name_burmese: "Egg", name_english: "Egg", price: 9 }] }), item("egg", "Egg", 10, { category: "Extra", left: 2 })],
	}),
	readState: async () => ({ draft: null, given: [], stamps: { per: 10, card: 0, coupons: 0 } }),
	listenOrder: () => () => {},
	readMark: async () => "mark",
	readHistory: async () => [],
	act: vi.fn(),
	uploadSlip: vi.fn(),
	pictureUrl: (n) => n,
}));
import App from "../App";

afterEach(() => {
	cleanup();
	sessionStorage.clear();
});
const lines = () => JSON.parse(sessionStorage.getItem("order:tok")).cart.map((l) => [l.menu_item_id, l.quantity, l.unit, l.extras.length]);
const start = async (over = {}) => {
	window.scrollTo = () => {};
	const mohinga = { key: "a", menu_item_id: "m", quantity: 2, note: null, unit: 59, extras: [], choices: [] };
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "cart", browse: true, cart: [mohinga], ...over }));
	render(<App token="tok" />);
	await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
	return () => document.querySelector(".xc");
};

it("an extra tapped in the cart becomes its own line and stops at what is left; the dish is untouched", async () => {
	const egg = await start();
	fireEvent.click(egg());
	expect(lines()).toEqual([["m", 2, 59, 0], ["egg", 1, 10, 0]]);
	fireEvent.click(egg());
	expect(lines()).toEqual([["m", 2, 59, 0], ["egg", 2, 10, 0]]);
	expect(egg().disabled).toBe(true);
});
it("a line the shop marked sold out is not added to: the new one is its own line", async () => {
	const old = { key: "egg:p", menu_item_id: "egg", quantity: 1, note: null, unit: 10, extras: [], choices: [] };
	const mohinga = { key: "a", menu_item_id: "m", quantity: 1, note: null, unit: 59, extras: [], choices: [] };
	const egg = await start({ cart: [mohinga, old], gone: ["egg:p"] });
	fireEvent.click(egg());
	expect(lines()).toEqual([["m", 1, 59, 0], ["egg", 1, 10, 0], ["egg", 1, 10, 0]]);
	expect(new Set(JSON.parse(sessionStorage.getItem("order:tok")).cart.map((l) => l.key)).size).toBe(3);
});
