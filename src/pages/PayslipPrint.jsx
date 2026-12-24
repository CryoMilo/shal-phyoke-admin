import { useParams } from "@tanstack/react-router";
import "@fontsource/noto-sans-myanmar/400.css";
import "@fontsource/noto-sans-myanmar/700.css";
import { usePayslip } from "../queries/employees";
import { useStaffAccess } from "../queries/settings";
import { cashNotes, daysInMonth, shopDaysIn } from "../utils/payslip";
import { bahtInBurmese } from "../utils/burmeseWords";
import { formatBaht } from "../utils/money";
import { DEFAULT_OPENING_DAYS } from "../constants";

// The payslip as an A4 page, in Burmese. Ctrl/Cmd+P saves it as a PDF.
const date = (d) => (d ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }) : "—");
const num = (n) => Number(n).toLocaleString("en-US");
const half = (p) => (Number(p) === 0.5 ? "½" : String(p));

const LINE_TEXT = {
	base: (l, e) => (e.salary != null ? ["လစာ", l.detail] : ["အလုပ်ဆင်းရက်", `${l.days} ရက် × ฿${num(e.daily_rate)}`]),
	trips: (l) => ["ပို့ဆောင်ခ", `${l.trips} ကြိမ် · အော်ဒါ ${l.orders}`],
	reward: () => ["ရက်မပျက်ဆု", null],
	manual: (l) => [l.label, null],
	absence: (l) => [`${l.absenceKind === "absent" ? "ပျက်ကွက်" : "ခွင့်"}${Number(l.points) === 0.5 ? "၊ နေ့တစ်ဝက်" : ""}`, date(l.date)],
	mistake: (l) => ["အမှားအတွက် နုတ်ငွေ", [date(l.date), l.note].filter(Boolean).join(" · ")], // draft
	advance: (l) => ["ကြိုတင်ငွေ", [date(l.date), l.note].filter(Boolean).join(" · ")],
};

const Rows = ({ lines, employee }) =>
	lines.map((l, i) => {
		const [label, detail] = LINE_TEXT[l.kind](l, employee);
		return (
			<tr key={i}>
				<td>
					{label}
					{detail && <small>{detail}</small>}
				</td>
				<td className="amt">{num(Math.abs(l.amount))}</td>
			</tr>
		);
	});

