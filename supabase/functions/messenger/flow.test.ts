import { describe, it, expect } from "vitest";
import { greetingPicture, slipButtons, countQuestion, countApplies, parseCount, matchItems, nextStep, summaryText, total, parseCallback, stockQuestion, feeQuestion, slipCaption, unavailableText, goneText, chatFor, buttonChat, summaryPlan, pickWay, addonTarget, isHandsFree, parseFeedback, placePatch, addonStillOpen, keepMarks, sameItems, foldAddons, needsAddonQuestion, deliveredPlan, isStale, needsAddressAsk, newItemsOnly, paidSince, type Draft } from "./flow";

const dishes = [
	{ id: "a", name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: "59.00", aliases: ["mohinga"], is_active: true, requires_stock_check: false },
	{ id: "b", name_burmese: "နန်းကြီးသုပ်", name_english: "Burmese Spaghetti", price: 69, aliases: [], is_active: true, requires_stock_check: true },
	{ id: "c", name_burmese: "ပဲကြော်", name_english: "Bean fried", price: 10, aliases: [], is_active: false, requires_stock_check: false },
];

describe("matchItems", () => {
	it("matches Burmese, English or a search word, ignoring case and extra spaces; prices from the menu", () => {
		const out = matchItems([{ name: " mohinga ", quantity: 2 }, { name: "နန်းကြီးသုပ်", quantity: 1, note: "less spicy" }], dishes);
		expect(out.items).toEqual([
			{ menu_item_id: "a", name: "မုန့်ဟင်းခါး", english: "Mohinga", quantity: 2, price: 59, note: null, stock_check: false },
			{ menu_item_id: "b", name: "နန်းကြီးသုပ်", english: "Burmese Spaghetti", quantity: 1, price: 69, note: "less spicy", stock_check: true },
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
	it("a dish held out by a shared item goes under that shared item, not sold out", () => {
		const held = [
			{ ...dishes[0], id: "p", name_burmese: "ဖက်တီး", name_english: "Phat Tee", aliases: [], out_by: ["ကြက်ပေါင်"] },
			{ ...dishes[0], id: "r", name_burmese: "ဆီစမ်း", name_english: "Peanut rice", aliases: [], out_by: ["ကြက်ပေါင်", "အီကြာ"] },
		];
		const out = matchItems([{ name: "Phat Tee" }, { name: "Peanut rice" }], held);
		expect(out.items).toEqual([]);
		expect(out.soldOut).toEqual([]);
		expect(out.held).toEqual({ ကြက်ပေါင်: ["ဖက်တီး", "ဆီစမ်း"] });
	});
	it("an out dish's suggested dish is offered when it can be ordered", () => {
		const menu = [
			{ ...dishes[0], id: "p", name_burmese: "ဖက်တီး (ကြက်)", name_english: "Phat Tee", aliases: [], out_by: ["ပေါင်ကြီး"], suggest_id: "q" },
			{ ...dishes[0], id: "q", name_burmese: "ဖက်တီး (ကြက်ပေါင် 2တုံး)", name_english: null, aliases: [] },
			{ ...dishes[0], id: "r", name_burmese: "R", name_english: null, aliases: [], is_active: false, suggest_id: "p" },
		];
		expect(matchItems([{ name: "Phat Tee" }], menu).suggest).toEqual(["ဖက်တီး (ကြက်ပေါင် 2တုံး)"]);
		expect(matchItems([{ name: "R" }], menu).suggest).toEqual([]); // its suggestion is out too
	});
	it("a dish with add-ons carries its add-ons with prices", () => {
		const menu = [{ ...dishes[0], extras: [{ id: "x1", name: "ပဲကြော်", price: 10 }] }];
		expect(matchItems([{ name: "mohinga" }], menu).items[0].addons).toEqual([{ id: "x1", name: "ပဲကြော်", price: 10 }]);
		expect(matchItems([{ name: "mohinga" }], dishes).items[0].addons).toBeUndefined();
	});
	it("a missing or silly quantity counts as 1", () => {
		expect(matchItems([{ name: "mohinga", quantity: 0 }], dishes).items[0].quantity).toBe(1);
	});
});

const base: Draft = { id: "d1", status: "collecting", items: [], fulfilment: null, address: null, fee: null, messenger_name: "Ko Test" };
const item = (over = {}) => ({ menu_item_id: "a", name: "မုန့်ဟင်းခါး", quantity: 2, price: 59, note: null, stock_check: false, ...over });

describe("add-on question", () => {
	const bowl = item({ addons: [{ id: "x1", name: "ပဲကြော်", price: 10 }, { id: "x2", name: "အိုးဘဲဥ", price: 15 }] });
	it("a dish with add-ons, none named, asks right after the dishes", () => {
		expect(nextStep({ ...base, items: [bowl] })).toBe("need_addons");
	});
	it("no question once asked, or when the customer named an add-on", () => {
		expect(nextStep({ ...base, items: [{ ...bowl, addons_asked: true }] })).toBe("need_fulfilment");
		expect(nextStep({ ...base, items: [bowl, item({ menu_item_id: "x2", name: "အိုးဘဲဥ" })] })).toBe("need_fulfilment");
	});
	it("a new reading keeps the asked and stock marks of the dishes already there", () => {
		const old = [{ ...bowl, addons_asked: true, stock_ok: true }];
		expect(keepMarks(old, [bowl, item({ menu_item_id: "z" })])).toEqual([{ ...bowl, addons_asked: true, stock_ok: true }, item({ menu_item_id: "z" })]);
	});
});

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
	const d = { ...base, items: [item({ english: "Mohinga" }), item({ menu_item_id: "b", name: "နန်းကြီးသုပ်", english: null, quantity: 1, price: 69, note: "less spicy" })], fulfilment: "delivery" as const, address: "The Rich", fee: 29 };
	it("totals dishes and fee", () => expect(total(d)).toBe(59 * 2 + 69 + 29));
	it("is the POS's own order copy (Copy order button), not text of the bot's own", () => {
		expect(summaryText({ ...d, messenger_name: "Ko Test" })).toBe(
			"📦 *ORDER DETAILS*\n--------------------------\n👤 *Customer:* Ko Test\n📍 *Address:* The Rich\n🍴 *Type:* DELIVERY\n--------------------------\n\n" +
				"1. *မုန့်ဟင်းခါး*\n   (Mohinga)\n   2 x ฿59 = *฿118*\n\n" +
				"2. *နန်းကြီးသုပ်*\n   📝 Note: less spicy_\n   1 x ฿69 = *฿69*\n\n" +
				"--------------------------\nSubtotal: ฿187.00\nDelivery Fee: +฿29.00\n--------------------------\n💰 *TOTAL: ฿216.00*\n",
		);
	});
	it("pickup has no fee line and no address", () => {
		const t = summaryText({ ...base, items: [item()], fulfilment: "pickup", fee: 0 });
		expect(t).toContain("🍴 *Type:* PICKUP");
		expect(t).not.toContain("Delivery Fee");
		expect(t).not.toContain("Address");
		expect(t).toContain("💰 *TOTAL: ฿118.00*");
	});
});

describe("unavailableText", () => {
	it("names the dishes it can't make and offers a swap or the rest of the order", () => {
		expect(unavailableText(["ကော်ရည်ခေါက်ဆွဲ"], true)).toBe("ကော်ရည်ခေါက်ဆွဲက မရတော့ပါဘူးရှင့် တခြားတစ်ခု ပြောင်းယူမလား ကျန်တာပဲ ယူမလားရှင့်");
	});
	it("with nothing left in the order, asks what else they'd like", () => {
		expect(unavailableText(["A", "B"], false)).toBe("A၊ Bက မရတော့ပါဘူးရှင့် ဘာသုံးဆောင်မလဲရှင့်");
	});
});

describe("goneText", () => {
	const none = { soldOut: [], unknown: [], held: {}, suggest: [] };
	it("offers the suggested dish last", () => {
		expect(goneText({ ...none, held: { ပေါင်ကြီး: ["ဖက်တီး (ကြက်)"] }, suggest: ["ဖက်တီး (ကြက်ပေါင် 2တုံး)"] }, false)).toBe(
			"ဖက်တီး (ကြက်)လေးမရတော့ပါဘူးရှင့်\nပေါင်ကြီးလေးကုန်သွားလို့ပါ\nဖက်တီး (ကြက်ပေါင် 2တုံး)လေး ယူမလားရှင့်"
		);
	});
	it("a dish held out by a shared item gets Damian's two lines", () => {
		expect(goneText({ ...none, held: { ကြက်ပေါင်: ["ဖက်တီး"] } }, false)).toBe("ဖက်တီးလေးမရတော့ပါဘူးရှင့်\nကြက်ပေါင်လေးကုန်သွားလို့ပါ");
	});
	it("several dishes of one shared item share a line; the rest of the order gets the usual question", () => {
		expect(goneText({ ...none, held: { ကြက်ပေါင်: ["A", "B"] } }, true)).toBe(
			"A၊ Bလေးမရတော့ပါဘူးရှင့်\nကြက်ပေါင်လေးကုန်သွားလို့ပါ\nတခြားတစ်ခု ပြောင်းယူမလား ကျန်တာပဲ ယူမလားရှင့်"
		);
	});
	it("with a sold-out dish too, the sold-out line follows", () => {
		expect(goneText({ ...none, soldOut: ["C"], held: { အီကြာ: ["D"] } }, false)).toBe("Dလေးမရတော့ပါဘူးရှင့်\nအီကြာလေးကုန်သွားလို့ပါ\nCက မရတော့ပါဘူးရှင့် ဘာသုံးဆောင်မလဲရှင့်");
	});
	it("without a shared item it is the usual line, or nothing", () => {
		expect(goneText({ ...none, unknown: ["pizza"] }, true)).toBe(unavailableText(["pizza"], true));
		expect(goneText(none, false)).toBe("");
	});
});

describe("Telegram", () => {
	it("live messages carry no [TEST] tag", () => {
		expect(stockQuestion("နန်းကြီးသုပ်", "Ko Test").includes("[TEST]")).toBe(false);
		expect(feeQuestion({ ...base, address: "The Rich", items: [item()] }).includes("[TEST]")).toBe(false);
		expect(slipCaption({ ...base, items: [item()], fulfilment: "pickup", fee: 0 }).includes("[TEST]")).toBe(false);
	});
	it("reads button data: stock yes/no by dish position, fee, paid; rejects anything else", () => {
		expect(parseCallback("s:d1:0:y")).toEqual({ kind: "stock", draft: "d1", index: 0, ok: true });
		expect(parseCallback("s:d1:2:n")).toEqual({ kind: "stock", draft: "d1", index: 2, ok: false });
		expect(parseCallback("f:d1:29")).toEqual({ kind: "fee", draft: "d1", fee: 29 });
		expect(parseCallback("p:d1")).toEqual({ kind: "paid", draft: "d1" });
		expect(parseCallback("z:1")).toBeNull();
		expect(parseCallback("f:d1:-5")).toBeNull();
	});
});

describe("chatFor", () => {
	const ids = { admins: "A", staff: "S" };
	it("sends stock checks to Staff", () => expect(chatFor("stock", ids)).toBe("S"));
	it("sends everything else to Admins", () => {
		for (const k of ["fee", "slip", "cod", "handover", "addon", "feedback"] as const) expect(chatFor(k, ids)).toBe("A");
	});
});

describe("buttonChat", () => {
	const ids = { admins: "A", staff: "S" };
	it("takes stock taps only from Staff and money taps only from Admins", () => {
		expect(buttonChat("stock", ids)).toBe("S");
		expect(buttonChat("fee", ids)).toBe("A");
		expect(buttonChat("paid", ids)).toBe("A");
	});
});

describe("paying", () => {
	const d = (o: Partial<Draft>): Draft => ({ id: "x", status: "collecting", items: [], fulfilment: "delivery", address: "Rye B", fee: 10, messenger_name: null, ...o });
	it("parses the COD place button", () => expect(parseCallback("c:abc-1")).toEqual({ kind: "cod", draft: "abc-1" }));
	it("skips the slip for COD at the summary", () => expect(summaryPlan(d({ pay: "cod" }))).toEqual(["receipt", "ai_line", "cod_note", "admin_place"]));
	it("sends TrueMoney's way when they asked for TrueMoney", () => expect(summaryPlan(d({ pay: "truemoney" }))).toEqual(["receipt", "ai_line", "way:truemoney:", "pay_line"]));
	it("sends the PromptPay QR by default", () => expect(summaryPlan(d({}))).toEqual(["receipt", "ai_line", "way:promptpay:qr", "pay_line"]));
	it("sends the PromptPay way they asked for", () => expect(summaryPlan(d({ pay_way: "account" }))).toEqual(["receipt", "ai_line", "way:promptpay:account", "pay_line"]));
	it("sends the KPay account and asks an admin for the kyat amount", () => expect(summaryPlan(d({ pay: "kpay" }))).toEqual(["receipt", "ai_line", "way:kpay:", "kpay_admin", "pay_line"]));
	it("turns COD back to a QR when the place is not on the list", () => expect(summaryPlan(d({ pay: "cod", address: "Bang Na" }))).toEqual(["receipt", "ai_line", "cod_no", "way:promptpay:qr", "pay_line"]));
});

describe("addonTarget", () => {
	const last = (o: object) => ({ id: "o1", number: "ORD-1", status: "pending", ride: null, track: "t", proof: null, ...o });
	it("adds on while the first order is in the kitchen", () => {
		for (const s of ["pending", "preparing", "ready"]) expect(addonTarget(last({ status: s }))).toBe("o1");
	});
	it("starts a new order once the first has left", () => {
		for (const s of ["out_for_delivery", "completed", "cancelled"]) expect(addonTarget(last({ status: s }))).toBeNull();
		expect(addonTarget(null)).toBeNull();
	});
});

describe("feedback", () => {
	it("is hands-free when no person typed during the order", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T09:00:00Z"])).toBe(true));
	it("is not hands-free when an admin typed", () => expect(isHandsFree("2026-12-22T10:00:00Z", "2026-12-22T10:20:00Z", ["2026-12-22T10:05:00Z"])).toBe(false));
	it("parses feedback payloads", () => {
		expect(parseFeedback("fb:abc:down")).toEqual({ draft: "abc", vote: "down" });
		expect(parseFeedback("fb:abc:maybe")).toBeNull();
	});
});

describe("add-on stays honest", () => {
	const d = (o: Partial<Draft>): Draft => ({ id: "x", status: "collecting", items: [], fulfilment: "delivery", address: "Rye B", fee: 0, messenger_name: null, addon_to: "o1", ...o });
	it("drops the add-on and the free fee when the place changes", () =>
		expect(placePatch(d({}), { address: "Bang Na" })).toEqual({ address: "Bang Na", fee: null, addon_to: null }));
	it("asks for a new fee on a normal order when the place changes", () =>
		expect(placePatch(d({ addon_to: null, fee: 20 }), { address: "Bang Na" })).toEqual({ address: "Bang Na", fee: null }));
	it("leaves the draft alone when the place stays", () => expect(placePatch(d({}), { items: [] })).toEqual({ items: [] }));
	it("keeps an add-on only while the first order is still in the kitchen", () => {
		expect(addonStillOpen({ pos_order_status: "ready", delivered_at: null, combined_into: null })).toBe(true);
		expect(addonStillOpen({ pos_order_status: "out_for_delivery", delivered_at: null, combined_into: null })).toBe(false);
		expect(addonStillOpen({ pos_order_status: "pending", delivered_at: null, combined_into: "o9" })).toBe(false);
		expect(addonStillOpen(null)).toBe(false);
	});
});

describe("pickWay", () => {
	const w = (method: string, kind: string, o: object = {}) => ({ method, kind, bank: null, name: null, number: "1", image_path: null, is_default: false, enabled: true, ...o }) as never;
	const ways = [w("promptpay", "account"), w("promptpay", "qr", { is_default: true }), w("truemoney", "phone", { enabled: false }), w("kpay", "qr")];
	it("takes the asked way when it is on", () => expect(pickWay(ways, "promptpay", "account")).toMatchObject({ kind: "account" }));
	it("takes the default when no way is named", () => expect(pickWay(ways, "promptpay")).toMatchObject({ kind: "qr" }));
	it("takes the only way on when there is no default", () => expect(pickWay(ways, "kpay")).toMatchObject({ kind: "qr" }));
	it("gives nothing for a way that is off or missing", () => {
		expect(pickWay(ways, "truemoney", "phone")).toBeNull();
		expect(pickWay(ways, "truemoney")).toBeNull();
		expect(pickWay(ways, "promptpay", "phone")).toBeNull();
	});
});

describe("sameItems", () => {
	it("same dishes, amounts and notes in any order are the same order", () =>
		expect(sameItems([item(), item({ menu_item_id: "b" })], [item({ menu_item_id: "b", stock_ok: true }), item()])).toBe(true));
	it("one more of a dish, a new dish or a new note is a change", () => {
		expect(sameItems([item()], [item({ quantity: 3 })])).toBe(false);
		expect(sameItems([item()], [item(), item({ menu_item_id: "b" })])).toBe(false);
		expect(sameItems([item()], [item({ note: "less spicy" })])).toBe(false);
	});
});

describe("foldAddons", () => {
	const fried = { id: "x", name: "ဝက်ကြော်", price: 59 };
	const zalone = (o = {}) => item({ menu_item_id: "z", name: "ဇလုံ", price: 79, quantity: 1, addons: [fried], ...o });
	const pork = (o = {}) => item({ menu_item_id: "x", name: "ဝက်ကြော်", price: 90, quantity: 1, ...o });

	it("an add-on the customer named rides on its dish at the add-on price, like the POS", () => {
		const out = foldAddons([zalone(), pork()]);
		expect(out).toHaveLength(1);
		expect(out[0].extras).toEqual([{ menu_item_id: "x", name: "ဝက်ကြော်", price: 59, quantity: 1 }]);
		expect(total({ ...base, items: out, fee: 0 })).toBe(79 + 59);
	});
	it("two dishes, two add-ons: one each", () =>
		expect(foldAddons([zalone({ quantity: 2 }), pork({ quantity: 2 })])[0].extras).toEqual([{ menu_item_id: "x", name: "ဝက်ကြော်", price: 59, quantity: 1 }]));
	it("more add-ons than dishes stay their own dishes at their own price", () => expect(foldAddons([zalone(), pork({ quantity: 5 })])).toHaveLength(2));
	it("an add-on waiting on a stock check stays its own dish until the kitchen says yes", () => {
		expect(foldAddons([zalone(), pork({ stock_check: true })])).toHaveLength(2);
		expect(foldAddons([zalone(), pork({ stock_check: true, stock_ok: true })])).toHaveLength(1);
	});
	it("an amount that doesn't split evenly stays its own dish", () => expect(foldAddons([zalone({ quantity: 2 }), pork({ quantity: 3 })])).toHaveLength(2));
	it("a dish on its own stays its own dish", () => expect(foldAddons([pork()])).toEqual([pork()]));
	it("a dish with its add-on folded in needs no add-on question", () =>
		expect(needsAddonQuestion({ ...base, items: foldAddons([zalone(), pork()]) }, foldAddons([zalone(), pork()])[0])).toBe(false));
	it("the summary shows the add-on and its price on the dish line", () =>
		expect(summaryText({ ...base, fulfilment: "pickup", fee: 0, items: foldAddons([zalone(), pork()]) })).toMatch(/➕ ဝက်ကြော်[\s\S]*1 x ฿138 = \*฿138\*/));
});

describe("Delivered for Messenger-bound deliveries (Damian, 2026-12-21)", () => {
	it("a delivery Pillow didn't take: delivered, photo, thanks", () =>
		expect(deliveredPlan({ order_type: "delivery", proof_path: "p.jpg" }, null)).toEqual(["delivered", "photo", "thanks"]));
	it("no photo, no photo step", () => expect(deliveredPlan({ order_type: "delivery", proof_path: null }, null)).toEqual(["delivered", "thanks"]));
	it("nothing for a takeaway Pillow didn't take", () => expect(deliveredPlan({ order_type: "takeaway", proof_path: null }, null)).toEqual([]));
	it("Pillow's hands-free order still asks for feedback", () =>
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: true, feedback: null })).toEqual(["delivered", "thanks", "feedback"]));
	it("no feedback twice, or after a person stepped in", () => {
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: true, feedback: "up" })).toEqual(["delivered", "thanks"]);
		expect(deliveredPlan({ order_type: "delivery", proof_path: null }, { hands_free: false, feedback: null })).toEqual(["delivered", "thanks"]);
	});
});

