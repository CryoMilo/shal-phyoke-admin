import { describe, expect, it } from "vitest";
import { SAY, feeText, priceText, statusText, exchangeNote, menuLinkText, notNowText, addonNote } from "./lines.ts";

describe("lines", () => {
	it("writes prices from the numbers it is given", () => {
		expect(priceText("my", [{ name: "ရှမ်းခေါက်ဆွဲ", price: 79 }])).toBe("ရှမ်းခေါက်ဆွဲ 79 ပါရှင့်");
		expect(priceText("en", [{ name: "ရှမ်းခေါက်ဆွဲ", english: "Shan noodles", price: 79 }])).toBe("Shan noodles is ฿79");
	});
	it("writes the fee for a place", () => {
		expect(feeText("my", "Rye B", 10)).toBe("Rye B ကို ပို့ခ 10 ပါရှင့်");
	});
	it("shows the ride link once the order is out", () => {
		expect(statusText("my", "out_for_delivery", "T", "https://bolt.eu/r/1")).toContain("https://bolt.eu/r/1");
		expect(statusText("my", "pending", "https://x/track/t", null)).toContain("https://x/track/t");
	});
	it("posts the exchange note with the name", () => {
		expect(exchangeNote("Ko Ko")).toBe("Ko Ko ဘတ်လာလဲနေပါတယ်");
	});
	it("writes the menu link, the not-now line and the add-on note", () => {
		expect(menuLinkText("my", "day", "L")).toBe("မနက် 9:30 ကနေ ညနေ ၆:၀၀ နာရီအထိရတဲ့ Menu လေးပါ\nL");
		expect(notNowText("my", "ကြက်ပေါင်းဆီချက်", "day")).toBe("ကြက်ပေါင်းဆီချက်က ညနေ ၆ အထိပဲ ရတာပါရှင့်");
		expect(addonNote("ORD-12")).toBe("[add-on] combine into #ORD-12");
	});
	it("follows the reply rules in every Burmese line", () => {
		for (const t of Object.values(SAY.my).filter((v) => typeof v === "string") as string[]) {
			expect(t).not.toMatch(/။|အမ|ညီမ|အကို/);
		}
	});
	it("has an English line for every Burmese one", () => {
		expect(Object.keys(SAY.en).sort()).toEqual(Object.keys(SAY.my).sort());
	});
});
