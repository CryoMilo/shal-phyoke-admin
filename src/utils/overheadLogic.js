// Monthly overheads: each line counts the higher of its estimate and what's been paid while the
// month runs, and only what was paid once it's over. Unpaid records never count.

const sum = (rows, key) => rows.reduce((t, r) => t + Number(r[key] || 0), 0);

// Staff base pay for the month: monthly salary, or the daily rate over 26 open days (Mon–Sat).
export const salaryEstimate = (staff = []) =>
	staff.filter((e) => e.is_active).reduce((t, e) => t + (e.salary != null ? Number(e.salary) : Number(e.daily_rate || 0) * 26), 0);

const counts = (estimate, paid, finished) => (finished ? paid : Math.max(estimate, paid));

export const overheadMonth = ({ lines = [], records = [], payslips = [], staff = [], finished = false }) => {
	const sectors = ["groceries", "bills"].map((sector) => {
		const rows = lines
			.filter((l) => l.sector === sector)
			.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
			.map((l) => {
				const mine = records.filter((r) => r.line_id === l.id);
				const paidRows = mine.filter((r) => r.paid_date);
				const paid = sum(paidRows, "amount");
				const estimate = Number(l.estimate);
				return {
					...l,
					estimate,
					paid,
					counts: counts(estimate, paid, finished),
					over: paid > estimate,
					left: Math.max(estimate - paid, 0),
					records: mine,
					unpaid: mine.filter((r) => !r.paid_date),
				};
			});
		return { sector, lines: rows, estimate: sum(rows, "estimate"), paid: sum(rows, "paid"), counts: sum(rows, "counts") };
	});
	const estimate = salaryEstimate(staff);
	const paid = sum(payslips, "net");
	const salaries = { estimate, paid, counts: counts(estimate, paid, finished) };
	return {
		sectors,
		salaries,
		total: sectors.reduce((t, s) => t + s.counts, 0) + salaries.counts,
		paid: sectors.reduce((t, s) => t + s.paid, 0) + paid,
		unpaid: sectors.flatMap((s) => s.lines.flatMap((l) => l.unpaid.map((r) => ({ ...r, line: l })))),
	};
};
