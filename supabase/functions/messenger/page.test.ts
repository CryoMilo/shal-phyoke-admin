import { describe, expect, it } from "vitest";
import { cartBlock, editingOrder, mergeAsks, takingOrders, remindDue, slipType, asks, buttonPlan, newAsks, newToken, notesText, overCount, overStockLine, pageStatus, toItems, type MenuItem, type Source } from "./page.ts";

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

describe("stock asks", () => {
	const items = toItems([
		{ menu_item_id: "pal", quantity: 2 },
		{ menu_item_id: "mohinga", quantity: 2, extras: [{ menu_item_id: "topping", quantity: 1 }] },
	], menu);
	it("groups dishes by shared item", () => {
		expect(asks(items, sources, [])).toEqual([
			{ kind: "shared", source_id: "ek", name: "Ei Kyar Kway", need: 6, parts: "2 ပဲအီကြာ ×2, 2 မုန့်ဟင်းခါး +", numbers: [1, 2, 3, 4, 5] },
		]);
	});
	it("skips known counts and answered ones", () => {
		expect(asks(items, sources, [{ kind: "shared", source_id: "ek", left: 9 }])).toEqual([]);
		expect(asks(items, sources, [], new Set(["shared:ek"]))).toEqual([]);
	});
	it("stops the number buttons at 6", () => {
		expect(asks(toItems([{ menu_item_id: "pal", quantity: 5 }], menu), sources, [])[0].numbers).toEqual([1, 2, 3, 4, 5, 6]);
	});
	it("asks once on a second Continue", () => {
		const a = asks(items, sources, []);
		expect(newAsks(a, a)).toEqual([]);
	});
	it("caps lines over the count", () => {
		expect(overCount(toItems([{ menu_item_id: "pal", quantity: 4 }], menu), sources, [{ kind: "shared", source_id: "ek", left: 6 }])).toEqual([{ index: 0, max: 3 }]);
		expect(overCount(items, sources, [{ kind: "shared", source_id: "ek", left: 6 }])).toEqual([]);
		expect(overCount(items, sources, [{ kind: "shared", source_id: "ek", left: 5 }])).toEqual([{ index: 1, max: 1 }]);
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
	it("warns admins when stock ran short", () => {
		expect(overStockLine(["Ei Kyar Kway"])).toContain("⚠️ Over stock: Ei Kyar Kway");
		expect(overStockLine([])).toBe("");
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

describe("mergeAsks", () => {
	const ask = (id: string, answer: null | "yes" | number | "dropped" = null) => ({ kind: "shared", source_id: id, name: id, need: 1, parts: id, numbers: [1], message_id: 1, answer });
	it("keeps every question where it was, so old buttons still point at the right one", () => {
		const { list, fresh } = mergeAsks([ask("A"), ask("B")], [ask("B")]);
		expect(list.map((a) => [a.source_id, a.answer])).toEqual([["A", "dropped"], ["B", null]]);
		expect(fresh).toEqual([]);
	});
	it("answered questions stay answered and in place; new ones go at the end", () => {
		const { list, fresh } = mergeAsks([ask("A"), ask("B", 3)], [ask("A"), ask("C")]);
		expect(list.map((a) => [a.source_id, a.answer])).toEqual([["A", null], ["B", 3], ["C", null]]);
		expect(fresh.map((a) => a.source_id)).toEqual(["C"]);
	});
	it("a dropped question that comes back is asked again as a new one", () => {
		const { list } = mergeAsks([ask("A", "dropped")], [ask("A")]);
		expect(list.map((a) => [a.source_id, a.answer])).toEqual([["A", "dropped"], ["A", null]]);
	});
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
	it("uses the hours saved in Settings and Pillow's switch", () => {
		expect(takingOrders({ pillow_on: true, hours: { 1: { to: "20:00" } } }, at("20:30"))).toBe(false);
		expect(takingOrders({ pillow_on: false, hours: null }, at("12:00"))).toBe(false);
	});
});

describe("cartBlock", () => {
	const r = (status: string, order_status: string | null = null, delivered_at: string | null = null) => ({ status, order_status, delivered_at });
	it("a second order waits while the first is being approved", () => {
		expect(cartBlock([r("slip_wait")])).toBe("first_waiting");
	});
	it("two unfinished page orders block a third", () => {
		expect(cartBlock([r("placed", "pending"), r("pay_wait")])).toBe("two_open");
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
	it("a page order still being checked or paid is edited, so the cap does not apply to it", () => {
		expect(editingOrder({ source: "page", status: "pay_wait" })).toBe(true);
		expect(editingOrder({ source: "page", status: "collecting" })).toBe(true);
	});
	it("a new order meets the cap: none open, one waiting for Paid, or a chat draft", () => {
		expect(editingOrder(null)).toBe(false);
		expect(editingOrder({ source: "page", status: "slip_wait" })).toBe(false);
		expect(editingOrder({ source: "chat", status: "collecting" })).toBe(false);
	});
});