describe("a half order expires after an hour (Damian, 2026-12-21)", () => {
	const now = new Date("2026-12-21T12:00:00Z");
	const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
	it("collecting, 61 minutes quiet: starts over", () => expect(isStale({ status: "collecting" }, ago(61), now)).toBe(true));
	it("collecting, 59 minutes: carries on", () => expect(isStale({ status: "collecting" }, ago(59), now)).toBe(false));
	it("waiting on the shop never expires", () => {
		for (const status of ["slip_wait", "stock_wait", "fee_wait"]) expect(isStale({ status }, ago(300), now)).toBe(false);
	});
	it("waiting to pay, 2 hours: starts over", () => expect(isStale({ status: "pay_wait" }, ago(120), now)).toBe(true));
	it("no earlier message: carries on", () => expect(isStale({ status: "collecting" }, null, now)).toBe(false));
});

describe("address changed? (Damian, 2026-12-21)", () => {
	it("a bound customer giving another place is asked", () => expect(needsAddressAsk({ bound: true, saved: "Rich Park", given: "Lumpini A" })).toBe(true));
	it("the same place is not asked", () => expect(needsAddressAsk({ bound: true, saved: "Rich Park", given: "rich park condo" })).toBe(false));
	it("a customer not bound is not asked", () => expect(needsAddressAsk({ bound: false, saved: "Rich Park", given: "Lumpini A" })).toBe(false));
	it("no saved address, nothing to ask", () => expect(needsAddressAsk({ bound: true, saved: null, given: "Lumpini A" })).toBe(false));
});

