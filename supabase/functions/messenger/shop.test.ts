import { describe, expect, it } from "vitest";
import { availableNow, feeFor, hasAmount, language, menuPart, shopState } from "./shop.ts";

const bkk = (iso: string) => new Date(`${iso}+07:00`);
const DAYS = [1, 2, 3, 4, 5, 6];

describe("shopState", () => {
	it("is open 09:30 to 21:30 on an opening day", () => {
		expect(shopState(bkk("2026-12-21T09:29"), DAYS)).toBe("before_open");
		expect(shopState(bkk("2026-12-21T09:30"), DAYS)).toBe("open");
		expect(shopState(bkk("2026-12-21T21:29"), DAYS)).toBe("open");
		expect(shopState(bkk("2026-12-21T21:30"), DAYS)).toBe("after_close");
	});
	it("uses Bangkok's day, not UTC's", () => {
		// 2026-12-19T17:30Z is Saturday in UTC, Sunday 00:30 in Bangkok
		expect(shopState(new Date("2026-12-19T17:30:00Z"), DAYS)).toBe("closed_day");
	});
});

describe("day and night menu", () => {
	it("switches at 18:00", () => {
		expect(menuPart(bkk("2026-12-21T17:59"))).toBe("day");
		expect(menuPart(bkk("2026-12-21T18:00"))).toBe("night");
	});
	it("keeps untagged dishes all day", () => {
		expect(availableNow(null, "night")).toBe(true);
		expect(availableNow(["night"], "day")).toBe(false);
		expect(availableNow(["day", "best-seller"], "day")).toBe(true);
	});
});

describe("feeFor", () => {
	it("knows the nearby places", () => {
		expect(feeFor("Rye condo building B")).toEqual({ place: "Rye B", fee: 10 });
		expect(feeFor("lumpini huamak")).toEqual({ place: "Lumpini Huamak", fee: 20 });
		expect(feeFor("Blitz C room 1203")).toEqual({ place: "Blitz C", fee: 20 });
	});
	it("does not guess near misses", () => {
		expect(feeFor("The Rich")).toEqual({ place: "The Rich", fee: 20 });
		expect(feeFor("Rich Park")).toEqual({ place: "Rich Park", fee: 20 });
		expect(feeFor("Lumpini Huamark")).toBeNull();
		expect(feeFor("Lumpini")).toBeNull(); // which building?
		expect(feeFor("https://maps.app.goo.gl/xyz")).toBeNull();
	});
});

describe("language", () => {
	it("tells English-only, Thai and Burmese apart", () => {
		expect(language("Hi, can I order 2 mohinga?")).toBe("en");
		expect(language("Set A 2 ခု")).toBe("my");
		expect(language("สวัสดีค่ะ")).toBe("th");
		expect(language("👍")).toBe("my"); // nothing to go on: the shop's default
		expect(language("Ko Ko sent a ฿128.00 payment.")).toBe("en"); // ฿ sits in the Thai block but is not Thai
		expect(language("฿79 ရလား")).toBe("my");
	});
});

describe("hasAmount", () => {
	it("finds money amounts", () => {
		for (const t of ["Blitz D is ฿20", "20 baht", "20฿", "၂၀ ဘတ်", "20 ဘတ်", "Total 120 THB", "5000 kyat", "5000 ကျပ်", "20 บาท"]) expect(hasAmount(t), t).toBe(true);
	});
	it("lets plain numbers through", () => {
		for (const t of ["We're closed on 31 Dec", "Rye B", "Set A 2 ခု", "open 9:30"]) expect(hasAmount(t), t).toBe(false);
	});
});
