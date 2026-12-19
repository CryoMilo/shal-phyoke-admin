import { describe, it, expect } from "vitest";
import { matchItems, nextStep, summaryText, total, parseCallback, stockQuestion, feeQuestion, slipCaption, unavailableText, type Draft } from "./flow";

const dishes = [
	{ id: "a", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: "59.00", aliases: ["mohinga"], is_active: true, requires_stock_check: false },
	{ id: "b", name_burmese: "နန်းကြီးသုပ်", name_english: "Burmese Spaghetti", price: 69, aliases: [], is_active: true, requires_stock_check: true },
	{ id: "c", name_burmese: "ပဲကြော်", name_english: "Bean fried", price: 10, aliases: [], is_active: false, requires_stock_check: false },
];

describe("matchItems", () => {
	it("matches Burmese, English or a search word, ignoring case and extra spaces; prices from the menu", () => {
		const out = matchItems([{ name: " mohinga ", quantity: 2 }, { name: "နန်းကြီးသုပ်", quantity: 1, note: "less spicy" }], dishes);
		expect(out.items).toEqual([
			{ menu_item_id: "a", name: "မုန့်ဟင်းခါး", quantity: 2, price: 59, note: null, stock_check: false },
			{ menu_item_id: "b", name: "နန်းကြီးသုပ်", quantity: 1, price: 69, note: "less spicy", stock_check: true },
		]);
		expect(out.unknown).toEqual([]);
		expect(out.soldOut).toEqual([]);
	});
	it("names it can't find are unknown; switched-off dishes are sold out and left out", () => {
		const out = matchItems([{ name: "pizza", quantity: 1 }, { name: "Bean fried", quantity: 1 }], dishes);
		expect(out.items).toEqual([]);
		expect(out.unknown).toEqual(["pizza"]);
		expect(out.soldOut).toEqual(["ပဲကြော်"]);
	});
	it("a missing or silly quantity counts as 1", () => {
		expect(matchItems([{ name: "mohinga", quantity: 0 }], dishes).items[0].quantity).toBe(1);
	});
});

const base: Draft = { id: "d1", status: "collecting", items: [], fulfilment: null, address: null, fee: null, messenger_name: "Ko Test" };
const item = (over = {}) => ({ menu_item_id: "a", name: "မုန့်ဟင်းခါး", quantity: 2, price: 59, note: null, stock_check: false, ...over });

describe("nextStep", () => {
	it("asks for what is missing, in order", () => {
		expect(nextStep(base)).toBe("need_items");
		expect(nextStep({ ...base, items: [item()] })).toBe("need_fulfilment");
		expect(nextStep({ ...base, items: [item()], fulfilment: "delivery" })).toBe("need_address");
	});
	it("a 'check stock first' dish not yet confirmed goes to the stock check", () => {
		expect(nextStep({ ...base, items: [item({ stock_check: true })], fulfilment: "pickup" })).toBe("stock_check");
		expect(nextStep({ ...base, items: [item({ stock_check: true, stock_ok: true })], fulfilment: "pickup" })).toBe("fee");
	});
	it("then the fee, then the summary", () => {
		expect(nextStep({ ...base, items: [item()], fulfilment: "delivery", address: "The Rich" })).toBe("fee");
		expect(nextStep({ ...base, items: [item()], fulfilment: "delivery", address: "The Rich", fee: 29 })).toBe("summary");
	});
});

describe("summary", () => {
	const d = { ...base, items: [item(), item({ menu_item_id: "b", name: "နန်းကြီးသုပ်", quantity: 1, price: 69, note: "less spicy" })], fulfilment: "delivery" as const, address: "The Rich", fee: 29 };
	it("totals dishes and fee", () => expect(total(d)).toBe(59 * 2 + 69 + 29));
	it("lists each dish, the fee and the total in baht", () => {
		expect(summaryText(d)).toBe(
			"• မုန့်ဟင်းခါး x2 — ฿118\n• နန်းကြီးသုပ် x1 (less spicy) — ฿69\nပို့ခ (The Rich) — ฿29\nစုစုပေါင်း — ฿216",
		);
	});
	it("pickup shows no fee line", () => {
		expect(summaryText({ ...base, items: [item()], fulfilment: "pickup", fee: 0 })).toBe("• မုန့်ဟင်းခါး x2 — ฿118\nဆိုင်မှာ လာယူမယ်\nစုစုပေါင်း — ฿118");
	});
});

describe("unavailableText", () => {
	it("names the dishes it can't make and offers a swap or the rest of the order", () => {
		expect(unavailableText(["ကော်ရည်ခေါက်ဆွဲ"], true)).toBe(
			"ကော်ရည်ခေါက်ဆွဲ ကတော့ လောလောဆယ် မရနိုင်ပါဘူးရှင်။ တခြားတစ်ခု ပြောင်းယူမလား၊ ဒါမှမဟုတ် ကျန်တာပဲ ယူမလား?",
		);
	});
	it("with nothing left in the order, asks what else they'd like", () => {
		expect(unavailableText(["A", "B"], false)).toBe("A၊ B ကတော့ လောလောဆယ် မရနိုင်ပါဘူးရှင်။ တခြား ဘာမှာယူမလဲရှင်?");
	});
});

describe("Telegram", () => {
	it("every message is tagged [TEST]", () => {
		expect(stockQuestion("နန်းကြီးသုပ်", "Ko Test").startsWith("[TEST]")).toBe(true);
		expect(feeQuestion({ ...base, address: "The Rich", items: [item()] }).startsWith("[TEST]")).toBe(true);
		expect(slipCaption({ ...base, items: [item()], fulfilment: "pickup", fee: 0 }).startsWith("[TEST]")).toBe(true);
	});
	it("reads button data: stock yes/no by dish position, fee, paid; rejects anything else", () => {
		expect(parseCallback("s:d1:0:y")).toEqual({ kind: "stock", draft: "d1", index: 0, ok: true });
		expect(parseCallback("s:d1:2:n")).toEqual({ kind: "stock", draft: "d1", index: 2, ok: false });
		expect(parseCallback("f:d1:29")).toEqual({ kind: "fee", draft: "d1", fee: 29 });
		expect(parseCallback("p:d1")).toEqual({ kind: "paid", draft: "d1" });
		expect(parseCallback("x:1")).toBeNull();
		expect(parseCallback("f:d1:-5")).toBeNull();
	});
});
