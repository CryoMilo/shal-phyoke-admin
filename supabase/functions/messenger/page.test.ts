import { describe, expect, it } from "vitest";
import { sentName, keepsMatches, customerName, nearbyAddress, pausedNow, approvable, batchShort, cartBlock, clockActions, keptLinks, editingOrder, sourceNeeds, takingOrders, remindDue, slipType, switchedOff, asks, buttonPlan, customerPlan, requestPing, matchOpen, samePlace, newToken, notesText, overCount, pageStatus, toItems, type MenuItem, type Source } from "./page.ts";

const menu: MenuItem[] = [
	{ id: "mohinga", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 59, is_active: true, extras: [{ id: "egg", name_burmese: "ကြက်ဥ", price: 10 }, { id: "topping", name_burmese: "အီကြာကွေး", price: 10 }], steps: [] },
	{ id: "pal", name_burmese: "ပဲအီကြာ", name_english: null, price: 40, is_active: true, requires_stock_check: true, extras: [], steps: [] },
	{
		id: "plate", name_burmese: "ဖက်တီးထမင်း", name_english: "Rice plate", price: 99, is_active: true, extras: [],
		steps: [{ id: "curry", label: "Curry", min: 1, max: 1, options: [{ id: "chicken", name_burmese: "ကြက်", price: 0 }, { id: "pork", name_burmese: "ဝက်", price: 0, available: false }] }],
	},
	{ id: "off", name_burmese: "ပိတ်", name_english: null, price: 10, is_active: false, extras: [], steps: [] },
];
const S = (uses: number): Source => ({ kind: "shared", source_id: "ek", uses, name: "Ei Kyar Kway" });
const sources: Record<string, Source[]> = { pal: [S(2)], topping: [S(1)] };

describe("toItems", () => {
	it("keeps the POS line shape", () => {
		const [it0] = toItems([{ menu_item_id: "mohinga", quantity: 2, note: " less spicy ", extras: [{ menu_item_id: "egg", quantity: 1 }] }], menu);
		expect(it0).toMatchObject({ menu_item_id: "mohinga", quantity: 2, note: "less spicy", extras: [{ menu_item_id: "egg", quantity: 1 }], price: 69 });
	});
	it("rejects a missing combo step", () => {
		expect(() => toItems([{ menu_item_id: "plate", quantity: 1 }], menu)).toThrow(expect.objectContaining({ code: "bad_line", index: 0 }));
	});
	it("rejects a sold-out pick, an inactive dish, a bad quantity", () => {
		expect(() => toItems([{ menu_item_id: "plate", quantity: 1, choices: [{ step_id: "curry", menu_item_id: "pork" }] }], menu)).toThrow();
		expect(() => toItems([{ menu_item_id: "off", quantity: 1 }], menu)).toThrow();
		expect(() => toItems([{ menu_item_id: "mohinga", quantity: 0 }], menu)).toThrow();
		expect(() => toItems([], menu)).toThrow(expect.objectContaining({ code: "empty" }));
	});
	it("takes a valid combo", () => {
		const [it0] = toItems([{ menu_item_id: "plate", quantity: 1, choices: [{ step_id: "curry", menu_item_id: "chicken" }] }], menu);
		expect(it0.choices).toEqual([{ step_id: "curry", menu_item_id: "chicken" }]);
	});
});

