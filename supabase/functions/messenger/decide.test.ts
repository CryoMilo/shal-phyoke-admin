import { describe, expect, it } from "vitest";
import { decide, preRead, matchItems, langOf, waitOnce, adminNote, quietFor, parseCallback, followPatch, newItemsOnly, summaryPlan, type Ctx, type Draft, type PayWay } from "./flow.ts";
import { SAY } from "./lines.ts";
import type { Reading } from "./services.ts";

const dish = (name: string, price: number, o: object = {}) => ({ id: name, name_burmese: name, name_english: null, price, aliases: [], is_active: true, requires_stock_check: false, tags: null, ...o });
const nightDish = (name: string) => dish(name, 99, { tags: ["night"] });
const draftAt = (status: string, o: Partial<Draft> = {}): Draft => ({ id: "d1", status, items: [], fulfilment: null, address: null, fee: null, messenger_name: null, ...o });
const ctx = (o: Partial<Ctx> = {}): Ctx => ({
	enabled: true, humanHere: false, text: "မုန့်ဟင်းခါး ရလား", kinds: ["text"], state: "open", part: "day",
	draft: null, lastOrder: null, menuLinks: { day: "https://day", night: "" }, menu: [], name: null, ways: [], ...o,
});
const reading = (o: Partial<Reading> = {}): Reading => ({
	intent: "other", items: [], asked: [], fulfilment: "unknown", address: "", pay: "none", handover: "none", photo: "none", pay_way: "none", reply: "ဟုတ်ကဲ့ပါရှင့်", ...o,
});

describe("preRead", () => {
	it("stays silent and logs when Pillow is off", () => expect(preRead(ctx({ enabled: false }))).toEqual({ do: "silent", log: "off" }));
	it("stays silent while a person is in the chat", () => expect(preRead(ctx({ humanHere: true }))).toEqual({ do: "silent", log: null }));
	it("carries on the draft once switched back on", () => expect(preRead(ctx({ enabled: true, draft: draftAt("collecting") }))).toBeNull());
	it("a sticker alone in the middle of an order is a nod, not a question", () =>
		expect(preRead(ctx({ text: "[image]", kinds: ["sticker"], draft: draftAt("collecting") }))).toEqual({ do: "silent", log: null }));
	it("a sticker alone with no order still goes to a person", () =>
		expect(preRead(ctx({ text: "[image]", kinds: ["sticker"] }))).toMatchObject({ do: "handover", reason: "media" }));
	it("hands Thai over before asking Gemini", () => expect(preRead(ctx({ text: "สวัสดีค่ะ" }))).toMatchObject({ do: "handover", reason: "thai" }));
	it("answers a voice note as Pillow instead of handing over", () => expect(preRead(ctx({ kinds: ["audio"], text: "[audio]" }))).toEqual({ do: "say", text: SAY.my.voiceNote }));
	it("hands a sticker-only message over", () => expect(preRead(ctx({ kinds: ["sticker"], text: "[image]" }))).toMatchObject({ do: "handover", reason: "media" }));
	it("takes a sticker as nothing special while waiting for the slip", () => expect(preRead(ctx({ kinds: ["sticker"], draft: draftAt("pay_wait") }))?.do).not.toBe("slip"));
	it("takes a photo or Messenger payment as the slip while waiting for it", () => {
		expect(preRead(ctx({ kinds: ["image"], draft: draftAt("pay_wait") }))).toEqual({ do: "slip" });
		expect(preRead(ctx({ kinds: ["payment"], draft: draftAt("pay_wait") }))).toEqual({ do: "slip" });
	});
	it("stays silent outside its hours", () => expect(preRead(ctx({ state: "closed" }))).toEqual({ do: "silent", log: null }));
	it("stays silent outside its hours even in Thai", () => expect(preRead(ctx({ state: "closed", text: "สวัสดีค่ะ" }))).toEqual({ do: "silent", log: null }));
	it("finishes an order already started after its hours", () => expect(preRead(ctx({ state: "closed", draft: draftAt("collecting") }))).toBeNull());
});

