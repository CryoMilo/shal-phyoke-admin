import { describe, expect, it } from "vitest";
import { dropOne, pausedNow, reopenAt, savedNear, payLeft, restoresCart, soldOutMarks, catOf, startPicks, overStock, watches, remindIn, addCap, catTitle, categories, cartLine, holdLine, isOpen, partOf, screenFor, sheetState, ticketRows, visibleItems, dishName, newStamps } from "../logic";

const menu = (over = {}) => ({ hours: null, pillow_on: true, places: [], popular: [], items: [], ...over });
const page = (status, over = {}) => ({ draft: { id: "d1", source: "page", status, fulfilment: null, ...over } });
const MON_NOON = new Date("2026-12-21T05:00:00Z"); // 12:00 Bangkok, Monday
const SUN_NOON = new Date("2026-12-20T05:00:00Z");

describe("screenFor", () => {
	const local = { screen: "home", draftId: "d1", requestSent: false, browse: false };
	it("an expired link reads nothing", () => expect(screenFor(null, null, local, MON_NOON)).toBe("expired"));
	it("closed outside hours, unless browsing", () => {
		expect(screenFor({}, menu(), local, SUN_NOON)).toBe("closed");
		expect(screenFor({}, menu(), { ...local, browse: true, screen: "category" }, SUN_NOON)).toBe("category");
	});
	it("closed on a closed day, until the shop opens again", () => {
		const shut = menu({ closed: { from: "2026-12-21", reopen: "2026-12-22" } });
		expect(screenFor({}, shut, local, MON_NOON)).toBe("closed");
		expect(screenFor({}, shut, local, new Date("2026-12-22T05:00:00Z"))).toBe("home");
	});
	it("an order in progress carries on even after hours", () => expect(screenFor(page("pay_wait"), menu(), local, SUN_NOON)).toBe("pay"));
	it("an ongoing order opens even when the shop is closed", () => expect(screenFor({}, menu(), { ...local, screen: "live" }, SUN_NOON)).toBe("live"));
	it("and while a second order waits for approval", () => expect(screenFor(page("approval_wait"), menu(), { ...local, browse: true, screen: "live" }, MON_NOON)).toBe("live"));
	it("but a payment still comes first", () => expect(screenFor(page("pay_wait"), menu(), { ...local, screen: "live" }, MON_NOON)).toBe("pay"));
	it("in chat after a 409", () => expect(screenFor({}, menu(), { ...local, error: "in_chat" }, MON_NOON)).toBe("in_chat"));
	it("follows the draft's step", () => {
		expect(screenFor(page("stock_wait", { fulfilment: "pickup" }), menu(), local, MON_NOON)).toBe("waiting");
		expect(screenFor(page("stock_wait"), menu(), { ...local, screen: "place" }, MON_NOON)).toBe("place");
		expect(screenFor(page("fee_wait", { fulfilment: "delivery" }), menu(), local, MON_NOON)).toBe("waiting");
		expect(screenFor(page("pay_wait"), menu(), local, MON_NOON)).toBe("pay");
		expect(screenFor(page("slip_wait"), menu(), local, MON_NOON)).toBe("request");
		expect(screenFor(page("slip_wait"), menu(), { ...local, requestSent: true }, MON_NOON)).toBe("confirming");
		expect(screenFor(page("collecting"), menu(), { ...local, screen: "cart" }, MON_NOON)).toBe("cart");
	});
	it("placed and handover only for this visit's order", () => {
		expect(screenFor(page("placed"), menu(), { ...local, requestSent: true }, MON_NOON)).toBe("placed");
		expect(screenFor(page("placed"), menu(), local, MON_NOON)).toBe("request");
		expect(screenFor(page("handover"), menu(), local, MON_NOON)).toBe("in_chat");
		expect(screenFor(page("placed"), menu(), { ...local, draftId: null }, MON_NOON)).toBe("home");
	});
	it("a chat draft is not the page's", () => expect(screenFor({ draft: { id: "c", source: "chat", status: "fee_wait" } }, menu(), local, MON_NOON)).toBe("home"));
});

