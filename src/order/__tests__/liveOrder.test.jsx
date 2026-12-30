// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({}));
const count = (name) => server.asked.filter((a) => a === name).length;
vi.mock("../../api/orderPage", () => ({
	listenOrder: (token, onChange, onLive) => {
		Object.assign(server, { signal: onChange, live: onLive, listening: true });
		return () => (server.listening = false);
	},
	readMark: () => server.answer("mark", () => server.mark),
	readMenu: () => server.answer("menu", () => server.menu),
	readState: () => server.answer("state", () => server.state),
	readHistory: async () => [],
	act: vi.fn(),
	uploadSlip: vi.fn(),
	pictureUrl: (n) => n,
}));
import App from "../App";

const dish = { id: "m", category: "Noodles", name_burmese: "Mohinga", name_english: "Mohinga", price: 59, tags: [], is_active: true, left: null, held: false, extras: [], steps: [] };
const menu = { pillow_on: true, hours: { 0: { on: true, from: "00:00", to: "23:59" } }, places: [], picks: [], popular: [], cart_extras: [], home: { banners: [] }, items: [dish] };
const draft = (status, more) => ({
	draft: { id: "d1", source: "page", status, items: [{ menu_item_id: "m", name: "Mohinga", quantity: 1, price: 59 }], sold_out: [], fulfilment: "pickup", stage_at: "2026-12-24T12:00:00+07:00", created_at: "2026-12-24T12:00:00+07:00", ...more },
	quote: { lines: [{ unit_price: 59 }], total: 59 }, ways: [], given: [], stamps: { per: 10, card: 0, coupons: 0 },
});
const none = { draft: null, given: [], stamps: { per: 10, card: 0, coupons: 0 } };
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const kept = () => JSON.parse(sessionStorage.getItem("order-data:tok"));
const open = async () => {
	render(<App token="tok" />);
	await wait(0);
};
const refresh = async () => {
	cleanup();
	server.asked = [];
	await open();
};

beforeEach(() => {
	vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00+07:00") });
	vi.spyOn(Math, "random").mockReturnValue(0.5);
	window.scrollTo = () => {};
	Object.assign(server, { asked: [], mark: "c.1", menu, state: none, down: false, delay: 0, listening: false });
	server.answer = async (name, value) => {
		server.asked.push(name);
		if (server.delay) await new Promise((r) => setTimeout(r, server.delay));
		if (server.down) throw new Error("timeout");
		return value();
	};
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "home", browse: true, cart: [] }));
});
afterEach(() => {
	cleanup();
	sessionStorage.clear();
	vi.restoreAllMocks();
	vi.useRealTimers();
});
const waiting = async () => {
	server.state = draft("approval_wait");
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "waiting", browse: false, draftId: "d1", cart: [{ key: "a", menu_item_id: "m", quantity: 1, unit: 59, extras: [], choices: [] }] }));
	await open();
	await act(async () => server.live(true));
	await wait(0);
	server.asked = [];
};