describe("decide", () => {
	it("hands over when Gemini gave nothing", () => expect(decide(ctx(), null)).toMatchObject({ do: "handover", reason: "unclear" }));
	it("answers a price from the menu, not from Gemini", () =>
		expect(decide(ctx({ menu: [dish("ရှမ်းခေါက်ဆွဲ", 79)] }), reading({ intent: "price", asked: ["ရှမ်းခေါက်ဆွဲ"] }))).toEqual({ do: "say", text: "ရှမ်းခေါက်ဆွဲ 79 ပါရှင့်" }));
	it("answers a nearby fee itself", () => expect(decide(ctx(), reading({ intent: "fee", address: "Rye B" }))).toEqual({ do: "say", text: "Rye B ကို ပို့ခ 10 ပါရှင့်" }));
	it("hands a fee question for elsewhere over when no order is open", () => expect(decide(ctx(), reading({ intent: "fee", address: "Bang Na" }))).toMatchObject({ do: "handover", reason: "fee_question" }));
	it("takes KPay as an order now: the account goes out and an admin sends the kyat amount", () =>
		expect(decide(ctx({ ways: WAYS }), reading({ intent: "order", pay: "kpay" }))).toMatchObject({ do: "order" }));
	it("posts the exchange note", () => expect(decide(ctx({ name: "Ko Ko" }), reading({ handover: "exchange" }))).toMatchObject({ reason: "exchange", note: "Ko Ko ဘတ်လာလဲနေပါတယ်" }));
	it("hands a complaint over", () => expect(decide(ctx(), reading({ handover: "complaint" }))).toMatchObject({ do: "handover", reason: "complaint", say: SAY.my.handover }));
	it("sends the menu for the time of day", () => expect(decide(ctx(), reading({ intent: "menu" }))).toEqual({ do: "say", text: "မနက် 9:30 ကနေ ညနေ ၆:၀၀ နာရီအထိရတဲ့ Menu လေးပါ\nhttps://day" }));
	it("hands over when there is no menu link yet", () => expect(decide(ctx({ part: "night" }), reading({ intent: "menu" }))).toMatchObject({ do: "handover" }));
	it("says who it is when asked", () => expect(decide(ctx(), reading({ intent: "who_are_you" }))).toEqual({ do: "say", text: SAY.my.whoAmI }));
	it("tells the order status with the ride link", () =>
		expect(decide(ctx({ lastOrder: { id: "o1", number: "ORD-1", status: "out_for_delivery", ride: "https://bolt/1", track: "https://t", proof: null } }), reading({ intent: "status" }))).toEqual({
			do: "say", text: "လာပို့နေပါပြီရှင့်\nhttps://bolt/1", proof: false,
		}));
	it("refuses COD outside the list", () => expect(decide(ctx(), reading({ intent: "order", pay: "cod", address: "Bang Na" }))).toEqual({ do: "say", text: SAY.my.codNo }));
	it("cancels an open draft", () => expect(decide(ctx({ draft: draftAt("collecting") }), reading({ intent: "cancel" }))).toEqual({ do: "cancel" }));
	it("passes an order on", () => expect(decide(ctx(), reading({ intent: "order" })).do).toBe("order"));
});

describe("matchItems by time of day", () => {
	it("keeps a night dish out of a day order", () => expect(matchItems([{ name: "ကြက်ကင်" }], [nightDish("ကြက်ကင်")], "day").notNow).toEqual(["ကြက်ကင်"]));
	it("takes it at night", () => expect(matchItems([{ name: "ကြက်ကင်" }], [nightDish("ကြက်ကင်")], "night").items).toHaveLength(1));
});

const way = (method: PayWay["method"], kind: PayWay["kind"], o: Partial<PayWay> = {}): PayWay => ({ method, kind, bank: null, name: "Shal Phyoke", number: "123", image_path: null, is_default: false, enabled: true, ...o });
const WAYS = [way("promptpay", "qr", { is_default: true }), way("promptpay", "account", { bank: "KBank" }), way("promptpay", "phone", { enabled: false }), way("truemoney", "qr", { is_default: true }), way("kpay", "account", { is_default: true })];

describe("decide: ways to pay on request", () => {
	const paying = (o: Partial<Ctx> = {}) => ctx({ ways: WAYS, draft: draftAt("pay_wait", { pay: "promptpay" }), ...o });
	it("sends the bank account when asked while paying", () =>
		expect(decide(paying(), reading({ intent: "pay_method", pay_way: "account" }))).toEqual({ do: "way", method: "promptpay", kind: "account" }));
	it("sends TrueMoney's default way when they ask for TrueMoney", () =>
		expect(decide(paying(), reading({ intent: "pay_method", pay: "truemoney" }))).toEqual({ do: "way", method: "truemoney", kind: "qr" }));
	it("sends the KPay account when they ask for KPay", () =>
		expect(decide(paying(), reading({ intent: "pay_method", pay: "kpay" }))).toEqual({ do: "way", method: "kpay", kind: "account" }));
	it("hands over a way that is switched off", () =>
		expect(decide(paying(), reading({ intent: "pay_method", pay_way: "phone" }))).toMatchObject({ do: "handover", reason: "pay_way_off" }));
	it("hands over a way asked for before paying when it is not set up", () =>
		expect(decide(ctx({ ways: WAYS }), reading({ intent: "order", pay: "truemoney", pay_way: "phone" }))).toMatchObject({ do: "handover", reason: "pay_way_off" }));
	it("drops a Gemini reply that writes an amount", () =>
		expect(decide(ctx(), reading({ intent: "smalltalk", reply: "Total is 120 baht ရှင့်" }))).toMatchObject({ do: "order", reading: { reply: "" } }));
});