describe("day and night", () => {
	it("night from 18:00", () => {
		expect(partOf("17:59")).toBe("day");
		expect(partOf("18:00")).toBe("night");
	});
	it("hides a dish tagged only for the other part", () => {
		const items = [{ id: "a", tags: ["night"] }, { id: "b", tags: [] }, { id: "c", tags: ["day", "night"] }];
		expect(visibleItems({ items }, "day").map((i) => i.id)).toEqual(["b", "c"]);
	});
	it("opens by Pillow's hours", () => {
		expect(isOpen(menu(), MON_NOON)).toBe(true);
		expect(isOpen(menu(), SUN_NOON)).toBe(false);
		expect(isOpen(menu({ pillow_on: false }), MON_NOON)).toBe(false);
	});
});

describe("categories", () => {
	it("translates the English names; home adds Menu များ", () => {
		expect(catTitle("Rice", "my")).toBe("ထမင်း");
		expect(catTitle("Noodles", "en")).toBe("Noodles");
		expect(catTitle("Comfort", "my")).toBe("ထမင်း");
		expect(catTitle("Dessert", "my")).toBe("Dessert");
	});
	it("orders them", () => {
		expect(categories([{ category: "Drink" }, { category: "Rice" }, { category: "Salad" }, { category: "Rice" }])).toEqual(["Rice", "Salad", "Drink"]);
	});
	it("English dish names fall back to Burmese", () => {
		expect(dishName({ name_burmese: "မုန့်", name_english: null }, "en")).toBe("မုန့်");
		expect(dishName({ name_burmese: "မုန့်", name_english: "Mohinga" }, "en")).toBe("Mohinga");
		expect(dishName({ name_burmese: "မုန့်", name_english: "Mohinga" }, "my")).toBe("မုန့်");
	});
});

describe("dish sheet", () => {
	const plate = {
		id: "plate", price: 99, extras: [{ id: "egg", price: 10 }],
		steps: [
			{ id: "s1", label: "Choose your curry", min: 1, max: 1, options: [{ id: "chicken", price: 0 }, { id: "pork", price: 0 }] },
			{ id: "s2", label: "4 sides", min: 0, max: 4, options: [{ id: "a", price: 0, default: true }] },
		],
	};
	it("names the step still missing", () => expect(sheetState(plate, { steps: {}, extras: [], qty: 1 }).missing).toBe("s1"));
	it("prices extras and quantity", () => expect(sheetState(plate, { steps: { s1: ["chicken"] }, extras: ["egg"], qty: 2 })).toEqual({ missing: null, price: 218 }));
	it("caps by what is left", () => {
		const cart = [{ menu_item_id: "x", quantity: 1 }];
		expect(addCap({ id: "x", left: 3 }, cart)).toBe(2);
		expect(addCap({ id: "x", left: null }, cart)).toBe(Infinity);
		expect(addCap({ id: "x", left: 3, held: true }, cart)).toBe(0);
		expect(addCap({ id: "x", left: null, is_active: false }, [])).toBe(0);
	});
	it("those inside other dishes use up what's left too", () => {
		const cart = [{ menu_item_id: "m", quantity: 2, extras: [{ menu_item_id: "x", quantity: 1 }], choices: [{ step_id: "s", menu_item_id: "y" }] }];
		expect(addCap({ id: "x", left: 3 }, cart)).toBe(1);
		expect(addCap({ id: "y", left: 2 }, cart)).toBe(0);
	});
	it("turns picks into a POS line", () => {
		expect(cartLine(plate, { steps: { s1: ["chicken"], s2: ["a"] }, extras: ["egg"], qty: 2, note: " less spicy " })).toMatchObject({
			menu_item_id: "plate", quantity: 2, note: "less spicy", unit: 109,
			extras: [{ menu_item_id: "egg", quantity: 1 }],
			choices: [{ step_id: "s1", menu_item_id: "chicken" }, { step_id: "s2", menu_item_id: "a" }],
		});
	});
});

