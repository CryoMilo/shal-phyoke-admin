// The payslip rules (docs/overhaul/phase4-employees-design.md, "Rules decided by Damian").
// One function for the live draft, Generate and Save, so the three never disagree.

// shortcut: fixed ฿1,000, move it to app_settings if it ever changes.
export const PERFECT_MONTH_REWARD = 1000;

const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const parseMonth = (month) => month.split("-").map(Number); // "yyyy-mm"
export const daysInMonth = (month) => {
	const [y, m] = parseMonth(month);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

// The day of the month someone starts being paid from: 1, or their hire day when they joined this month.
const firstPaidDay = (month, hireDate) => (hireDate?.startsWith(month) ? Number(hireDate.slice(8, 10)) : 1);

// Opening weekdays (0 = Sunday) in the month, from the hire date when they joined this month.
export const shopDaysIn = (month, openingDays, hireDate) => {
	const [y, m] = parseMonth(month);
	let n = 0;
	for (let d = firstPaidDay(month, hireDate); d <= daysInMonth(month); d++) {
		if (openingDays.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) n++;
	}
	return n;
};

// Any approved day off or absence, deducted or forgiven, costs the perfect month.
export const isPerfectMonth = (absences) => !absences.some((a) => a.status === "approved");

const NOTES = [1000, 500, 100, 50, 20];
export const cashNotes = (amount) => {
	let rest = Math.round(amount);
	const notes = [];
	for (const n of NOTES) {
		const c = Math.floor(rest / n);
		if (c) notes.push([n, c]);
		rest -= c * n;
	}
	return { notes, coins: rest };
};

/**
 * @param {object} p
 * @param {object} p.employee  employees row (salary or daily_rate, hire_date, bank_name, bank_account)
 * @param {string} p.month     "yyyy-mm"
 * @param {number[]} p.openingDays
 * @param {object[]} p.absences  that month's employee_absences rows for this person
 * @param {object[]} p.trips     that month's delivery_trips rows (trip_fee, order_count)
 * @param {object[]} p.advances  that month's employee_advances rows
 * @param {object[]} [p.mistakes]  their shares that come off this month: { amount, mistake: { id, what, happened_on } }
 * @param {{label: string, amount: number}[]} [p.manualLines]
 * @param {number|null} [p.workingDays]  daily rate only: overrides the shop days
 * @param {boolean|null} [p.reward]      null/undefined = default (earned → ticked)
 * @param {object|null} [p.frozenTrips]  a paid payslip's saved trips line
 */
export const computePayslip = ({
	employee,
	month,
	openingDays,
	absences = [],
	trips = [],
	advances = [],
	mistakes = [],
	manualLines = [],
	workingDays = null,
	reward = null,
	frozenTrips = null,
}) => {
	const [y, m] = parseMonth(month);
	const dim = daysInMonth(month);
	const startDay = firstPaidDay(month, employee.hire_date);
	const joinedThisMonth = startDay > 1;
	const salaried = employee.salary != null;
	const shopDays = shopDaysIn(month, openingDays, employee.hire_date);
	const approved = absences.filter((a) => a.status === "approved" && a.absence_date >= ymd(y, m, startDay));
	const perfect = !joinedThisMonth && isPerfectMonth(absences);
	const lines = [];

	if (salaried) {
		const paidDays = dim - startDay + 1;
		const amount = Math.round((Number(employee.salary) * paidDays) / dim);
		lines.push({
			kind: "base",
			label: "Monthly salary",
			detail: joinedThisMonth ? `${paidDays} of ${dim} days` : null,
			amount,
		});
	} else {
		const days = workingDays ?? shopDays;
		lines.push({ kind: "base", label: "Working days", detail: `${days} × ฿${Number(employee.daily_rate)}`, days, amount: Math.round(days * Number(employee.daily_rate)) });
	}

	const perDay = salaried ? Number(employee.salary) / dim : Number(employee.daily_rate);
	for (const a of [...approved].sort((p, q) => p.absence_date.localeCompare(q.absence_date))) {
		lines.push({
			kind: "absence",
			id: a.id,
			date: a.absence_date,
			absenceKind: a.kind,
			points: Number(a.points),
			reason: a.reason ?? null,
			deducted: a.deducted,
			amount: a.deducted ? -Math.round(perDay * Number(a.points)) : 0,
		});
	}

	lines.push(
		frozenTrips ?? {
			kind: "trips",
			label: "Trip fees",
			trips: trips.length,
			orders: trips.reduce((n, t) => n + (t.order_count ?? 0), 0),
			amount: Math.round(trips.reduce((n, t) => n + Number(t.trip_fee), 0)),
		}
	);

	const rewardOn = perfect && reward !== false;
	lines.push({ kind: "reward", label: "Perfect month reward", earned: perfect, on: rewardOn, amount: rewardOn ? PERFECT_MONTH_REWARD : 0 });

	manualLines.forEach((l, i) => lines.push({ kind: "manual", index: i, label: l.label, amount: Math.round(Number(l.amount) || 0) }));

	for (const a of advances) {
		lines.push({ kind: "advance", id: a.id, date: a.paid_on, note: a.note ?? null, amount: -Math.round(Number(a.amount)) });
	}

	// mark_payslip_paid checks these against the shares (payslip_mistakes_match).
	for (const s of mistakes) {
		if (s.amount > 0) lines.push({ kind: "mistake", id: s.mistake.id, date: s.mistake.happened_on, note: s.mistake.what, amount: -s.amount });
	}

	const earnings = lines.filter((l) => l.amount > 0).reduce((n, l) => n + l.amount, 0);
	const deductions = -lines.filter((l) => l.amount < 0).reduce((n, l) => n + l.amount, 0);
	const payMethod = employee.bank_name && employee.bank_account ? "bank" : "cash";
	return { lines, earnings, deductions, net: earnings - deductions, perfect, shopDays, daysInMonth: dim, payMethod, salaried };
};
