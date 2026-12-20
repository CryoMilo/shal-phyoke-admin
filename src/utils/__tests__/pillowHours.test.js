import { describe, it, expect } from "vitest";
import { DEFAULT_HOURS, hoursOf, isAnswering, statusLine, validRange } from "../pillowHours";

// A Bangkok wall-clock time as a Date (Bangkok is UTC+7 all year).
const bkk = (s) => new Date(`${s}:00+07:00`);

describe("Pillow's hours", () => {
	it("start as the shop's: Monday to Saturday 9:30 to 21:30, Sunday off", () => {
		expect(DEFAULT_HOURS[1]).toEqual({ on: true, from: "09:30", to: "21:30" });
		expect(DEFAULT_HOURS[6]).toEqual({ on: true, from: "09:30", to: "21:30" });
		expect(DEFAULT_HOURS[0].on).toBe(false);
	});
	it("a saved day replaces only that day", () => {
		const h = hoursOf({ hours: { 6: { on: true, from: "10:00", to: "20:00" } } });
		expect(h[6].from).toBe("10:00");
		expect(h[1]).toEqual(DEFAULT_HOURS[1]);
		expect(hoursOf(null)).toEqual(DEFAULT_HOURS);
	});
	it("answers from the first minute to just before the last-order time, Bangkok time", () => {
		expect(isAnswering(bkk("2026-12-21T09:29"), DEFAULT_HOURS)).toBe(false); // Monday
		expect(isAnswering(bkk("2026-12-21T09:30"), DEFAULT_HOURS)).toBe(true);
		expect(isAnswering(bkk("2026-12-21T21:29"), DEFAULT_HOURS)).toBe(true);
		expect(isAnswering(bkk("2026-12-21T21:30"), DEFAULT_HOURS)).toBe(false);
	});
	it("stays quiet all day on a day that is off", () => expect(isAnswering(bkk("2026-12-20T12:00"), DEFAULT_HOURS)).toBe(false)); // Sunday
	it("says until when while answering, and when it is back while quiet", () => {
		expect(statusLine(bkk("2026-12-21T12:00"), DEFAULT_HOURS)).toBe("answering now, until 21:30");
		expect(statusLine(bkk("2026-12-20T19:00"), DEFAULT_HOURS)).toBe("quiet now, back Mon 9:30");
		expect(statusLine(bkk("2026-12-21T07:00"), DEFAULT_HOURS)).toBe("quiet now, back today 9:30");
		expect(statusLine(bkk("2026-12-21T22:00"), DEFAULT_HOURS)).toBe("quiet now, back Tue 9:30");
	});
	it("with every day off, says so", () => {
		const off = Object.fromEntries(Object.entries(DEFAULT_HOURS).map(([d, h]) => [d, { ...h, on: false }]));
		expect(statusLine(bkk("2026-12-21T12:00"), off)).toBe("quiet every day");
	});
	it("a day's until must come after its from", () => {
		expect(validRange("09:30", "21:30")).toBe(true);
		expect(validRange("21:30", "09:30")).toBe(false);
		expect(validRange("09:30", "09:30")).toBe(false);
	});
});