describe("ticket", () => {
	const quote = { subtotal: 238, discount: 0, delivery_fee: 20, total: 258, lines: [
		{ quantity: 1, name_burmese: "ဖက်တီးထမင်း", line_total: 109, note: "အစပ်လျှော့ပေးပါ", extras: [{ name_burmese: "ကြက်ပေါင်လုံးကြော်" }, { name_burmese: "ကြက်ဥကြော်" }] },
		{ quantity: 1, name_burmese: "Shal Phyoke မုန့်ဟင်းခါး", line_total: 129, note: null, extras: [{ name_burmese: "ပဲကြော်" }] },
	] };
	it("draws the delivery ticket like print-bridge", () => {
		const t = ticketRows({ quote, draft: { fulfilment: "delivery", phone: "081-xxx-4421", address: "Lumpini Place A, Room 1204", pay: "promptpay" } });
		expect(t.head).toEqual([["Order No:", "after payment"], ["Table:", "Delivery"], ["Phone:", "081-xxx-4421"]]);
		expect(t.address).toBe("Address: Lumpini Place A, Room 1204");
		expect(t.items[0]).toEqual({ qty: 1, name: "ဖက်တီးထမင်း", total: "109", extras: "+ ကြက်ပေါင်လုံးကြော်, ကြက်ဥကြော်", note: "> အစပ်လျှော့ပေးပါ" });
		expect(t.totals).toEqual([["Subtotal", "238"], ["Delivery fee", "+20"], ["TOTAL", "258"], ["Payment", "PromptPay"]]);
		expect(t.footer).toBe("Delivery");
	});
	it("pickup at the shop has no fee and a coupon is a discount", () => {
		const t = ticketRows({ quote: { ...quote, delivery_fee: 0, discount: 69, total: 169 }, draft: { fulfilment: "pickup", pay: "cod" } });
		expect(t.totals).toEqual([["Subtotal", "238"], ["Discount", "-69"], ["TOTAL", "169"], ["Payment", "At the shop"]]);
		expect(t.footer).toBe("Pickup");
		expect(t.head[1]).toEqual(["Table:", "Pickup"]);
	});
	it("a placed order shows its real order number (Damian, 2026-12-22)", () => {
		expect(ticketRows({ quote, draft: { fulfilment: "pickup", order_number: "ORD-20261222-002" } }).head[0]).toEqual(["Order No:", "ORD-20261222-002"]);
		expect(ticketRows({ quote, draft: { fulfilment: "pickup" } }).head[0]).toEqual(["Order No:", "after payment"]);
	});
});

describe("hold line", () => {
	it("says until when, in Bangkok time", () => {
		const s = { draft: { held: [{ name: "ဖက်တီးထမင်း", qty: 3, until: "2026-12-21T07:35:00Z" }] } };
		expect(holdLine(s, new Date("2026-12-21T07:31:00Z"), "my")).toBe("ဖက်တီးထမင်း ၃ ပွဲကို 14:35 အထိ ချန်ထားပေးပါတယ်");
		expect(holdLine(s, new Date("2026-12-21T07:31:00Z"), "en")).toBe("We're keeping 3 ဖက်တီးထမင်း for you until 14:35");
		expect(holdLine(s, new Date("2026-12-21T07:36:00Z"), "my")).toBe(null);
		expect(holdLine({ draft: { held: [] } }, new Date(), "my")).toBe(null);
	});
});

describe("stamps", () => {
	it("the stamps this order pressed in, on the card as it is now", () => {
		expect(newStamps({ card: 5 }, 258 - 20)).toBe(2);
		expect(newStamps({ card: 1 }, 380)).toBe(1); // the card filled and started over
		expect(newStamps({ card: 4 }, 90)).toBe(0);
	});
});