describe("switchedOff", () => {
	const row = (id: string, more = {}) => ({ id, name_burmese: id, is_active: true, archived_at: null, menu_item_shared_items: [], ...more });
	const items = toItems([
		{ menu_item_id: "mohinga", quantity: 2, extras: [{ menu_item_id: "egg", quantity: 1 }] },
		{ menu_item_id: "plate", quantity: 1, choices: [{ step_id: "curry", menu_item_id: "chicken" }] },
		{ menu_item_id: "pal", quantity: 3 },
	], menu);
	const all = ["mohinga", "egg", "plate", "chicken", "pal"];
	const rows = (off: string, how: object) => all.map((id) => row(id, id === off ? how : {}));
	it("finds nothing while every dish is on", () => {
		expect(switchedOff(items, rows("", {}))).toEqual({ lines: [], dishes: [] });
	});
	it("finds the line of a dish, an extra or a set's pick that is off", () => {
		expect(switchedOff(items, rows("pal", { is_active: false }))).toEqual({ lines: [2], dishes: [{ name: "pal", need: 3, left: 0, off: true }] });
		expect(switchedOff(items, rows("egg", { is_active: null }))).toEqual({ lines: [0], dishes: [{ name: "egg", need: 2, left: 0, off: true }] });
		expect(switchedOff(items, rows("chicken", { archived_at: "2026-12-29" })).lines).toEqual([1]);
	});
	it("counts a dish whose shared item is switched off, as the menu does", () => {
		expect(switchedOff(items, rows("pal", { menu_item_shared_items: [{ shared_items: { in_stock: true } }, { shared_items: { in_stock: false } }] })).lines).toEqual([2]);
	});
	it("counts a dish deleted meanwhile, by the name on the order", () => {
		expect(switchedOff(items, rows("", {}).filter((r) => r.id !== "pal")).dishes).toEqual([{ name: "ပဲအီကြာ", need: 3, left: 0, off: true }]);
	});
});

describe("stock asks", () => {
	const items = toItems([
		{ menu_item_id: "pal", quantity: 2 },
		{ menu_item_id: "mohinga", quantity: 2, extras: [{ menu_item_id: "topping", quantity: 1 }] },
	], menu);
	it("groups dishes by shared item", () => {
		expect(asks(items, sources, [])).toEqual([
			{ kind: "shared", source_id: "ek", name: "Ei Kyar Kway", need: 6, parts: "2 ပဲအီကြာ ×2, 2 မုန့်ဟင်းခါး +",
				used: [{ as: "dish", line: "ပဲအီကြာ", qty: 2, each: 2 }, { as: "addon", line: "မုန့်ဟင်းခါး", qty: 2, each: 1 }], numbers: [1, 2, 3, 4, 5] },
		]);
	});
	it("asks about and holds the dishes picked in a set", () => {
		const set = toItems([{ menu_item_id: "plate", quantity: 2, choices: [{ step_id: "curry", menu_item_id: "chicken" }] }], menu);
		const byPick = { chicken: [S(1)] };
		expect(asks(set, byPick, [])[0]).toMatchObject({ source_id: "ek", need: 2, used: [{ as: "set", line: "ဖက်တီးထမင်း", qty: 2, each: 1 }] });
		expect(sourceNeeds(set, byPick)).toEqual([{ kind: "shared", source_id: "ek", qty: 2 }]);
		expect(overCount(set, byPick, [{ kind: "shared", source_id: "ek", left: 1, state: "ok" }])).toEqual([{ index: 0, max: 1 }]);
	});
	it("skips known counts and answered ones", () => {
		expect(asks(items, sources, [{ kind: "shared", source_id: "ek", left: 9, state: "ok" }])).toEqual([]);
			});
	it("safe to sell first: asks only when the order would pass the number", () => {
		const safe = (sold: number) => [{ kind: "shared", source_id: "ek", safe: 8, sold }];
		expect(asks(items, sources, [], safe(2))).toEqual([]);
		expect(asks(items, sources, [], safe(3))[0]).toMatchObject({ source_id: "ek", need: 6 });
		expect(asks(items, sources, [], [{ ...safe(0)[0], source_id: "other" }])).toHaveLength(1);
	});
	it("stops the number buttons at 6", () => {
		expect(asks(toItems([{ menu_item_id: "pal", quantity: 5 }], menu), sources, [])[0].numbers).toEqual([1, 2, 3, 4, 5, 6]);
	});
	it("asks once on a second Continue", () => {
		const a = asks(items, sources, []);
	});
	it("caps lines over the count", () => {
		expect(overCount(toItems([{ menu_item_id: "pal", quantity: 4 }], menu), sources, [{ kind: "shared", source_id: "ek", left: 6, state: "ok" }])).toEqual([{ index: 0, max: 3 }]);
		expect(overCount(items, sources, [{ kind: "shared", source_id: "ek", left: 6, state: "ok" }])).toEqual([]);
		expect(overCount(items, sources, [{ kind: "shared", source_id: "ek", left: 5, state: "ok" }])).toEqual([{ index: 1, max: 1 }]);
	});
	it("a cooking item is never over, and not asked about", () => {
		const cooking = [{ kind: "shared", source_id: "ek", left: 0, state: "cooking" as const }];
		expect(overCount(items, sources, cooking)).toEqual([]);
		expect(asks(items, sources, cooking)).toEqual([]);
		expect(overCount(items, sources, [{ ...cooking[0], state: "out" }])).toEqual([{ index: 0, max: 0 }, { index: 1, max: 0 }]);
	});
});

