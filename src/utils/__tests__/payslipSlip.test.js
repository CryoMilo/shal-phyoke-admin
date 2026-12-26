import { describe, expect, it } from "vitest";
import { payslipSlip } from "../payslipSlip";

// Made-up people, the ones in the approved mockup.
const hnin = { name: "Ma Hnin", position: "Kitchen", salary: 15000, daily_rate: null, hire_date: "2026-02-01" };
const thu = { name: "Ko Thu", position: "Delivery", salary: null, daily_rate: 450, hire_date: "2026-05-10" };
const cash = {
	number: "PS-2026-11-003",
	month: "2026-11-01",
	pay_method: "cash",
	paid_at: "2026-11-30T10:00:00+00:00",
	working_days: null,
	net: "13020.00",
	employee: hnin,
	lines: [
		{ kind: "base", label: "Monthly salary", detail: null, amount: 15000 },
		{ kind: "absence", date: "2026-11-12", absenceKind: "day_off", points: 1, deducted: true, amount: -500 },
		{ kind: "absence", date: "2026-11-20", absenceKind: "day_off", points: 0.5, deducted: false, amount: 0 },
		{ kind: "trips", trips: 14, orders: 28, amount: 280 },
		{ kind: "reward", earned: false, on: false, amount: 0 },
		{ kind: "manual", label: "အချိန်ပိုကြေး", amount: 300 },
		{ kind: "advance", date: "2026-11-15", note: "အိမ်လခ", amount: -2000 },
		{ kind: "mistake", date: "2026-11-18", note: "အော်ဒါမှားပို့", amount: -60 },
	],
};
const bank = {
	...cash,
	number: "PS-2026-11-004",
	pay_method: "bank",
	bank_name: "KBank",
	bank_account: "0000001234",
	net: 13070,
	employee: thu,
	lines: [
		{ kind: "base", days: 25, amount: 11250 },
		{ kind: "trips", trips: 41, orders: 82, amount: 820 },
		{ kind: "reward", earned: true, on: true, amount: 1000 },
	],
};
const week = [1, 2, 3, 4, 5, 6];

describe("payslipSlip", () => {
	it("writes the cash slip as in the mockup", () => {
		expect(payslipSlip(cash, week)).toEqual({
			title: "လစာစာရင်း",
			month: "November 2026",
			name: "Ma Hnin",
			job: "Kitchen",
			rate: "15,000 / လ",
			sections: [
				{
					title: "ရငွေ",
					rows: [
						["လစာ", "15,000", null],
						["ပို့ဆောင်ခ", "280", "14 ကြိမ် - အော်ဒါ 28"],
						["အချိန်ပိုကြေး", "300", null],
					],
					total: ["ရငွေ စုစုပေါင်း", "15,580"],
				},
				{
					title: "နုတ်ငွေ",
					rows: [
						["ခွင့်", "500", "12 Nov"],
						["ကြိုတင်ငွေ", "2,000", "15 Nov - အိမ်လခ"],
						["အမှားအတွက် နုတ်ငွေ", "60", "18 Nov - အော်ဒါမှားပို့"],
					],
					total: ["နုတ်ငွေ စုစုပေါင်း", "2,560"],
				},
			],
			net: { title: "အသားတင်လစာ", amount: "13,020", words: "တစ်သောင်းသုံးထောင့်နှစ်ဆယ် ဘတ်တိတိ" },
			pay: [["ပေးချေပုံ", "ငွေသား"]],
			notes: ["1,000 x 13", "20 x 1"],
			paid: ["ပေးသည့်နေ့", "30 Nov 2026"],
			days: [
				["25", "ဆိုင်ဖွင့်ရက်"],
				["1½", "ခွင့်"],
				["0", "ပျက်ကွက်"],
			],
			thanks: "အထူးကျေးဇူးတင်ပါတယ်",
			number: "အမှတ် PS-2026-11-003",
		});
	});

	it("shows only the last 4 digits of the account, and no empty deductions", () => {
		const s = payslipSlip(bank, week);
		expect(s.sections).toHaveLength(1);
		expect(s.sections[0].rows[0]).toEqual(["အလုပ်ဆင်းရက်", "11,250", "25 ရက် x 450"]);
		expect(s.pay).toEqual([["ပေးချေပုံ", "ဘဏ်လွှဲ"], ["KBank", "xxx 1234"]]);
		expect(s.notes).toEqual([]);
		expect(JSON.stringify(s)).not.toContain("0000001234");
	});

	it("takes the saved working days, a missing note, no job, not paid yet, and coins", () => {
		const s = payslipSlip(
			{ ...cash, working_days: 20, paid_at: null, net: 37, employee: { ...hnin, position: null }, lines: [{ kind: "absence", date: "2026-11-02", absenceKind: "absent", points: 0.5, deducted: true, amount: -250 }, { kind: "mistake", date: "2026-11-03", note: null, amount: -5 }] },
			week,
		);
		expect(s.days.map((d) => d[0])).toEqual(["20", "0", "½"]);
		expect(s.sections[1].rows).toEqual([["ပျက်ကွက်၊ နေ့တစ်ဝက်", "250", "2 Nov"], ["အမှားအတွက် နုတ်ငွေ", "5", "3 Nov"]]);
		expect(s.job).toBe("");
		expect(s.paid[1]).toBe("-");
		expect(s.notes).toEqual(["20 x 1", "အကြွေ 17"]);
	});

	it("lists no notes when nothing is left to pay", () => {
		expect(payslipSlip({ ...cash, net: -120 }, week).notes).toEqual([]);
	});
});