describe("remindIn", () => {
	const now = new Date("2026-12-21T10:10:00Z");
	it("counts down from 3 minutes after the slip", () => expect(remindIn({ slip_at: "2026-12-21T10:08:30Z" }, now)).toBe(90));
	it("0 once due, also 3 minutes after the last reminder", () => {
		expect(remindIn({ slip_at: "2026-12-21T10:00:00Z" }, now)).toBe(0);
		expect(remindIn({ slip_at: "2026-12-21T10:00:00Z", reminded_at: "2026-12-21T10:09:00Z" }, now)).toBe(120);
	});
	it("waiting for approval counts from the start of the wait, as Pillow does (Damian, 2026-12-22)", () => {
		expect(remindIn({ status: "approval_wait", stage_at: "2026-12-21T10:08:00Z" }, now)).toBe(60);
		expect(remindIn({ status: "approval_wait", stage_at: "2026-12-21T10:05:00Z" }, now)).toBe(0);
	});
});
describe("screenFor while the payment is checked", () => {
	const state = { draft: { id: "d", source: "page", status: "slip_wait" } };
	const menu = { items: [], pillow_on: true };
	it("the customer can step out to the menu and back", () => {
		expect(screenFor(state, menu, { requestSent: true, screen: "home" })).toBe("confirming");
		expect(screenFor(state, menu, { requestSent: true, screen: "home", browse: true })).toBe("home");
	});
});

describe("screenFor on Pay", () => {
	const state = { draft: { id: "d", source: "page", status: "pay_wait" } };
	const menu = { items: [], pillow_on: true };
	it("an approved order is locked: always Pay, no way back to the cart (2026-12-22)", () => {
		expect(screenFor(state, menu, { screen: "cart", edit: true })).toBe("pay");
		expect(screenFor(state, menu, { screen: "place" })).toBe("pay");
	});
	it("minutes left to pay: 30 from approval, rounded up", () => {
		const at = "2026-12-22T07:00:00Z";
		expect(payLeft({ stage_at: at }, new Date("2026-12-22T07:01:30Z"))).toBe(29);
		expect(payLeft({ stage_at: at }, new Date("2026-12-22T07:31:00Z"))).toBe(0);
	});
});

describe("screenFor: one request (2026-12-22)", () => {
	const menu = { items: [], pillow_on: true };
	const noon = new Date("2026-12-21T12:00:00+07:00");
	const st = (status, extra = {}) => ({ draft: { id: "d1", source: "page", status, ...extra } });
	it("a sent request waits once; the customer may browse and fill a second cart", () => {
		expect(screenFor(st("approval_wait"), menu, { screen: "place", draftId: "d1" }, noon)).toBe("waiting");
		expect(screenFor(st("slip_wait", { notes: "No chilli" }), menu, { screen: "pay", draftId: "d1" }, noon)).toBe("confirming");
		expect(screenFor(st("approval_wait"), menu, { screen: "cart", browse: true, draftId: "d1" }, noon)).toBe("cart");
	});
	it("a placed request is locked: the waiting screen only offers a special request, sent once (Damian, 2026-12-22)", () => {
		expect(screenFor(st("approval_wait"), menu, { screen: "request", draftId: "d1" }, noon)).toBe("request");
		expect(screenFor(st("approval_wait"), menu, { screen: "request", draftId: "d1", requestSent: true }, noon)).toBe("waiting");
		expect(screenFor(st("approval_wait"), menu, { screen: "place", draftId: "d1" }, noon)).toBe("waiting");
		expect(screenFor(st("slip_wait", { notes: "No chilli" }), menu, { screen: "pay", draftId: "d1" }, noon)).toBe("confirming");
	});
	it("the visit's own expired order shows the lapsed screen", () => {
		expect(screenFor(st("expired"), menu, { screen: "pay", draftId: "d1" }, noon)).toBe("lapsed");
	});
	it("a cancel the customer made goes back to the menu, not the Cancelled screen", () => {
		expect(screenFor(st("cancelled", { cancelled_by: "customer" }), menu, { screen: "home", draftId: "d1" }, noon)).toBe("home");
	});
	it("watches while waiting for approval or payment", () => {
		expect(watches("pay", { draft: { status: "pay_wait" } })).toBe(true);
		expect(watches("home", { draft: { status: "approval_wait" } })).toBe(true);
	});
});

