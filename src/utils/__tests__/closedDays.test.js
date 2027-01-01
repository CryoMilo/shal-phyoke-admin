import { describe, expect, it } from "vitest";
import { closedEffects, closedMessage, closedNow, effectText, openDay, reopenLine } from "../closedDays";

const openingDays = [1, 2, 3, 4, 5, 6];
const vendors = [
	{ name: "Makro", days: [3, 6], days_before: 1 },
	{ name: "Veg", days: [4], days_before: 1 },
	{ name: "Emergency", days: [], days_before: 1, emergency: true },
];
const says = (from_day, to_day, today, closed = []) => closedEffects({ from_day, to_day }, { closed, openingDays, vendors, today }).map((e) => `${e.vendor}, ${effectText(e)}`);

describe("what a closed time does", () => {
	it("closed today: counted the morning it opens", () =>
		expect(says("2027-01-01", "2027-01-01", "2027-01-01")).toEqual(["Makro, order of Sat 2 Jan: counted that morning, Sat 2 Jan"]));
	it("orders on closed days are skipped", () =>
		expect(says("2027-04-13", "2027-04-15", "2027-01-01")).toEqual(["Makro, order of Wed 14 Apr: skipped", "Veg, order of Thu 15 Apr: skipped"]));
	it("planned ahead: counted the last open day before", () =>
		expect(says("2027-01-08", "2027-01-12", "2027-01-01")).toEqual(["Makro, order of Sat 9 Jan: skipped", "Makro, order of Wed 13 Jan: counted Thu 7 Jan"]));
	it("steps over Sundays and other closed days", () => {
		const closed = [{ from_day: "2027-01-02", to_day: "2027-01-02" }];
		expect(openDay("2027-01-01", 1, { closed, openingDays })).toBe("2027-01-04");
	});
});

describe("what customers read", () => {
	it("Pillow's words, then the day it opens again", () => {
		expect(closedMessage("", "2027-01-02", null)).toBe("ဒီနေ့ ဆိုင်ပိတ်ပါတယ်\nဇန်နဝါရီ 2 ရက် စနေနေ့ မနက် 9:30 မှာ ပြန်ဖွင့်ပါမယ်");
		expect(closedMessage(" ပိတ်ပါတယ် ", "2027-01-02", null)).toMatch(/^ပိတ်ပါတယ်\n/);
	});
	it("follows that day's opening hour", () => {
		expect(reopenLine("2027-01-02", { 6: { from: "17:00" } })).toContain("ညနေ 5:00");
		expect(reopenLine("2027-01-02", null, "en")).toBe("Opens again Sat 2 Jan, 9:30");
	});
	it("closed until the day it opens, in Bangkok", () => {
		const menu = { closed: { from: "2027-01-01", reopen: "2027-01-02" } };
		expect(closedNow(menu, new Date("2027-01-01T23:59:00+07:00"))).toBe(true);
		expect(closedNow(menu, new Date("2027-01-02T00:00:00+07:00"))).toBe(false);
		expect(closedNow({ closed: null })).toBe(false);
	});
});
