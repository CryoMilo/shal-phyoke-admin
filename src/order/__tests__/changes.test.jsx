// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const dish = { id: "m", category: "Noodles", name_burmese: "Mohinga", name_english: "Mohinga", price: 59, tags: [], is_active: true, left: null, held: false, extras: [], steps: [] };
const server = vi.hoisted(() => ({ mark: "a", picks: [], given: [], readMenu: 0, fail: false }));
vi.mock("../../api/orderPage", () => ({
	listenOrder: () => () => {},
	readMark: async () => {
		if (server.fail) throw new Error("offline");
		return server.mark;
	},
	readMenu: async () => {
		server.readMenu += 1;
		return { pillow_on: true, hours: { 0: { on: true, from: "00:00", to: "23:59" } }, places: [], picks: server.picks, popular: [], cart_extras: [], home: { banners: [] }, items: [dish] };
	},
	readState: async () => ({ draft: null, given: server.given, stamps: { per: 10, card: 0, coupons: 0 } }),
	readHistory: async () => [],
	act: vi.fn(),
	uploadSlip: vi.fn(),
	pictureUrl: (n) => n,
}));
import App from "../App";

const cart = [{ key: "a", menu_item_id: "m", quantity: 2, note: null, unit: 59, extras: [], choices: [] }];
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const show = (state) => {
	Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
	return act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(0); });
};
const merged = () => Object.assign(server, { mark: "b", picks: ["m"], given: [{ id: "g1", amount: 50 }] });
const picksCard = () => [...document.querySelectorAll(".cat")].some((c) => c.textContent.includes("သင် မှာနေကျ") || c.textContent.includes("Your Picks"));
const couponBadge = () => document.querySelector(".nav .nbtn b")?.textContent;

beforeEach(async () => {
	vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00+07:00") });
	Object.assign(server, { mark: "a", picks: [], given: [], readMenu: 0, fail: false });
	window.scrollTo = () => {};
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "home", browse: true, cart }));
	render(<App token="tok" />);
	await wait(0);
});
afterEach(async () => {
	await show("visible");
	cleanup();
	sessionStorage.clear();
	vi.useRealTimers();
});

it("a merge shows Your Picks and the coupons on an open Home within 30 s, and keeps the cart", async () => {
	expect([picksCard(), couponBadge()]).toEqual([false, undefined]);
	merged();
	await wait(30_000);
	expect([picksCard(), couponBadge()]).toEqual([true, "1"]);
	expect(JSON.parse(sessionStorage.getItem("order:tok"))).toMatchObject({ screen: "home", cart });
});
it("nothing changed: the menu is not read again", async () => {
	await wait(60_000);
	expect(server.readMenu).toBe(1);
});
it("off the screen it does not ask; coming back asks at once", async () => {
	await show("hidden");
	merged();
	await wait(60_000);
	expect(picksCard()).toBe(false);
	await show("visible");
	expect(picksCard()).toBe(true);
});
it("a failed check is tried again soon", async () => {
	server.fail = true;
	merged();
	await wait(30_500);
	expect(picksCard()).toBe(false);
	server.fail = false;
	await wait(3_000);
	expect(picksCard()).toBe(true);
});
it("the top bar gets its shadow only once the page has moved", async () => {
	const scroll = (y) => act(async () => { window.scrollY = y; window.dispatchEvent(new Event("scroll")); });
	expect(document.querySelector(".app").className).toBe("app");
	await scroll(80);
	expect(document.querySelector(".app").className).toBe("app shade-nav");
	await scroll(0);
	expect(document.querySelector(".app").className).toBe("app");
});