describe("screenFor: a second order and a cancel", () => {
	const menu = { items: [], pillow_on: true };
	const noon = new Date("2026-12-21T12:00:00+07:00");
	it("while the first waits for approval, the visit may open its cart to fill a second order", () => {
		const state = { draft: { id: "d1", source: "page", status: "slip_wait" } };
		expect(screenFor(state, menu, { screen: "cart", browse: true, requestSent: true, draftId: "d1" }, noon)).toBe("cart");
		expect(screenFor(state, menu, { screen: "cart", browse: false, requestSent: true, draftId: "d1" }, noon)).toBe("confirming");
	});
	it("the visit's own order cancelled by the shop shows the Cancelled screen", () => {
		const state = { draft: { id: "d1", source: "page", status: "cancelled", cancelled: true, cancel_reason: "Out of noodles" } };
		expect(screenFor(state, menu, { screen: "confirming", draftId: "d1", requestSent: true }, noon)).toBe("cancelled");
	});
});

describe("watches", () => {
	it("keeps reading while the cart waits on the 2-order cap, so it unlocks by itself", () => {
		expect(watches("cart", { block: "two_open", draft: null })).toBe(true);
		expect(watches("cart", { block: null, draft: null })).toBe(false);
		expect(watches("confirming", { block: null, draft: null })).toBe(true);
		expect(watches("home", { block: null, draft: { status: "slip_wait" } })).toBe(true);
	});
});

describe("overStock", () => {
	it("only a real over-stock count locks the cart, not one cleared by a remove or a quantity change", () => {
		expect(overStock({})).toBe(false);
		expect(overStock({ a: undefined })).toBe(false);
		expect(overStock({ a: undefined, b: 2 })).toBe(true);
	});
});

describe("combos", () => {
	it("have their own category, first, like the POS, whatever category they are filed under", () => {
		expect(catOf({ category: "Noodles", is_combo: true })).toBe("Combos");
		expect(catOf({ category: "Noodles", is_combo: false })).toBe("Noodles");
		expect(categories([{ category: "Rice" }, { category: "Noodles", is_combo: true }, { category: "Noodles" }])).toEqual(["Combos", "Rice", "Noodles"]);
		expect(catTitle("Combos", "en")).toBe("Combos");
		expect(catTitle("Combos", "my")).toBe("Set Menu များ");
	});
	it("start with their fixed dishes and defaults picked, so nothing has to be stepped through", () => {
		const item = {
			steps: [
				{ id: "s1", max: 1, options: [{ id: "noodle", default: false }] },
				{ id: "s2", max: 1, options: [{ id: "a", default: false }, { id: "b", default: true }] },
				{ id: "s3", max: 2, options: [{ id: "c", default: true, available: false }, { id: "d" }] },
			],
		};
		expect(startPicks(item)).toEqual({ s1: ["noodle"], s2: ["b"], s3: [] });
	});
});

// Damian, 2026-12-22: the only line in the cart was sold out and could not be removed.
describe("restoresCart", () => {
	const d = { id: "d1", status: "collecting" };
	it("a new visit fills the empty cart from the saved order", () => expect(restoresCart(d, { cart: [], draftId: null })).toBe(true));
	it("a cart the customer emptied stays empty", () => expect(restoresCart(d, { cart: [], draftId: "d1" })).toBe(false));
	it("never over a cart that has lines", () => expect(restoresCart(d, { cart: [{ key: "a" }], draftId: null })).toBe(false));
	it("only while the order can still change", () => expect(restoresCart({ ...d, status: "slip_wait" }, { cart: [], draftId: null })).toBe(false));
});