describe("Burmese only (Damian, 2026-12-21)", () => {
	it("answers a greeting in Burmese", () => expect(langOf("Hello")).toBe("my"));
	it("hands over in Burmese even to English", () => expect(decide(ctx({ text: "hello?" }), null)).toMatchObject({ do: "handover", say: SAY.my.handover }));
	it("says wait once", () => {
		expect(waitOnce(null, SAY.my.waiting)).toBe(SAY.my.waiting);
		expect(waitOnce("ဟုတ်ကဲ့ပါရှင့်", SAY.my.waiting)).toBe(SAY.my.waiting);
		expect(waitOnce(SAY.my.waiting, SAY.my.waiting)).toBeNull();
	});
});

describe("notes after paying (Damian, 2026-12-21)", () => {
	const lo = (status: string) => ({ id: "o1", number: "ORD-12", status, ride: null, track: "https://t", proof: null });
	it("a note while the slip waits for Paid goes to admins", () =>
		expect(decide(ctx({ paid: { id: "d1", number: null } }), reading({ intent: "note" }))).toEqual({ do: "note" }));
	it("a note while the order is being made goes to admins", () => expect(decide(ctx({ lastOrder: lo("preparing") }), reading({ intent: "note" }))).toEqual({ do: "note" }));
	it("a note on its way out goes to admins", () => expect(decide(ctx({ lastOrder: lo("out_for_delivery") }), reading({ intent: "note" }))).toEqual({ do: "note" }));
	it("a note with nothing paid stays on the order being built", () =>
		expect(decide(ctx({ lastOrder: lo("completed") }), reading({ intent: "note", items: [{ name: "မုန့်ဟင်းခါး", quantity: 1, note: "no chilli" }] })).do).toBe("order"));
	it("names the customer and the order for admins", () => {
		expect(adminNote("Oak", "ORD-12", "no chilli")).toBe("📝 Oak · order ORD-12\nno chilli");
		expect(adminNote(null, null, "x")).toBe("📝 A Messenger customer · waiting for Paid\nx");
	});
});

describe("Take over (Damian, 2026-12-21)", () => {
	it("reads the Take over tap", () => expect(parseCallback("t:abc")).toEqual({ kind: "take", draft: "abc" }));
	it("stays silent on a chat an admin took over", () => expect(preRead(ctx({ takenOver: true }))).toEqual({ do: "silent", log: null }));
	it("keeps quiet while the order is with the shop", () => expect(quietFor([{ status: "placed", order_status: "preparing", delivered_at: null }])).toBe(true));
	it("keeps quiet while the slip waits for Paid", () => expect(quietFor([{ status: "slip_wait", order_status: null, delivered_at: null }])).toBe(true));
	it("quiet ends when the order is delivered", () => expect(quietFor([{ status: "placed", order_status: "completed", delivered_at: "2026-12-21T10:00:00Z" }])).toBe(false));
	it("quiet ends when the order is cancelled", () => expect(quietFor([{ status: "placed", order_status: "cancelled", delivered_at: null }])).toBe(false));
	it("nothing taken over, nothing quiet", () => expect(quietFor([])).toBe(false));
});

describe("more items while a paid order waits (Damian, 2026-12-21)", () => {
	const item = (id: string, quantity = 1, note: string | null = null) => ({ menu_item_id: id, name: id, quantity, price: 50, note, stock_check: false });
	const waiting = { paid: { id: "p1", number: null } };
	it("rides with the paid order: same place, no fee", () =>
		expect(followPatch({ id: "p1", fulfilment: "delivery", address: "Rich Park" })).toEqual({ follows: "p1", fee: 0, fulfilment: "delivery", address: "Rich Park" }));
	it("ignores items already in the paid order", () => expect(newItemsOnly([item("fatty"), item("samosa")], [item("fatty")])).toEqual([item("samosa")]));
	it("subtracts what was paid from a bigger amount", () => expect(newItemsOnly([item("fatty", 2)], [item("fatty")])).toEqual([item("fatty", 1)]));
	it("takes more items as an order", () => expect(decide(ctx(waiting), reading({ intent: "order", items: [{ name: "x", quantity: 1 }] })).do).toBe("order"));
	it("says 30 minutes while the slip waits", () => expect(decide(ctx(waiting), reading({ intent: "status" }))).toEqual({ do: "say", text: SAY.my.eta, proof: false }));
	it("hands a cancel to a person while the slip waits", () => expect(decide(ctx(waiting), reading({ intent: "cancel" }))).toMatchObject({ do: "handover" }));
	it("still answers the menu while the slip waits", () => expect(decide(ctx(waiting), reading({ intent: "menu" })).do).toBe("say"));
});