describe("a batch too small for what was ordered", () => {
	const at = (m: number) => new Date(Date.UTC(2026, 11, 25, 5, m)).toISOString();
	const paying = (id: string, m: number, need: number) => ({ id, status: "pay_wait", stage_at: at(m), need });
	it("sends back the newest approval first and stops when the rest fits", () => {
		expect(batchShort(3, [paying("a", 1, 2), paying("c", 9, 2), paying("b", 5, 2)])).toEqual({ back: ["c", "b"], missing: 0 });
		expect(batchShort(0, [paying("a", 1, 2)])).toEqual({ back: [], missing: 0 });
	});
	it("never sends back a slip", () => {
		expect(batchShort(4, [paying("a", 1, 1), { ...paying("s", 9, 5), status: "slip_wait" }])).toEqual({ back: ["a"], missing: 3 });
	});
});

describe("page flow", () => {
	it("moves on once both checks answer", () => {
		expect(pageStatus({ fulfilment: "pickup", stock_done: true, fee_done: null })).toBe("pay_wait");
		expect(pageStatus({ fulfilment: "delivery", stock_done: true, fee_done: null })).toBe("fee_wait");
		expect(pageStatus({ fulfilment: "delivery", stock_done: false, fee_done: true })).toBe("stock_wait");
		expect(pageStatus({ fulfilment: "delivery", stock_done: true, fee_done: true })).toBe("pay_wait");
	});
	it("sends the button twice, then stays quiet for 12 hours", () => {
		const now = new Date("2026-12-21T12:00:00Z");
		const ago = (h: number) => ({ at: new Date(now.getTime() - h * 3600_000).toISOString() });
		expect(buttonPlan([], now)).toBe("first");
		expect(buttonPlan([ago(3)], now)).toBe("second");
		expect(buttonPlan([ago(3), ago(1)], now)).toBe("quiet");
		expect(buttonPlan([ago(14), ago(13)], now)).toBe("first");
	});
	it("joins the special request for the POS notes", () => {
		expect(notesText(["ဇွန်း ခက်ရင်း ထည့်ပေးပါ"], ["အစပ်လျှော့"], " call me ")).toBe("ဇွန်း ခက်ရင်း ထည့်ပေးပါ · အစပ်လျှော့ · call me");
		expect(notesText([], [], "x".repeat(400))).toHaveLength(300);
	});
	it("makes 32-character link tokens", () => {
		expect(newToken()).toMatch(/^[\w-]{32}$/);
	});
});

describe("slip files", () => {
	const b = (...n: number[]) => new Uint8Array([...n, ...new Array(12).fill(0)]);
	it("knows a photo by its bytes, not its name", () => {
		expect(slipType(b(0xff, 0xd8, 0xff))).toBe("image/jpeg");
		expect(slipType(b(0x89, 0x50, 0x4e, 0x47))).toBe("image/png");
		expect(slipType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
		expect(slipType(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]))).toBe("image/heic");
	});
	it("refuses anything else, an SVG included", () => {
		expect(slipType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBe(null);
		expect(slipType(new Uint8Array([]))).toBe(null);
	});
});

describe("remindDue", () => {
	const at = (min: number) => new Date(Date.UTC(2026, 11, 21, 10, min)).toISOString();
	const now = new Date(Date.UTC(2026, 11, 21, 10, 10));
	it("not before 3 minutes after the slip", () => expect(remindDue(at(8), null, now)).toBe(false));
	it("from 3 minutes after the slip", () => expect(remindDue(at(7), null, now)).toBe(true));
	it("once every 3 minutes", () => {
		expect(remindDue(at(0), at(8), now)).toBe(false);
		expect(remindDue(at(0), at(7), now)).toBe(true);
	});
	it("no slip, no reminder", () => expect(remindDue(null, null, now)).toBe(false));
});

