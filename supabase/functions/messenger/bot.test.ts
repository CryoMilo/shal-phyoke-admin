import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { verifySignature, parseEvents, humanIsHere, menuText, toHistory, systemPrompt, DEFAULT_PERSONALITY, APP_ID } from "./bot";

const sign = (body: string, secret: string) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

describe("verifySignature", () => {
	const body = JSON.stringify({ object: "page", entry: [] });
	it("accepts Meta's signature made with the app secret", async () => {
		expect(await verifySignature(body, sign(body, "s3cret"), "s3cret")).toBe(true);
	});
	it("refuses a wrong secret, a changed body, a missing header or a missing secret", async () => {
		expect(await verifySignature(body, sign(body, "other"), "s3cret")).toBe(false);
		expect(await verifySignature(body + " ", sign(body, "s3cret"), "s3cret")).toBe(false);
		expect(await verifySignature(body, null, "s3cret")).toBe(false);
		expect(await verifySignature(body, sign(body, ""), "")).toBe(false);
	});
});

describe("parseEvents", () => {
	const page = (messaging: unknown[]) => ({ object: "page", entry: [{ id: "PAGE", messaging }] });
	it("a customer's text", () => {
		expect(parseEvents(page([{ sender: { id: "U1" }, recipient: { id: "PAGE" }, message: { mid: "m1", text: "မုန့်ဟင်းခါး 2 ပွဲ" } }]))).toEqual([
			{ kind: "customer", psid: "U1", mid: "m1", text: "မုန့်ဟင်းခါး 2 ပွဲ", kinds: ["text"] },
		]);
	});
	it("a photo or location without text still reaches the bot, named by its type", () => {
		const out = parseEvents(page([{ sender: { id: "U1" }, message: { mid: "m2", attachments: [{ type: "image" }, { type: "location" }] } }]));
		expect(out[0].text).toBe("[image] [location]");
	});
	it("keeps the links of photos (payment slips)", () => {
		const out = parseEvents(page([{ sender: { id: "U1" }, message: { mid: "m5", attachments: [{ type: "image", payload: { url: "https://cdn/slip.jpg" } }] } }]));
		expect(out[0].images).toEqual(["https://cdn/slip.jpg"]);
	});
	const one = (message: object) => parseEvents(page([{ sender: { id: "U1" }, message: { mid: "mx", ...message } }]))[0];
	it("does not treat a sticker as a slip", () => {
		const e = one({ attachments: [{ type: "image", payload: { url: "https://x/s.png", sticker_id: 369239263222822 } }] });
		expect(e.kinds).toEqual(["sticker"]);
		expect(e.images).toBeUndefined();
	});
	it("reads a voice note as audio", () => expect(one({ attachments: [{ type: "audio", payload: { url: "u" } }] }).kinds).toEqual(["audio"]));
	it("keeps the quick-reply payload", () => expect(one({ text: "👍 အဆင်ပြေတယ်", quick_reply: { payload: "fb:abc:up" } }).payload).toBe("fb:abc:up"));
	it("knows Messenger's own payment message", () => {
		expect(one({ text: "Ko Ko sent a ฿\u00a0128.00 payment." }).kinds).toEqual(["payment"]);
		expect(one({ text: "Ko Ko sent a payment." }).kinds).toEqual(["payment"]);
		expect(one({ text: "I sent a photo" }).kinds).toEqual(["text"]);
	});
	it("a reply typed from the Page by a person is 'human', keyed to the customer", () => {
		expect(parseEvents(page([{ sender: { id: "PAGE" }, recipient: { id: "U1" }, message: { mid: "m3", is_echo: true, text: "ok ပါ" } }]))).toEqual([
			{ kind: "human", psid: "U1", mid: "m3", text: "ok ပါ" },
		]);
	});
	it("the echo of the bot's own reply is dropped", () => {
		expect(parseEvents(page([{ sender: { id: "PAGE" }, recipient: { id: "U1" }, message: { mid: "m4", is_echo: true, app_id: Number(APP_ID), text: "hi" } }]))).toEqual([]);
	});
	it("ignores reads, deliveries, reactions and non-page bodies", () => {
		expect(parseEvents(page([{ sender: { id: "U1" }, read: { watermark: 1 } }, { sender: { id: "U1" }, delivery: {} }]))).toEqual([]);
		expect(parseEvents({ object: "instagram", entry: [] })).toEqual([]);
		expect(parseEvents(null)).toEqual([]);
	});
});

