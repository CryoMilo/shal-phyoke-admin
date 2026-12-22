import { describe, expect, it } from "vitest";
import { SAY, feeText, priceText, statusText, exchangeNote, menuLinkText, notNowText, addonNote, wayText, kpayNote, addonText } from "./lines.ts";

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
	it("order request lines (2026-12-22): the default cancel reason, and no ရှင့် or ။ in new lines", () => {
		expect(SAY.en.notServing).toBe("Sorry we are not able to serve now");
		for (const k of ["approved", "notServing", "payExpired"] as const) expect(SAY.my[k]).not.toMatch(/ရှင့်|။/);
	});
	it("has an English line for every Burmese one", () => {
		expect(Object.keys(SAY.en).sort()).toEqual(Object.keys(SAY.my).sort());
	});
});

describe("ways to pay", () => {
	const w = (kind: string, o: object = {}) => ({ method: "promptpay", kind, bank: "KBank", name: "Shal Phyoke", number: "123-4-56789-0", image_path: null, is_default: false, enabled: true, ...o }) as never;
	it("copies the bank account exactly", () => {
		expect(wayText("my", w("account"))).toBe("KBank 123-4-56789-0 (Shal Phyoke) ကို လွှဲပေးပါရှင့်");
		expect(wayText("en", w("account"))).toBe("Please transfer to KBank 123-4-56789-0 (Shal Phyoke)");
	});
	it("copies the phone number exactly", () => expect(wayText("my", w("phone", { bank: null, number: "081-234-5678" }))).toBe("081-234-5678 (Shal Phyoke) ကို လွှဲပေးပါရှင့်"));
	it("tells a KPay customer an admin sends the kyat amount", () => expect(wayText("my", w("account", { method: "kpay", bank: "KBZ Pay" }))).toContain("ကျပ်"));
	it("asks admins for the kyat amount", () => expect(kpayNote("Ko Ko")).toBe("[KPay] Ko Ko is paying by KPay: send the MMK amount in the chat"));
});

describe("addonText", () => {
	const it2 = { name: "မုန့်ဟင်းခါး", english: "Mohinga", addons: [{ id: "x1", name: "ပဲကြော်", price: 10 }, { id: "x2", name: "အိုးဘဲဥ", price: 15 }] };
	it("asks which add-on, with prices from the menu and a no-add-on choice", () => {
		expect(addonText("my", it2)).toBe("မုန့်ဟင်းခါးမှာ ဘာထည့်ဦးမလဲရှင့်\nပဲကြော် +10\nအိုးဘဲဥ +15\nဘာမှမထည့်ပါဘူး");
		expect(addonText("en", it2)).toBe("Anything to add to your Mohinga?\nပဲကြော် +฿10\nအိုးဘဲဥ +฿15\nNo add-ons");
	});

	it("the hours line says last orders are at 9:30 PM", () => {
		expect(SAY.my.hours).toContain("9:30PM");
		expect(SAY.en.hours).toContain("last orders 9:30 PM");
	});
});

describe("AI line before paying (Damian, 2026-12-21)", () => {
	it("is Damian's words exactly", () =>
		expect(SAY.my.aiNote).toBe("အခု order လက်ခံပေးနေတဲ့ တာက Shal Phyoke ရဲ့ AI assistant, Pillow ဖြစ်ပါတယ်ရှင့်\n\nPillow က AI ဖြစ်လို့ မှားနိုင်ပါတယ်ရှင့်\nငွေမလွှဲခင် order လေးပြန်စစ်ပေးပါရှင်"));
});

describe("Wrong amount line", () => {
	it("never names an amount", () => expect(/[0-9၀-၉]/.test(SAY.my.wrongAmount)).toBe(false));
	it("is Damian's draft copy", () => expect(SAY.my.wrongAmount).toBe("Slip ထဲက ငွေပမာဏ order နဲ့ မကိုက်ညီလို့ပါရှင့်\nဆိုင်ကနေ ခဏနေ ပြန်ဆက်သွယ်ပေးပါမယ်ရှင့်"));
});