describe("Wrong amount (Damian, 2026-12-21)", () => {
	it("reads the Wrong amount tap", () => expect(parseCallback("w:abc")).toEqual({ kind: "wrong_amount", draft: "abc" }));
});

describe("final review fixes", () => {
	const now = new Date("2026-12-21T12:00:00Z");
	const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
	it("C2: the slip itself never expires a draft waiting to pay", () => expect(isStale({ status: "pay_wait" }, ago(65), now, ["image"])).toBe(false));
	it("C2: nor a payment attachment", () => expect(isStale({ status: "pay_wait" }, ago(65), now, ["payment"])).toBe(false));
	it("C2: a typed line after an hour still starts over", () => expect(isStale({ status: "pay_wait" }, ago(65), now, ["text"])).toBe(true));
	it("C1: a paid draft counts only for 12 hours", () => expect(paidSince(now)).toBe(ago(12 * 60)));
	const item = (id: string, quantity = 1) => ({ menu_item_id: id, name: id, quantity, price: 50, note: null, stock_check: false });
	it("I2: one paid plus two listed leaves one new", () => expect(newItemsOnly([item("fatty", 2)], [item("fatty", 1)])).toEqual([item("fatty", 1)]));
	it("I2: the paid order restated leaves nothing", () => expect(newItemsOnly([item("fatty"), item("samosa")], [item("fatty"), item("samosa")])).toEqual([]));
});

