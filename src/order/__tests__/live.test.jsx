// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

const placed = { id: "d1", source: "page", status: "placed", fulfilment: "delivery", address: "Lumpini, B", items: [], sold_out: [], order_number: "ORD-9", track_token: "tok-9" };
const old = { id: "h1", at: "2026-12-24T12:08", order_number: "ORD-9", fulfilment: "delivery", total: 99, lines: [], track_token: "tok-9" };
vi.mock("../../api/orderPage", () => ({
	readMenu: async () => ({ pillow_on: true, hours: { open: "00:00", close: "23:59" }, closed_days: [], items: [], picks: [], popular: [], cart_extras: [], home: { banners: [] } }),
	readState: async () => ({ draft: placed, quote: { lines: [], subtotal: 99, total: 119, delivery_fee: 20 }, stamps: { per: 10, card: 1, coupons: 0 }, given: [] }),
	listenOrder: () => () => {},
	readMark: async () => "mark",
	readHistory: async () => [old],
	act: vi.fn(),
	uploadSlip: vi.fn(),
	pictureUrl: (n) => n,
}));
vi.mock("../../api/track", () => ({
	fetchStatus: async () => ({ data: { state: "open", order_number: "ORD-9", order_type: "delivery", status: "pending", provider: "in_house", payment_status: "paid", payment_method: "promptpay", subtotal: 99, total_amount: 119, created_at: new Date().toISOString(), lines: [], kitchen: [] }, error: null }),
	proofUrl: (p) => p,
}));
import App from "../App";

// A Thursday at noon in Bangkok: after hours the app opens on the closed screen.
beforeAll(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00:00+07:00") }));
afterAll(() => vi.useRealTimers());

afterEach(() => {
	cleanup();
	sessionStorage.clear();
	localStorage.clear();
});

const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
const start = async (local) => {
	window.scrollTo = () => {};
	sessionStorage.setItem("order:tok", JSON.stringify(local));
	render(<App token="tok" />);
	await flush();
};

// Damian, 2026-12-24: the last screen's button opens the order inside the app, not a new page.
it("Track on the last screen opens the order in the app; the finished order's cart is gone", async () => {
	await start({ screen: "waiting", draftId: "d1", requestSent: true, cart: [{ key: "a", menu_item_id: "a", quantity: 1, unit: 99, extras: [], choices: [] }] });
	fireEvent.click(document.querySelector(".track"));
	await flush();
	expect(document.querySelector(".ostat .hero")).toBeTruthy();
	expect(screen.getAllByText("ORD-9").length).toBeGreaterThan(0);
	expect(JSON.parse(sessionStorage.getItem("order:tok"))).toMatchObject({ screen: "live", cart: [], draftId: null, live: { token: "tok-9", from: "home" } });
});
it("a second cart filled while waiting is kept", async () => {
	const cart = [{ key: "a", menu_item_id: "a", quantity: 1, unit: 99, extras: [], choices: [] }];
	await start({ screen: "waiting", draftId: "d1", requestSent: true, second: true, cart });
	fireEvent.click(document.querySelector(".track"));
	expect(JSON.parse(sessionStorage.getItem("order:tok"))).toMatchObject({ screen: "live", cart });
});
it("from My orders, Back returns to My orders", async () => {
	await start({ screen: "orders" });
	fireEvent.click(document.querySelector(".on .again"));
	await flush();
	expect(document.querySelector(".ostat .hero")).toBeTruthy();
	fireEvent.click(document.querySelector(".nav .nbtn"));
	await flush();
	expect(document.querySelector(".past .on")).toBeTruthy();
});
