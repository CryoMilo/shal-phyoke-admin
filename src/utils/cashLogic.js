// One day of cash, per session (docs/overhaul/2026-12-12-cash-control-design.md).
// A session ends when its close count is saved; the evening starts with the change bag the
// morning left (the rolled income goes to the admins). All the cash is counted together, so it
// doesn't matter whether change came from the change bag or the income drawer.

const ms = (iso) => new Date(iso).getTime();
const sum = (rows, f) => rows.reduce((n, r) => n + Number(f(r) ?? 0), 0);
const round2 = (n) => Math.round(n * 100) / 100;

const NAMES = ["Morning", "Evening"];

export const cashDay = ({ records = [], orders = [], expenses = [] }) => {
	const byTime = (a, b) => ms(a.created_at) - ms(b.created_at);
	const opening = records.find((r) => r.kind === "opening") ?? null;
	const closes = records.filter((r) => r.kind === "close").sort(byTime);
	const refillRows = records.filter((r) => r.kind === "refill");
	const cashOrders = orders.filter((o) => o.payment_method === "cash");
	const drawerExpenses = expenses.filter((e) => e.paid_by === "cash_drawer");

	// Morning runs to the first close (or on, if nobody has closed); the evening exists once the morning closed.
	const edges = [-Infinity, ...closes.slice(0, 2).map((c) => ms(c.created_at))];
	if (closes.length < 2) edges.push(Infinity);
	const lastEnd = closes.length >= 2 ? edges[2] : Infinity;
	const inside = (iso, a, b) => iso != null && ms(iso) >= a && ms(iso) < b;

	const sessions = edges.slice(0, -1).map((a, i) => {
		const b = edges[i + 1];
		const close = closes[i] ?? null;
		const start = i === 0 ? (opening ? Number(opening.change_bag) + Number(opening.income) : null) : Number(closes[0].change_bag);
		const refills = sum(refillRows.filter((r) => inside(r.created_at, a, b)), (r) => r.amount);
		const sales = cashOrders.filter((o) => ["paid", "refunded"].includes(o.payment_status) && inside(o.paid_at, a, b));
		const refunded = cashOrders.filter((o) => o.payment_status === "refunded" && inside(o.closed_at, a, b));
		const spent = drawerExpenses.filter((e) => inside(e.created_at, a, b));
		const cashSales = sum(sales, (o) => o.total_amount);
		const refunds = sum(refunded, (o) => o.total_amount);
		const expensesTotal = sum(spent, (e) => e.amount);
		const expected = start == null ? null : round2(start + refills + cashSales - refunds - expensesTotal);
		const counted = close ? round2(Number(close.change_bag) + Number(close.income)) : null;
		return {
			name: NAMES[i],
			close,
			start,
			refills,
			cashSales,
			refunds,
			expenses: expensesTotal,
			expected,
			counted,
			variance: expected != null && counted != null ? round2(counted - expected) : null,
			sales,
			refunded,
			spent,
		};
	});

	const afterClose = sum(
		cashOrders.filter((o) => ["paid", "refunded"].includes(o.payment_status) && inside(o.paid_at, lastEnd, Infinity)),
		(o) => o.total_amount
	);
	return { opening, missingOpening: !opening, sessions, afterClose, refills: refillRows };
};

// The Cash button's dot: the opening count is missing, or a close is late (18:15 / 21:45 Bangkok).
const bangkokMinutes = (now) => {
	const [h, m] = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour12: false }).split(":").map(Number);
	return h * 60 + m;
};
export const reminderDue = (step, now = new Date()) => {
	if (step?.next === "opening") return true;
	if (step?.next !== "close") return false;
	return bangkokMinutes(now) >= (step.closes === 0 ? 18 * 60 + 15 : 21 * 60 + 45);
};

const bangkokDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

// A week's rows into Bangkok days. An order shows on the day it was paid (as a sale) and on the
// day it was refunded (as a refund); the other timestamp is cleared so it never counts twice.
export const splitByDay = ({ records = [], orders = [], expenses = [], changes = [] }) => {
	const days = {};
	const day = (d) => (days[d] ??= { records: [], orders: [], expenses: [], changes: [] });
	records.forEach((r) => day(r.day).records.push(r));
	expenses.forEach((e) => day(e.date).expenses.push(e));
	changes.forEach((c) => day(bangkokDay(c.created_at)).changes.push(c));
	orders.forEach((o) => {
		const paid = o.paid_at ? bangkokDay(o.paid_at) : null;
		const closed = o.closed_at ? bangkokDay(o.closed_at) : null;
		if (paid) day(paid).orders.push({ ...o, closed_at: closed === paid ? o.closed_at : null });
		if (closed && closed !== paid) day(closed).orders.push({ ...o, paid_at: null });
	});
	return days;
};

// The week strip's dot: the worst session decides; "open" while a session is still uncounted.
export const dayStatus = (report) => {
	if (!report) return "none";
	const v = report.sessions.map((s) => s.variance);
	if (v.some((x) => x < 0)) return "short";
	if (v.some((x) => x > 0)) return "over";
	return report.sessions.length === 2 && report.sessions.every((s) => s.close && s.variance === 0) ? "balanced" : "open";
};
