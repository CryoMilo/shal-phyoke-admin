import { describe, expect, it } from "vitest";
import { backLine, SAY, wayText } from "./lines.ts";

describe("ways to pay", () => {
	const w = (kind: string, o: object = {}) => ({ method: "promptpay", kind, bank: "KBank", name: "Shal Phyoke", number: "123-4-56789-0", image_path: null, is_default: false, enabled: true, ...o }) as never;
	it("copies the bank account exactly", () => {
		expect(wayText("my", w("account"))).toBe("KBank 123-4-56789-0 (Shal Phyoke) ကို လွှဲပေးပါရှင့်");
		expect(wayText("en", w("account"))).toBe("Please transfer to KBank 123-4-56789-0 (Shal Phyoke)");
	});
	it("copies the phone number exactly", () => expect(wayText("my", w("phone", { bank: null, number: "081-234-5678" }))).toBe("081-234-5678 (Shal Phyoke) ကို လွှဲပေးပါရှင့်"));
	it("tells a KPay customer an admin sends the kyat amount", () => expect(wayText("my", w("account", { method: "kpay", bank: "KBZ Pay" }))).toContain("ကျပ်"));
});

describe("customer lines (Damian, 2026-12-24)", () => {
	it("says Ready, Out for delivery and the 👎 reply in Damian's words", () => {
		expect(SAY.my.ready).toBe("လာယူလို့ရပါပြီ");
		expect(SAY.my.outForDelivery).toBe("လာပို့နေပါပြီရှင့်");
		expect(SAY.my.feedbackDownReply).toBe("ကျေးဇူးပါရှင့် 🙏🏼 အဆင်ပြေရင် အကြံပြုချက်လေး ရေးပေးသွားပါဦးရှင့်");
	});
	it("Pillow calls itself an Automated Order Taking Assistant, not AI", () => {
		expect(SAY.my.feedbackAsk).toContain("Automated Order Taking Assistant Pillow");
		expect(JSON.stringify(SAY)).not.toMatch(/\bAI\b/);
	});
});

describe("a request sent back to the cart (approved mockup, 2026-12-30)", () => {
	it("names what ran out", () => {
		expect(backLine([{ name: "ဝက်ကြော်", left: 0 }])).toBe("ဝက်ကြော် ကုန်သွားလို့ပါ၊ App မှာ ခြင်းတောင်းလေး ပြင်ပြီး ပြန်ပို့ပေးပါ");
		expect(backLine([{ name: "ဝက်ကြော်", left: 0 }, { name: "လက်ဖက်သုပ်", left: 0 }])).toMatch(/^ဝက်ကြော်၊ လက်ဖက်သုပ် ကုန်သွားလို့ပါ/);
	});
	it("does not say it ran out while some are left", () => expect(backLine([{ name: "ဝက်ကြော်", left: 2 }])).toBe("ဝက်ကြော် မလောက်တော့လို့ပါ၊ App မှာ ခြင်းတောင်းလေး ပြင်ပြီး ပြန်ပို့ပေးပါ"));
});
