import { cashNotes, shopDaysIn } from "./payslip";
import { bahtInBurmese } from "./burmeseWords";

// The text of the printed payslip, line by line; print-bridge (payslip.js) only draws it.
// Its font has no ฿, × or ·, so none are used here.
const num = (n) => Number(n).toLocaleString("en-US");
const day = (d, year) => new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year, timeZone: "Asia/Bangkok" });
const half = (n) => (n % 1 ? `${Math.floor(n) || ""}½` : String(n));
const dated = (l) => [day(l.date), l.note].filter(Boolean).join(" - ");

const LINE_TEXT = {
	base: (l, e) => (e.salary != null ? ["လစာ", l.detail] : ["အလုပ်ဆင်းရက်", `${l.days} ရက် x ${num(e.daily_rate)}`]),
	trips: (l) => ["ပို့ဆောင်ခ", `${l.trips} ကြိမ် - အော်ဒါ ${l.orders}`],
	reward: () => ["ရက်မပျက်ဆု"],
	manual: (l) => [l.label],
	absence: (l) => [`${l.absenceKind === "absent" ? "ပျက်ကွက်" : "ခွင့်"}${Number(l.points) === 0.5 ? "၊ နေ့တစ်ဝက်" : ""}`, day(l.date)],
	mistake: (l) => ["အမှားအတွက် နုတ်ငွေ", dated(l)],
	advance: (l) => ["ကြိုတင်ငွေ", dated(l)],
};

/**
 * @param {object} p  a saved payslips row with its `employee`
 * @param {number[]} openingDays
 */
export const payslipSlip = (p, openingDays) => {
	const e = p.employee;
	const month = p.month.slice(0, 7);
	const lines = p.lines ?? [];
	const section = (title, ls) => ({
		title,
		rows: ls.map((l) => {
			const [label, detail] = LINE_TEXT[l.kind](l, e);
			return [label, num(Math.abs(l.amount)), detail ?? null];
		}),
		total: [`${title} စုစုပေါင်း`, num(ls.reduce((n, l) => n + Math.abs(l.amount), 0))],
	});
	const deductions = lines.filter((l) => l.amount < 0);
	const daysOff = (absent) => half(lines.filter((l) => l.kind === "absence" && (l.absenceKind === "absent") === absent).reduce((n, l) => n + Number(l.points), 0));
	const bank = p.pay_method === "bank";
	const { notes, coins } = cashNotes(bank ? 0 : Math.max(0, Number(p.net)));

	return {
		title: "လစာစာရင်း",
		month: new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
		name: e.name,
		job: e.position ?? "",
		rate: e.salary != null ? `${num(e.salary)} / လ` : `${num(e.daily_rate)} / ရက်`,
		sections: [section("ရငွေ", lines.filter((l) => l.amount > 0)), ...(deductions.length ? [section("နုတ်ငွေ", deductions)] : [])],
		net: { title: "အသားတင်လစာ", amount: num(p.net), words: bahtInBurmese(p.net) },
		pay: [["ပေးချေပုံ", bank ? "ဘဏ်လွှဲ" : "ငွေသား"], ...(bank ? [[p.bank_name, `xxx ${String(p.bank_account).slice(-4)}`]] : [])],
		notes: [...notes.map(([v, n]) => `${num(v)} x ${n}`), ...(coins ? [`အကြွေ ${coins}`] : [])],
		paid: ["ပေးသည့်နေ့", p.paid_at ? day(p.paid_at, "numeric") : "-"],
		days: [
			[String(p.working_days ?? shopDaysIn(month, openingDays, e.hire_date)), "ဆိုင်ဖွင့်ရက်"],
			[daysOff(false), "ခွင့်"],
			[daysOff(true), "ပျက်ကွက်"],
		],
		thanks: "အထူးကျေးဇူးတင်ပါတယ်",
		number: `အမှတ် ${p.number}`,
	};
};