describe("soldOutMarks", () => {
	const d = { id: "d1", status: "collecting", stock_done: false, sold_out: [0], items: [{ menu_item_id: "a" }, { menu_item_id: "b" }] };
	const cart = [{ key: "a:1", menu_item_id: "a" }, { key: "b:1", menu_item_id: "b" }];
	it("marks the sold-out lines once", () => expect(soldOutMarks(d, { cart, goneSig: null })).toEqual({ gone: ["a:1"], goneSig: expect.any(String) }));
	it("a removal does not shift the mark to the next line", () => {
		const { goneSig } = soldOutMarks(d, { cart, goneSig: null });
		expect(soldOutMarks(d, { cart: [{ key: "b:1" }], goneSig })).toBeNull();
	});
	const sent = [{ key: "a:r0", menu_item_id: "a" }, { key: "b:r1", menu_item_id: "b" }];
	it("a fresh visit gets the sent cart back with its marks", () =>
		expect(soldOutMarks(d, { cart: [], goneSig: null }, sent)).toEqual({ cart: sent, gone: ["a:r0"], goneSig: expect.any(String) }));
	it("a second cart filled meanwhile stays, after the order sent back, and is not marked", () => {
		const second = [{ key: "c:1", menu_item_id: "c" }];
		expect(soldOutMarks(d, { cart: second, goneSig: null }, sent)).toEqual({ cart: [...sent, ...second], gone: ["a:r0"], goneSig: expect.any(String) });
	});
	it("nothing while the shop has not said", () => expect(soldOutMarks({ ...d, stock_done: null }, { cart, goneSig: null })).toBeNull());
});

describe("saved place", () => {
	const places = [{ place: "Lumpini", fee: 20, buildings: ["A", "B"] }, { place: "Rich Park", fee: 20 }];
	it("matches one of our places with its building, so the set fee holds", () => {
		expect(savedNear(places, "Lumpini, B")).toEqual({ place: places[0], building: "B" });
		expect(savedNear(places, "Rich Park")).toEqual({ place: places[1], building: null });
	});
	it("anything else is a typed address", () => {
		expect(savedNear(places, "Lumpini")).toBeNull();
		expect(savedNear(places, "Soi 5, house 12")).toBeNull();
	});
});

describe("dropOne (menu row minus)", () => {
	const a = { menu_item_id: "a", quantity: 2 };
	const b = { menu_item_id: "b", quantity: 1 };
	const a2 = { menu_item_id: "a", quantity: 1, note: "x" };
	it("takes one off the dish's newest line", () => expect(dropOne([a, b], "a")).toEqual([{ menu_item_id: "a", quantity: 1 }, b]));
	it("removes a line that reaches zero, newest first", () => expect(dropOne([a, b, a2], "a")).toEqual([a, b]));
	it("leaves the cart alone for a dish not in it", () => expect(dropOne([b], "a")).toEqual([b]));
});

describe("paused app orders", () => {
	const local = { screen: "home", draftId: null, requestSent: false, browse: false };
	const paused = (until) => ({ ...menu(), pause: { until } });
	it("shows the paused screen while open, unless browsing; an order in progress carries on", () => {
		expect(screenFor({}, paused(null), local, MON_NOON)).toBe("paused");
		expect(screenFor({}, paused(null), { ...local, browse: true, screen: "category" }, MON_NOON)).toBe("category");
		expect(screenFor(page("pay_wait"), paused(null), local, MON_NOON)).toBe("pay");
		expect(screenFor({}, paused(new Date(MON_NOON.getTime() - 60_000).toISOString()), local, MON_NOON)).toBe("home");
	});
	it("closed beats paused; the reopening time reads like the clock on the wall", () => {
		expect(screenFor({}, paused(null), local, SUN_NOON)).toBe("closed");
		expect(pausedNow({ pause: { until: null } })).toBe(true);
		expect(reopenAt({ until: "2026-12-23T07:42:00Z" })).toBe("2:42");
		expect(reopenAt({ until: null })).toBe(null);
	});
});