describe("takingOrders", () => {
	// 2026-12-21 is a Monday. Bangkok is UTC+7.
	const at = (bkk: string) => new Date(`2026-12-21T${bkk}:00+07:00`);
	const sunday = new Date("2026-12-20T12:00:00+07:00");
	it("follows Pillow's hours: 9:30 up to last orders at 21:30", () => {
		expect(takingOrders({ pillow_on: true, hours: null }, at("09:29"))).toBe(false);
		expect(takingOrders({ pillow_on: true, hours: null }, at("09:30"))).toBe(true);
		expect(takingOrders({ pillow_on: true, hours: null }, at("21:29"))).toBe(true);
		expect(takingOrders({ pillow_on: true, hours: null }, at("21:30"))).toBe(false);
		expect(takingOrders({ pillow_on: true, hours: null }, sunday)).toBe(false);
	});
	it("not on a closed day", () => expect(takingOrders({ pillow_on: true, hours: null, closed: { from: "2026-12-21", reopen: "2026-12-22" } }, at("12:00"))).toBe(false));
	it("uses the hours saved in Settings and Pillow's switch", () => {
		expect(takingOrders({ pillow_on: true, hours: { 1: { to: "20:00" } } }, at("20:30"))).toBe(false);
		expect(takingOrders({ pillow_on: false, hours: null }, at("12:00"))).toBe(false);
	});
});

describe("cartBlock", () => {
	const r = (status: string, order_status: string | null = null, delivered_at: string | null = null) => ({ status, order_status, delivered_at });
	it("a second order waits while the first is anywhere before Paid", () => {
		expect(cartBlock([r("slip_wait")])).toBe("first_waiting");
		expect(cartBlock([r("approval_wait")])).toBe("first_waiting");
		expect(cartBlock([r("pay_wait")])).toBe("first_waiting");
	});
	it("two unfinished page orders block a third", () => {
		expect(cartBlock([r("placed", "pending"), r("placed", "out_for_delivery")])).toBe("two_open");
		expect(cartBlock([r("placed", "pending"), r("placed", "ready")])).toBe("two_open");
	});
	it("delivered, completed or cancelled orders free their place; the cart itself never counts", () => {
		expect(cartBlock([r("placed", "pending")])).toBe(null);
		expect(cartBlock([r("placed", "pending", "2026-12-21T10:00:00Z"), r("placed", "completed"), r("placed", "cancelled"), r("placed", "pending")])).toBe(null);
		expect(cartBlock([r("collecting"), r("placed", "pending")])).toBe(null);
		expect(cartBlock([r("cancelled"), r("delivered"), r("expired")])).toBe(null);
	});
});

describe("editingOrder", () => {
	it("only a page cart still being built is edited; a sent request is locked", () => {
		expect(editingOrder({ source: "page", status: "collecting" })).toBe(true);
		expect(editingOrder({ source: "page", status: "approval_wait" })).toBe(false);
		expect(editingOrder({ source: "page", status: "pay_wait" })).toBe(false);
	});
	it("a new order meets the cap: none open, one waiting for Paid, or a chat draft", () => {
		expect(editingOrder(null)).toBe(false);
		expect(editingOrder({ source: "page", status: "slip_wait" })).toBe(false);
		expect(editingOrder({ source: "chat", status: "collecting" })).toBe(false);
	});
});