describe("order page stock counts", () => {
	it("parses count buttons", () => {
		expect(parseCallback("q:d1:0:3")).toEqual({ kind: "count", draft: "d1", ask: 0, n: 3 });
		expect(parseCallback("q:d1:2:y")).toEqual({ kind: "count", draft: "d1", ask: 2, n: "yes" });
		expect(parseCallback("q:d1:0:0")).toEqual({ kind: "count", draft: "d1", ask: 0, n: 0 });
		expect(parseCallback("k:s:5b000000-0000-0000-0000-000000000001")).toEqual({ kind: "stock_pick", draft: "", sourceKind: "shared", source: "5b000000-0000-0000-0000-000000000001" });
		expect(parseCallback("s:d1:1:y")).toEqual({ kind: "stock", draft: "d1", index: 1, ok: true });
	});
	it("keeps button data under Telegram's 64 bytes", () => {
		expect(`q:${"5b000000-0000-0000-0000-000000000001"}:12:6`.length).toBeLessThanOrEqual(64);
	});
	it("asks the kitchen with the total needed", () => {
		expect(countQuestion({ name: "Ei Kyar Kway", need: 6, parts: "2 ပဲအီကြာ ×2, 2 မုန့်ဟင်းခါး +" }, "Ma Ma")).toBe(
			"Stock check (order page)\nEi Kyar Kway: 6 needed (2 ပဲအီကြာ ×2, 2 မုန့်ဟင်းခါး +)\nFor Ma Ma. Enough, none, or how many are left?",
		);
		expect(buttonChat("count", { admins: "A", staff: "S" })).toBe("S");
	});
	it("ignores an answer after the customer left", () => {
		expect(countApplies({ status: "stock_wait", source: "page" })).toBe(true);
		expect(countApplies({ status: "approval_wait", source: "page" })).toBe(true);
		for (const status of ["handover", "placed", "pay_wait", "collecting"]) expect(countApplies({ status, source: "page" })).toBe(false);
		expect(countApplies({ status: "stock_wait", source: "chat" })).toBe(false);
	});
	it("reads a typed count", () => {
		expect(parseCount(" 3 ")).toBe(3);
		expect(parseCount("-")).toBe(null);
		expect(parseCount("three")).toBe(undefined);
	});
});

