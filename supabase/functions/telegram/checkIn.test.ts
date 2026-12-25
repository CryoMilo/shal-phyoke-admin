import { describe, expect, it } from "vitest";
import { approveButton, approvedId, checkInText, type CheckIn } from "./checkIn.ts";

const id = "11111111-2222-3333-4444-555555555555";
const base: CheckIn = {
	id, kind: "in", at: "2026-12-25T01:57:00Z", status: "waiting", added: false, at_shop: true, distance_m: 12, other_phone: false,
	photo_path: "h/a.jpg", decided_name: null, decided_at: null, person: { name: "Phyo Phyo" }, helper: { name: "Hnin Hnin" }, owner: null,
};
const own = { ...base, photo_path: null, helper: null, at_shop: false, distance_m: 240 };

describe("check-in messages", () => {
	it("a photo from a coworker", () => {
		expect(checkInText(base)).toBe("<b>Phyo Phyo · Check in · 08:57</b>\nHelped by Hnin Hnin\nAt the shop");
	});
	it("after Approve", () => {
		expect(checkInText({ ...base, status: "ok", decided_name: "Damian", decided_at: "2026-12-25T02:01:00Z" })).toBe(
			"<b>Phyo Phyo · Check in · 08:57</b>\nHelped by Hnin Hnin\nAt the shop\n<b>Approved by Damian, 09:01</b>",
		);
	});
	it("a normal check-in that didn't pass", () => {
		expect(checkInText(own)).toBe("<b>Phyo Phyo · Check in · 08:57</b>\nOn their own phone\nAbout 240 m away");
		expect(checkInText({ ...own, distance_m: 4012 })).toContain("About 4 km away");
		expect(checkInText({ ...own, distance_m: null })).toContain("Location not shared");
	});
	it("on someone else's phone, where no place was asked", () => {
		const theirs = { ...own, other_phone: true, distance_m: null, at_shop: null, owner: { name: "Ko Zin" } };
		expect(checkInText(theirs)).toBe("<b>Phyo Phyo · Check in · 08:57</b>\nOn Ko Zin’s phone");
		expect(checkInText({ ...theirs, owner: null })).toContain("On another phone");
	});
	it("declined, or a time typed over it", () => {
		const done = { decided_name: "boss", decided_at: "2026-12-25T02:01:00Z" };
		expect(checkInText({ ...own, ...done, status: "declined" })).toContain("<b>Declined by boss, 09:01</b>");
		expect(checkInText({ ...own, ...done, status: "ok", added: true })).toBe("<b>Phyo Phyo · Check in · 08:57</b>\n<b>Time added by boss, 09:01</b>");
	});
	it("escapes names, and says when the photo is missing", () => {
		expect(checkInText({ ...base, person: { name: "<b>A&B" } })).toContain("&lt;b&gt;A&amp;B · Check in");
		expect(checkInText(base, true)).toContain("The photo didn’t load. See it in Employees › Check-ins");
	});
});

describe("the Approve button", () => {
	const tap = (data: string, chat: number) => ({ data, message: { chat: { id: chat } } });
	it("carries the request, within Telegram's 64 bytes", () => {
		const { callback_data } = approveButton(id);
		expect(callback_data.length).toBeLessThanOrEqual(64);
		expect(approvedId(tap(callback_data, -100), "-100")).toBe(id);
	});
	it("counts only from the Admins group", () => {
		expect(approvedId(tap(`checkin:${id}`, -200), "-100")).toBeNull();
		expect(approvedId(tap(`checkin:${id}`, -100), undefined)).toBeNull();
		expect(approvedId({ data: `checkin:${id}` }, "-100")).toBeNull();
		expect(approvedId(tap("other:1", -100), "-100")).toBeNull();
		expect(approvedId(undefined, "-100")).toBeNull();
	});
});
