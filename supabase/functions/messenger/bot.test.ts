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