describe("how long, cancel after paying, complaints (Damian, 2026-12-21)", () => {
	const lo = (status: string) => ({ id: "o1", number: "ORD-9", status, ride: null, track: "https://t/x", proof: null });
	it("how long with no order yet: 30 minutes", () => expect(decide(ctx(), reading({ intent: "status" }))).toEqual({ do: "say", text: SAY.my.eta, proof: false }));
	it("how long once placed: 30 minutes and the tracking link", () =>
		expect(decide(ctx({ lastOrder: lo("preparing") }), reading({ intent: "status" }))).toEqual({ do: "say", text: `${SAY.my.eta}\nhttps://t/x`, proof: false }));
	it("a cancel after paying is a refund for a person", () => {
		const a = decide(ctx({ paid: { id: "p1", number: null }, name: "Oak" }), reading({ intent: "cancel" }));
		expect(a).toMatchObject({ do: "handover", reason: "cancel_paid" });
		expect((a as { note: string }).note).toContain("Refund needed");
	});
	it("a cancel of a placed order is a refund for a person", () =>
		expect(decide(ctx({ lastOrder: lo("preparing"), paid: { id: "o1", number: "ORD-9" } }), reading({ intent: "cancel" }))).toMatchObject({ do: "handover", reason: "cancel_paid" }));
	it("a complaint names the delivered order", () => {
		const a = decide(ctx({ lastOrder: lo("completed"), text: "စမူဆာ မပါလာဘူး" }), reading({ handover: "complaint" }));
		expect(a).toMatchObject({ do: "handover", reason: "complaint" });
		expect((a as { note: string }).note).toContain("ORD-9");
	});
});

describe("a second slip (Damian, 2026-12-21)", () => {
	it("a photo while the slip waits for Paid goes to admins as another slip", () =>
		expect(preRead(ctx({ paid: { id: "p1", number: null }, kinds: ["image"] }))).toEqual({ do: "slip_again" }));
	it("not once the order is placed", () => expect(preRead(ctx({ paid: { id: "o1", number: "ORD-1" }, kinds: ["image"] }))).not.toEqual({ do: "slip_again" }));
});

describe("replay of the 2026-12-20 evening", () => {
	const paid = { paid: { id: "p1", number: null, items: [], fulfilment: "delivery", address: "Rich Park" } };
	it("a Hello is answered in Burmese", () => expect(langOf("Hello")).toBe("my"));
	it("the summary says it's an AI before the way to pay", () => expect(summaryPlan({ pay: "promptpay", fulfilment: "delivery", address: "Rich Park" } as never)[1]).toBe("ai_line"));
	it("'no chilli' after the slip goes to admins", () => expect(decide(ctx(paid), reading({ intent: "note" }))).toEqual({ do: "note" }));
	it("more dishes after the slip are a new order riding with the paid one", () => {
		expect(decide(ctx(paid), reading({ intent: "order", items: [{ name: "ဖက်တီးကြက်", quantity: 2 }] })).do).toBe("order");
		expect(followPatch(paid.paid)).toMatchObject({ follows: "p1", fee: 0, address: "Rich Park" });
	});
});

describe("final review fixes: decide", () => {
	it("I1: a cancel after paying is a refund even when Gemini says paid_change", () =>
		expect(decide(ctx({ paid: { id: "p1", number: null } }), reading({ intent: "cancel", handover: "paid_change" }))).toMatchObject({ reason: "cancel_paid" }));
	it("C2: a slip with no order anywhere goes to a person", () => expect(decide(ctx(), reading({ photo: "slip" }))).toMatchObject({ do: "handover", reason: "slip_no_order" }));
	it("C2: a slip while building an order still goes the normal way", () =>
		expect(decide(ctx({ draft: { id: "d", status: "collecting", items: [], fulfilment: null, address: null, fee: null } as never }), reading({ photo: "slip" })).do).not.toBe("handover"));
});