describe("clockActions", () => {
	const t0 = Date.parse("2026-12-22T03:00:00Z");
	const at = (m: number, s = 0) => new Date(t0 + m * 60_000 + s * 1000);
	const iso = (m: number) => at(m).toISOString();
	const base = { status: "approval_wait", stage_at: iso(0), count_at: iso(0), counting: true, sounded: 0, nudged_at: null, ask_cancel: false };
	it("a count waiting: the speaker at 0, 1 and 2 minutes, with no hand-over", () => {
		expect(clockActions(base, at(0, 30))).toEqual(["sound"]);
		expect(clockActions({ ...base, sounded: 1 }, at(1, 5))).toEqual(["sound"]);
		expect(clockActions({ ...base, sounded: 2, nudged_at: iso(2) }, at(2, 5))).toEqual(["sound"]);
		expect(clockActions({ ...base, sounded: 3, nudged_at: iso(4) }, at(4, 5))).toEqual([]);
	});
	it("no count waiting: no speaker", () => {
		expect(clockActions({ ...base, count_at: null, counting: false }, at(0, 30))).toEqual([]);
	});
	it("to approve: admins reminded every 2 minutes, the customer asked at 10, cancelled at 15", () => {
		const q = { ...base, count_at: null, counting: false };
		expect(clockActions(q, at(2))).toContain("nudge");
		expect(clockActions({ ...q, nudged_at: iso(2) }, at(3))).not.toContain("nudge");
		expect(clockActions({ ...q, nudged_at: iso(2) }, at(4))).toContain("nudge");
		expect(clockActions({ ...q, nudged_at: iso(10) }, at(10))).toContain("ask_cancel");
		expect(clockActions({ ...q, nudged_at: iso(14), ask_cancel: true }, at(15))).toEqual(["timeout"]);
	});
	it("slip to check runs the same shop clock, with no speaker", () => {
		const q = { ...base, status: "slip_wait", count_at: null, counting: false };
		expect(clockActions(q, at(2))).toEqual(["nudge"]);
		expect(clockActions({ ...q, nudged_at: iso(10) }, at(10))).toEqual(["ask_cancel"]);
		expect(clockActions(q, at(15))).toEqual(["timeout"]);
	});
	it("waiting for payment: 30 minutes, then expired; no reminders", () => {
		const q = { ...base, status: "pay_wait", count_at: null, counting: false };
		expect(clockActions(q, at(29, 59))).toEqual([]);
		expect(clockActions(q, at(30))).toEqual(["expire"]);
	});
});

describe("approvable", () => {
	const ask = (answer: unknown) => ({ answer }) as never;
	it("needs every count, stock not short, and a fee unless pickup", () => {
		expect(approvable({ asks: [ask(3)], fulfilment: "pickup", fee_done: null, stock_done: true })).toBe(true);
		expect(approvable({ asks: [], fulfilment: "delivery", fee_done: null, stock_done: true })).toBe(false);
		expect(approvable({ asks: [ask(null)], fulfilment: "pickup", fee_done: true, stock_done: null })).toBe(false);
		expect(approvable({ asks: [ask("yes")], fulfilment: "pickup", fee_done: true, stock_done: false })).toBe(false);
	});
	it("nothing to check (no counted dish, a nearby place): approve at once", () => {
		expect(approvable({ asks: [], fulfilment: "delivery", fee_done: true, stock_done: null })).toBe(true);
		expect(approvable({ asks: [ask("dropped")], fulfilment: "delivery", fee_done: true, stock_done: true })).toBe(true);
	});
});

describe("sourceNeeds", () => {
	it("sums quantity times uses per source", () => {
		const items = [
			{ menu_item_id: "rice", name: "r", quantity: 2, price: 59 },
			{ menu_item_id: "setA", name: "a", quantity: 1, price: 89 },
		] as never;
		const sources = { rice: [{ kind: "shared", source_id: "curry", uses: 2, name: "c" }], setA: [{ kind: "shared", source_id: "curry", uses: 1, name: "c" }] } as never;
		expect(sourceNeeds(items, sources)).toEqual([{ kind: "shared", source_id: "curry", qty: 5 }]);
	});
});

describe("nearby place address", () => {
	const places = [{ place: "Lumpini", fee: 20, buildings: ["A", "B", "Huamak"] }, { place: "Rich Park", fee: 20 }];
	it("a place with buildings needs one of them, and the address names both (Damian, 2026-12-22)", () => {
		expect(nearbyAddress(places, "Lumpini", "B")).toEqual({ place: places[0], address: "Lumpini, B" });
		expect(nearbyAddress(places, "Lumpini", "")).toBeNull();
		expect(nearbyAddress(places, "Lumpini", "Z")).toBeNull();
	});
	it("a place with no buildings is the address itself; no room is taken", () => {
		expect(nearbyAddress(places, "Rich Park", undefined)).toEqual({ place: places[1], address: "Rich Park" });
		expect(nearbyAddress(places, "Nowhere", "A")).toBeNull();
	});
});

