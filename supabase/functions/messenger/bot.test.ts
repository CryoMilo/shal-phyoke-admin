import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { verifySignature, parseEvents, humanIsHere, menuText, toHistory, APP_ID } from "./bot";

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
			{ kind: "customer", psid: "U1", mid: "m1", text: "မုန့်ဟင်းခါး 2 ပွဲ" },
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
	it("one short line per active dish: names, price, category, search words; nothing else", () => {
		const out = menuText([
			{ name_burmese: "မုန့်ဟင်းခါး", name_english: "Mohinga", price: "59.00", category: "Noodles", aliases: ["mohinga"], is_active: true },
			{ name_burmese: "ပဲကြော်", name_english: "Bean fried", price: 10, category: "Extra", aliases: [], is_active: false },
		]);
		expect(out).toBe("မုန့်ဟင်းခါး | Mohinga | ฿59 | Noodles | mohinga\nပဲကြော် | Bean fried | ฿10 | Extra | SOLD OUT");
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