describe("admin cancel taps", () => {
	const id = "0f6a1c2e-1111-4222-8333-944455556666";
	it("reads Cancel and the reason answers", () => {
		expect(parseCallback(`x:${id}`)).toEqual({ kind: "cancel", draft: id });
		expect(parseCallback(`xr:${id}:y`)).toEqual({ kind: "cancel_reason", draft: id, answer: "yes" });
		expect(parseCallback(`xr:${id}:n`)).toEqual({ kind: "cancel_reason", draft: id, answer: "no" });
		expect(parseCallback(`xr:${id}:0`)).toEqual({ kind: "cancel_reason", draft: id, answer: "none" });
	});
	it("only Admins can cancel", () => {
		const ids = { admins: "-1", staff: "-2" };
		expect(buttonChat("cancel", ids)).toBe("-1");
		expect(buttonChat("cancel_reason", ids)).toBe("-1");
	});
	it("the slip message carries only Paid and Cancel, each under Telegram's 64 bytes", () => {
		const row = slipButtons({ id }).inline_keyboard.flat();
		expect(row.map((b) => b.text)).toEqual(["✅ Paid", "❌ Cancel"]);
		for (const b of row) expect(new TextEncoder().encode(b.callback_data).length).toBeLessThanOrEqual(64);
		expect(new TextEncoder().encode(`xr:${id}:0`).length).toBeLessThanOrEqual(64);
	});
});

describe("greetingPicture", () => {
	it("gives the picture only when it is set and switched on", () => {
		expect(greetingPicture({ greeting: { path: "greeting/a.jpg", on: true } })).toBe("greeting/a.jpg");
		expect(greetingPicture({ greeting: { path: "greeting/a.jpg", on: false } })).toBeNull();
		expect(greetingPicture({ greeting: { path: null, on: true } })).toBeNull();
		expect(greetingPicture({})).toBeNull();
	});
});