describe("a request sent back by the stock count (Damian, 2026-12-24)", () => {
	const back = { status: "collecting", fulfilment: "delivery", messenger_name: "Aye Aye", address: "Rich Park, B", matches: ["c1"], match_done: false };
	it("keeps the name it was sent with", () => {
		expect(sentName(back)).toBe("Aye Aye");
		expect(sentName({ ...back, fulfilment: null })).toBeNull(); // a first cart: the name is still the customer's to type
		expect(sentName({ ...back, messenger_name: null })).toBeNull();
	});
	it("a new address looks for matches again, unless an admin has decided", () => {
		expect(keepsMatches(back, "Rich Park, B")).toBe(true);
		expect(keepsMatches(back, "Lumpini, A")).toBe(false);
		expect(keepsMatches({ ...back, match_done: true }, "Lumpini, A")).toBe(true);
		expect(keepsMatches({ ...back, matches: [] }, "Rich Park, B")).toBe(false);
	});
});

describe("customerName", () => {
	it("trims, folds spaces and keeps at most 40 characters", () => {
		expect(customerName("  Ko   Zaw ")).toBe("Ko Zaw");
		expect(customerName("a".repeat(50))).toBe("a".repeat(40));
	});
	it("an empty or missing name is null", () => {
		expect(customerName("   ")).toBeNull();
		expect(customerName(undefined)).toBeNull();
		expect(customerName(42)).toBeNull();
	});
});

describe("pause app orders", () => {
	const now = new Date("2026-12-23T07:00:00Z");
	it("on until its end time, or until turned off", () => {
		expect(pausedNow({ pause: null }, now)).toBe(false);
		expect(pausedNow({ pause: { until: "2026-12-23T07:30:00Z" } }, now)).toBe(true);
		expect(pausedNow({ pause: { until: "2026-12-23T06:59:00Z" } }, now)).toBe(false);
		expect(pausedNow({ pause: { until: null } }, now)).toBe(true);
	});
	it("a paused shop takes no new orders", () => {
		expect(takingOrders({ pause: { until: null } }, now)).toBe(false);
	});
});

describe("clock times from settings", () => {
	const t0 = Date.parse("2026-12-22T03:00:00Z");
	const at = (m: number) => new Date(t0 + m * 60_000);
	const d = { status: "slip_wait", stage_at: new Date(t0).toISOString(), count_at: null, counting: false, sounded: 0, nudged_at: null, ask_cancel: false };
	it("nudges and asks on the shop's own minutes; cancels 5 minutes after asking", () => {
		const clock = { nudge: 4, ask: 6 };
		expect(clockActions(d, at(3), clock)).toEqual([]);
		expect(clockActions(d, at(4), clock)).toEqual(["nudge"]);
		expect(clockActions({ ...d, nudged_at: at(4).toISOString() }, at(6), clock)).toEqual(["ask_cancel"]);
		expect(clockActions(d, at(11), clock)).toEqual(["timeout"]);
	});
});

describe("buttonPlan waits before the second greeting (Damian, 2026-12-24)", () => {
	const at = (min: number) => new Date(Date.UTC(2026, 11, 24, 5, min)).toISOString();
	const now = (min: number) => new Date(Date.UTC(2026, 11, 24, 5, min));
	it("first with none in 12 h", () => expect(buttonPlan([], now(0))).toBe("first"));
	it("quiet under 3 minutes after the first", () => expect(buttonPlan([{ at: at(0) }], now(2))).toBe("quiet"));
	it("second at 3 minutes or more", () => expect(buttonPlan([{ at: at(0) }], now(3))).toBe("second"));
	it("quiet after two", () => expect(buttonPlan([{ at: at(0) }, { at: at(5) }], now(30))).toBe("quiet"));
});

describe("customerPlan", () => {
	it("Thai pings admins even outside hours", () => expect(customerPlan({ enabled: true, open: false, thai: true })).toBe("thai"));
	it("greets when on and open", () => expect(customerPlan({ enabled: true, open: true, thai: false })).toBe("greet"));
	it("silent when off", () => expect(customerPlan({ enabled: false, open: true, thai: true })).toBe("silent"));
	it("says closed on a closed day, whatever the hour", () => expect(customerPlan({ enabled: true, open: false, thai: false, closed: true })).toBe("closed"));
	it("Thai pings admins on a closed day too, and off stays silent", () => {
		expect(customerPlan({ enabled: true, open: true, thai: true, closed: true })).toBe("thai");
		expect(customerPlan({ enabled: false, open: true, thai: false, closed: true })).toBe("silent");
	});
	it("silent outside hours", () => expect(customerPlan({ enabled: true, open: false, thai: false })).toBe("silent"));
});