describe("humanIsHere", () => {
	const now = new Date("2026-12-21T10:00:00Z");
	it("stays quiet for 30 minutes after a person replies", () => {
		expect(humanIsHere("2026-12-21T09:31:00Z", now)).toBe(true);
		expect(humanIsHere("2026-12-21T09:29:00Z", now)).toBe(false);
		expect(humanIsHere(null, now)).toBe(false);
	});
});

describe("menuText", () => {
	const dish = (o: object) => ({ name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: 69, category: "Noodles", aliases: [], is_active: true, tags: null, ...o });
	it("one line per dish: names, category, search words, whether it's on now; never a price", () => {
		const out = menuText([dish({ aliases: ["mohinga"] }), dish({ name_burmese: "ပဲကြော်", name_english: "Bean fried", price: 10, category: "Extra", is_active: false })], "day");
		expect(out).toBe("မုန့်ဟင်းခါး | Mohinga | Noodles | mohinga | NOW\nပဲကြော် | Bean fried | Extra |  | SOLD OUT");
		expect(out).not.toMatch(/฿|69/);
	});
	it("a dish held out by a shared item reads SOLD OUT too", () => {
		expect(menuText([dish({ out_by: ["ကြက်ပေါင်"] })], "day")).toBe("မုန့်ဟင်းခါး | Mohinga | Noodles |  | SOLD OUT");
	});
	it("marks a night dish NOT NOW in the day", () => {
		expect(menuText([dish({ tags: ["night"] })], "day")).toContain("NOT NOW (night menu)");
	});
	it("lists a set's contents and a dish's add-ons", () => {
		const out = menuText([dish({ set: ["ကြက်ဥ", "ထမင်း"], extras: [{ id: "x1", name: "ပဲကြော်", price: 10 }, { id: "x2", name: "ငါးဖယ်", price: 15 }] })], "day");
		expect(out).toContain("SET: ကြက်ဥ, ထမင်း");
		expect(out).toContain("add-ons: ပဲကြော်, ငါးဖယ်");
		expect(out).not.toMatch(/10|15/);
	});
});

describe("systemPrompt", () => {
	it("names Pillow and forbids amounts", () => {
		const p = systemPrompt("");
		expect(p).toContain("Pillow");
		expect(p).toMatch(/never write an amount/i);
	});
	it("uses the admins' personality but keeps the locked rules", () => {
		const p = systemPrompt("", { personality: "Be cheerful.", notes: "" });
		expect(p).toContain("Be cheerful.");
		expect(p).not.toContain(DEFAULT_PERSONALITY);
		expect(p).toMatch(/never write an amount/i);
		expect(p).toContain('intent "who_are_you"');
	});
	it("falls back to the default personality when it is blank", () => expect(systemPrompt("", { personality: "  ", notes: "" })).toContain(DEFAULT_PERSONALITY));
	it("adds the shop notes, unless they carry an amount", () => {
		expect(systemPrompt("", { personality: "", notes: "Closed on 31 Dec." })).toContain("Closed on 31 Dec.");
		expect(systemPrompt("", { personality: "", notes: "Blitz D is ฿20" })).not.toContain("Blitz D");
	});
});

describe("toHistory", () => {
	it("customer turns are 'user'; the bot's and a person's replies are 'model'", () => {
		expect(
			toHistory([
				{ role: "customer", text: "hi" },
				{ role: "bot", text: "မင်္ဂလာပါ" },
				{ role: "human", text: "ok" },
			]),
		).toEqual([
			{ role: "user", parts: [{ text: "hi" }] },
			{ role: "model", parts: [{ text: "မင်္ဂလာပါ" }] },
			{ role: "model", parts: [{ text: "ok" }] },
		]);
	});
});