const PayslipPrint = () => {
	const { payslipId } = useParams({ strict: false });
	const q = usePayslip(payslipId);
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;
	if (q.isError) return <p style={{ padding: 24 }}>Couldn't open this payslip.</p>;
	if (!q.data) return <p style={{ padding: 24 }}>Loading…</p>;

	const p = q.data;
	const e = p.employee;
	const month = p.month.slice(0, 7);
	const lines = p.lines ?? [];
	const earnings = lines.filter((l) => l.amount > 0);
	const deductions = lines.filter((l) => l.amount < 0);
	const absences = lines.filter((l) => l.kind === "absence");
	const sumOf = (ls) => ls.reduce((n, l) => n + Math.abs(l.amount), 0);
	const shopDays = p.working_days ?? shopDaysIn(month, openingDays, e.hire_date);
	const perfect = lines.find((l) => l.kind === "reward")?.earned;
	const offDays = absences.filter((a) => a.absenceKind !== "absent").reduce((n, a) => n + a.points, 0);
	const absentDays = absences.filter((a) => a.absenceKind === "absent").reduce((n, a) => n + a.points, 0);
	const { notes, coins } = cashNotes(Number(p.net));
	const bank = p.pay_method === "bank";
	const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;

	return (
		<div className="slip-wrap">
			<style>{CSS}</style>
			<div className="no-print bar">
				<button type="button" onClick={() => window.print()}>
					Print / Save as PDF
				</button>
			</div>
			<article className="page">
				<header>
					<div className="shop">
						<img src="/logo.svg" alt="" />
						<div>
							<b>Shal Phyoke</b>
							<small>Burmese food · Bangkok</small>
						</div>
					</div>
					<div className="title">
						<h1>လစာစာရင်း</h1>
						<div>{new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>
						<small>အမှတ် {p.number}</small>
						{p.status === "paid" && <span className="stamp">ပေးပြီး</span>}
					</div>
				</header>

				<section className="two">
					<dl>
						<h2>ဝန်ထမ်း</h2>
						<dt>အမည်</dt>
						<dd>{e.name}</dd>
						<dt>ရာထူး</dt>
						<dd>{e.position || "—"}</dd>
						<dt>လစာနှုန်း</dt>
						<dd>{e.salary != null ? `฿${num(e.salary)} / လ` : `฿${num(e.daily_rate)} / ရက်`}</dd>
						<dt>အလုပ်စဝင်သည့်နေ့</dt>
						<dd>{date(e.hire_date)}</dd>
					</dl>
					<dl>
						<h2>လစာကာလ</h2>
						<dt>ကာလ</dt>
						<dd>
							{date(`${month}-01`)} – {date(last)}
						</dd>
						<dt>ဆိုင်ဖွင့်ရက်</dt>
						<dd>{shopDays}</dd>
						<dt>ပေးသည့်နေ့</dt>
						<dd>{date(p.paid_at)}</dd>
						<dt>ပေးချေပုံ</dt>
						<dd>{bank ? `ဘဏ်လွှဲ · ${p.bank_name} ••• ${String(p.bank_account).slice(-4)}` : "ငွေသား"}</dd>
					</dl>
				</section>

				<section className="two">
					<table>
						<thead>
							<tr>
								<th>ရငွေ</th>
								<th className="amt">฿</th>
							</tr>
						</thead>
						<tbody>
							<Rows lines={earnings} employee={e} />
						</tbody>
						<tfoot>
							<tr>
								<td>ရငွေ စုစုပေါင်း</td>
								<td className="amt">{num(sumOf(earnings))}</td>
							</tr>
						</tfoot>
					</table>
					<table>
						<thead>
							<tr>
								<th>နုတ်ငွေ</th>
								<th className="amt">฿</th>
							</tr>
						</thead>
						<tbody>
							<Rows lines={deductions} employee={e} />
						</tbody>
						<tfoot>
							<tr>
								<td>နုတ်ငွေ စုစုပေါင်း</td>
								<td className="amt">{num(sumOf(deductions))}</td>
							</tr>
						</tfoot>
					</table>
				</section>

				<section className="net">
					<div>
						<span>အသားတင်လစာ</span>
						<small>
							{num(sumOf(earnings))} − {num(sumOf(deductions))}
						</small>
					</div>
					<b>{formatBaht(p.net)}</b>
				</section>
				<p className="words">{bahtInBurmese(p.net)}</p>

				<section className="two">
					<div className="box">
						<h2>တက်ရောက်မှု</h2>
						<div className="facts">
							<span>
								<b>{shopDays}</b>ဆိုင်ဖွင့်ရက်
							</span>
							<span>
								<b>{half(offDays)}</b>ခွင့်
							</span>
							<span>
								<b>{half(absentDays)}</b>ပျက်ကွက်
							</span>
							<span>
								<b>{perfect ? "✓" : "—"}</b>ရက်မပျက်
							</span>
						</div>
					</div>
					<div className="box">
						{bank ? (
							<>
								<h2>ဘဏ်လွှဲ</h2>
								<p>
									{p.bank_name}
									<br />
									{p.bank_account} · {e.name}
								</p>
							</>
						) : (
							<>
								<h2>ငွေသားစာအိတ်</h2>
								<p>
									{notes
										.filter(([, n]) => n)
										.map(([v, n]) => `${n} × ฿${num(v)}`)
										.join(" · ")}
									{coins ? ` · ฿${coins} အကြွေ` : ""}
								</p>
							</>
						)}
					</div>
				</section>
				{absences.some((a) => !a.deducted) && <p className="note">ခွင့်လွှတ်ထားသော ရက်များကို လစာမှ မနုတ်ပါ။ သို့သော် ခွင့် သို့မဟုတ် ပျက်ကွက်ရက် ရှိပါက ရက်မပျက်ဆု မရပါ။</p>}

				<section className="sign">
					<span>ပေးသူ (ဆိုင်)</span>
					<span>လက်ခံသူ (ဝန်ထမ်း)</span>
				</section>
				<footer>
					<span>Shal Phyoke admin · {date(p.generated_at)}</span>
					{p.edited_after_paid_at && <span>ပေးပြီးနောက် ပြင်ဆင်ထားသည် · {date(p.edited_after_paid_at)}</span>}
				</footer>
			</article>
		</div>
	);
};

const CSS = `
.slip-wrap{background:#eee;min-height:100vh;padding:16px;font-family:"Noto Sans Myanmar",system-ui,sans-serif;color:#1f1a14}
.slip-wrap .bar{max-width:210mm;margin:0 auto 12px;display:flex;justify-content:flex-end}
.slip-wrap .bar button{padding:10px 16px;border-radius:10px;border:0;background:oklch(85% .199 91.9);font:inherit;font-weight:700;cursor:pointer}
.page{background:#fff;max-width:210mm;min-height:297mm;margin:0 auto;padding:14mm;box-sizing:border-box;font-size:12.5px;line-height:1.7}
.page header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1f1a14;padding-bottom:10px;margin-bottom:14px}
.page .shop{display:flex;gap:10px;align-items:center}.page .shop img{width:44px;height:44px}.page .shop b{display:block;font-size:17px}.page small{display:block;color:#6b6257;font-size:11px}
.page .title{text-align:right;position:relative}.page h1{margin:0;font-size:22px}
.page .stamp{position:absolute;right:0;top:100%;margin-top:6px;border:2px solid #2c8073;color:#2c8073;font-weight:700;padding:0 10px;border-radius:6px;transform:rotate(-6deg)}
.page .two{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:14px}
.page h2{font-size:12px;margin:0 0 4px;text-transform:uppercase;color:#6b6257;grid-column:1/-1}
.page dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:0}.page dt{color:#6b6257}.page dd{margin:0;font-weight:700}
.page table{width:100%;border-collapse:collapse}.page th,.page td{padding:5px 0;border-bottom:1px solid #e5e0d8;text-align:left;vertical-align:top}
.page th{font-size:12px;color:#6b6257}.page .amt{text-align:right;font-variant-numeric:tabular-nums}.page tfoot td{font-weight:700;border-bottom:0;border-top:2px solid #1f1a14}
.page .net{display:flex;justify-content:space-between;align-items:center;border:2px solid #1f1a14;border-radius:10px;padding:10px 16px}.page .net span{font-weight:700;font-size:15px}.page .net b{font-size:28px;font-variant-numeric:tabular-nums}
.page .words{margin:6px 0 16px;font-weight:700}
.page .box{border:1px solid #e5e0d8;border-radius:10px;padding:10px 12px}.page .box p{margin:0}
.page .facts{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:11px}.page .facts b{display:block;font-size:18px}
.page .note{font-size:11px;color:#6b6257}
.page .sign{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:48px}.page .sign span{border-top:1px solid #1f1a14;padding-top:4px;text-align:center}
.page footer{display:flex;justify-content:space-between;margin-top:24px;font-size:10px;color:#6b6257}
@media print{@page{size:A4;margin:0}.slip-wrap{background:#fff;padding:0}.no-print{display:none}.page{box-shadow:none;margin:0}}
`;

export default PayslipPrint;