describe("requestPing (Damian, 2026-12-24)", () => {
	const d = { id: "abc", name: "Ma Hnin", items: [{ name: "Giant ကြက်ပေါင်", quantity: 2 }], fulfilment: "delivery" as const, address: "Rich Park", fee: 20, total: 248 };
	it("just the name, no button, while stock or the fee is open", () => expect(requestPing(d, false)).toEqual({ text: "🆕 New request · Ma Hnin", buttons: null }));
	it("details and Approve once stock and fee are settled", () => {
		expect(requestPing(d, true).text).toBe("🆕 New request · Ma Hnin\nGiant ကြက်ပေါင် ×2\nDelivery · Rich Park · ฿20\nTotal ฿248");
		expect(requestPing(d, true).buttons).toEqual([[{ text: "Approve", callback_data: "a:abc" }]]);
	});
	it("a pickup says Pickup", () =>
		expect(requestPing({ ...d, fulfilment: "pickup", address: null, fee: 0 }, true).text).toBe("🆕 New request · Ma Hnin\nGiant ကြက်ပေါင် ×2\nPickup\nTotal ฿248"));
});

describe("customer matches (2026-12-24)", () => {
	const ready = { asks: [], fulfilment: "delivery", fee_done: true, stock_done: true };
	it("an open match holds Approve", () => {
		expect(approvable({ ...ready, matches: ["c1"], match_done: false })).toBe(false);
		expect(approvable({ ...ready, matches: ["c1"], match_done: true })).toBe(true);
		expect(approvable({ ...ready, matches: [], match_done: false })).toBe(true);
	});
	it("matchOpen", () => {
		expect(matchOpen({ matches: ["c1"], match_done: false })).toBe(true);
		expect(matchOpen({})).toBe(false);
	});
	const d = { id: "d1", name: "Aye Aye", items: [], fulfilment: "delivery" as const, address: "Rich Park", fee: 20, total: 280 };
	it("the ping names the match and has no button", () =>
		expect(requestPing(d, true, "Aye Aye (Rich Park)")).toEqual({ text: "🆕 New request · Aye Aye\n🔗 Possible match · Aye Aye (Rich Park)", buttons: null }));
	it("no match: the Approve button as before", () => expect(requestPing(d, true).buttons).toEqual([[{ text: "Approve", callback_data: "a:d1" }]]));
});

describe("samePlace: sent again after a stock check (2026-12-24)", () => {
	const d = { fulfilment: "delivery", address: "Rich Park, Building B", fee_done: true };
	it("same address with its fee set", () => expect(samePlace(d, "delivery", "Rich Park, Building B")).toBe(true));
	it("another address", () => expect(samePlace(d, "delivery", "Lumpini A")).toBe(false));
	it("fee not set yet", () => expect(samePlace({ ...d, fee_done: null }, "delivery", "Rich Park, Building B")).toBe(false));
	it("pickup again", () => expect(samePlace({ fulfilment: "pickup", address: null, fee_done: true }, "pickup", null)).toBe(true));
	it("pickup to delivery", () => expect(samePlace({ fulfilment: "pickup", address: null, fee_done: true }, "delivery", "Rich Park")).toBe(false));
});

describe("the links to the payment QR pictures", () => {
	it("are made once and kept, so the phone doesn't load the same picture again", async () => {
		let now = 0;
		let made = 0;
		const link = keptLinks(60_000, () => now);
		const sign = async () => `url${++made}`;
		expect([await link("a", sign), await link("a", sign), await link("b", sign)]).toEqual(["url1", "url1", "url2"]);
		now = 60_000;
		expect(await link("a", sign)).toBe("url3");
	});
	it("a failed link is not kept", async () => {
		const link = keptLinks(60_000, () => 0);
		expect(await link("a", async () => null)).toBe(null);
		expect(await link("a", async () => "url")).toBe("url");
	});
});
