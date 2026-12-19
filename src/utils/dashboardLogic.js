// The Dashboard's money maths (docs/overhaul/2026-12-19-dashboard-design.md). Overheads come from
// overheadMonth so the Dashboard and the Overheads page always agree.

const SECTOR = { groceries: "Groceries", bills: "Bills" };

// % change, rounded; null when there is nothing to compare against.
export const deltaPct = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);

export const cumulative = (values) => {
	let t = 0;
	return values.map((v) => (t += Number(v) || 0));
};

// What the estimate is based on: today isn't over, so an open today is left out until tomorrow.
export const estimateBase = (d) => {
	const skip = d.is_today && d.open;
	return {
		sales: Number(d.month.sales) - (skip ? Number(d.sales) : 0),
		expenses: Number(d.month.expenses) - (skip ? Number(d.expenses) : 0),
		openSoFar: d.month.open_so_far - (skip ? 1 : 0),
	};
};

// Sales and daily expenses at this month's pace per open day; overheads at their on-pace total.
// Null before the first whole shop day, when there is no pace to go on.
export const monthEstimate = ({ sales, expenses, openSoFar, openInMonth, overheads }) => {
	if (!(openSoFar > 0)) return null;
	const scale = (v) => Math.round((v / openSoFar) * openInMonth);
	const s = scale(sales);
	const e = scale(expenses);
	const profit = s - e - overheads;
	return { sales: s, expenses: e, overheads, profit, margin: s ? (profit / s) * 100 : 0, rough: openSoFar <= 7 };
};

const records = (month) => month.sectors.flatMap((s) => s.lines.flatMap((l) => l.records.map((r) => ({ ...r, line: l, sector: s.sector }))));

// The saved pace card: spent by the day, on pace, estimate, a point per day so far and sector totals.
export const pace = ({ month, day }) => {
	const paid = records(month).filter((r) => r.paid_date && r.paid_date <= day);
	const upTo = Number(day.slice(8, 10));
	const points = Array.from({ length: upTo }, (_, i) => ({
		day: i + 1,
		spent: paid.filter((r) => Number(r.paid_date.slice(8, 10)) <= i + 1).reduce((t, r) => t + Number(r.amount), 0),
	}));
	const lineEstimates = month.sectors.reduce((t, s) => t + s.estimate, 0);
	return {
		spentBy: (points.at(-1)?.spent ?? 0) + month.salaries.paid,
		onPace: month.total,
		estimate: lineEstimates + month.salaries.estimate,
		points,
		sectors: [
			...month.sectors.map((s) => ({ name: SECTOR[s.sector], paid: s.paid, estimate: s.estimate })),
			{ name: "Salaries", paid: month.salaries.paid, estimate: month.salaries.estimate },
		],
	};
};

// The saved Coming up card: unpaid records by due date, salaries on the last day, then groceries left.
export const comingUp = ({ month, day, limit = 4 }) => {
	const bills = records(month)
		.filter((r) => !r.paid_date && r.due_date && r.due_date >= day)
		.sort((a, b) => a.due_date.localeCompare(b.due_date))
		.map((r) => ({ date: r.due_date, name: r.line.name, sub: `${SECTOR[r.sector]} · unpaid`, amount: Number(r.amount), unpaid: true }));
	const [y, m] = day.split("-").map(Number);
	const last = `${day.slice(0, 8)}${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
	if (!month.salaries.paid && month.salaries.estimate)
		bills.push({ date: last, name: "Salaries", sub: "From base pay · Employees", amount: month.salaries.estimate, unpaid: false });
	const groceries = month.sectors.find((s) => s.sector === "groceries");
	const over = groceries.lines.filter((l) => l.over).map((l) => `${l.name} over`);
	return [
		...bills.sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit),
		{
			date: null,
			name: "Groceries left",
			sub: [`${groceries.lines.length} vendors`, ...over].join(" · "),
			amount: groceries.lines.reduce((t, l) => t + l.left, 0),
			unpaid: false,
		},
	];
};
