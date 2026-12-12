import { describe, it, expect } from "vitest";
import { bahtInBurmese } from "../burmeseWords";

describe("bahtInBurmese", () => {
	it("writes a payslip amount in Burmese words", () => {
		expect(bahtInBurmese(9620)).toBe("ကိုးထောင့်ခြောက်ရာ့နှစ်ဆယ် ဘတ်တိတိ");
	});
	it("uses the creaky tone only when a smaller unit follows", () => {
		expect(bahtInBurmese(3000)).toBe("သုံးထောင် ဘတ်တိတိ");
		expect(bahtInBurmese(110)).toBe("တစ်ရာ့တစ်ဆယ် ဘတ်တိတိ");
	});
	it("handles ten-thousands, lakhs and zero", () => {
		expect(bahtInBurmese(38840)).toBe("သုံးသောင်းရှစ်ထောင့်ရှစ်ရာ့လေးဆယ် ဘတ်တိတိ");
		expect(bahtInBurmese(150000)).toBe("တစ်သိန်းငါးသောင်း ဘတ်တိတိ");
		expect(bahtInBurmese(0)).toBe("သုည ဘတ်");
	});
});