it("a signal shows the approval at once, reading the order but not the menu", async () => {
	await waiting();
	Object.assign(server, { mark: "c.2", state: draft("pay_wait") });
	await act(async () => server.signal());
	await wait(0);
	expect(kept().state.draft.status).toBe("pay_wait");
	expect([count("state"), count("menu")]).toEqual([1, 0]);
});
it("waiting with nothing new costs one small question every 30 s", async () => {
	await waiting();
	await wait(5 * 60_000);
	expect([count("mark"), count("state"), count("menu")]).toEqual([10, 0, 0]);
});
it("a missed signal is caught by the backup check", async () => {
	await waiting();
	Object.assign(server, { mark: "c.2", state: draft("pay_wait") });
	await wait(30_000);
	expect(kept().state.draft.status).toBe("pay_wait");
});
it("without the live line it asks every 5 s instead", async () => {
	await waiting();
	await act(async () => server.live(false));
	await wait(20_000);
	expect(count("mark")).toBe(4);
});
it("slow answers never pile up: signals during a question become one more question", async () => {
	await waiting();
	server.delay = 10_000;
	await act(async () => { for (let i = 0; i < 5; i++) server.signal(); });
	await wait(9_000);
	expect(count("mark")).toBe(1);
	await wait(2_000);
	expect(count("mark")).toBe(2);
});
it("a check that fails is asked again after 1, 2, 4, then 8 s", async () => {
	await waiting();
	server.down = true;
	await act(async () => server.signal());
	const at = [];
	for (const s of [1000, 2000, 4000, 8000]) {
		await wait(s);
		at.push(count("mark"));
	}
	expect(at).toEqual([2, 3, 4, 5]);
});
it("listens only while an order waits on the shop", async () => {
	await open();
	expect(server.listening).toBe(false);
	cleanup();
	await waiting();
	expect(server.listening).toBe(true);
	cleanup();
	expect(server.listening).toBe(false);
});

it("a refresh while the database is down shows the last menu, then the fresh one by itself", async () => {
	await open();
	expect(kept().menu.items).toHaveLength(1);
	server.down = true;
	await refresh();
	expect(document.querySelector(".pload")).toBeNull();
	expect(document.querySelector(".nav")).toBeTruthy();
	Object.assign(server, { down: false, menu: { ...menu, items: [dish, { ...dish, id: "n" }] } });
	await wait(1_000);
	expect(kept().menu.items).toHaveLength(2);
});
it("a first open while it is down keeps trying quietly, then says so; Try again starts over", async () => {
	server.down = true;
	await open();
	await wait(14_900);
	expect(document.querySelector(".pload")).toBeTruthy();
	await wait(200);
	expect(count("menu")).toBe(5);
	const again = screen.getByRole("button", { name: /Try again|ပြန်ကြိုးစားမယ်/ });
	server.down = false;
	fireEvent.click(again);
	await wait(0);
	expect(document.querySelector(".nav")).toBeTruthy();
});
it("only the part that failed is read again", async () => {
	const { answer } = server;
	let fails = 2;
	server.answer = (name, value) => (name === "state" && fails-- > 0 ? (server.asked.push(name), Promise.reject(new Error("timeout"))) : answer(name, value));
	await open();
	await wait(3_000);
	expect([count("menu"), count("state")]).toEqual([1, 3]);
	expect(document.querySelector(".nav")).toBeTruthy();
});
it("a refresh on the cart reads the menu once", async () => {
	sessionStorage.setItem("order:tok", JSON.stringify({ screen: "cart", browse: true, cart: [{ key: "a", menu_item_id: "m", quantity: 1, unit: 59, extras: [], choices: [] }] }));
	await open();
	server.delay = 2000;
	await refresh();
	await wait(2_000);
	expect(count("menu")).toBe(1);
});
it("an expired link says so even with a saved menu, and forgets it", async () => {
	await open();
	server.menu = null;
	await refresh();
	expect(kept()).toBeNull();
});
it("a saved copy older than an hour is not shown", async () => {
	await open();
	vi.setSystemTime(new Date("2026-12-24T13:01:00+07:00"));
	server.down = true;
	await refresh();
	expect(document.querySelector(".pload")).toBeTruthy();
});

// Pillow's button opens a fresh link: the cart comes back with what ran out crossed out (Damian, 2026-12-30).
it("an order sent back is crossed out on a link never opened before", async () => {
	sessionStorage.clear();
	server.menu = { ...menu, items: [{ ...dish, is_active: false }] };
	server.state = draft("collecting", { stock_done: false, sold_out: [0], messenger_name: "Moe" });
	await open();
	expect(document.querySelectorAll(".line.gone").length).toBe(1);
	expect(document.querySelector(".gonebox").textContent).toMatch(/Mohinga/);
	expect(document.querySelector(".cta").disabled).toBe(true);
});
