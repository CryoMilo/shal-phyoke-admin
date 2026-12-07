// The day's expenses for the chosen category, and their total.
export const expensesShown = (expenses, category = "all") => {
	const list = category === "all" ? expenses : expenses.filter((e) => e.category === category);
	return { list, total: list.reduce((sum, e) => sum + parseFloat(e.amount), 0) };
};

export const overheadStats = (overheads, now = new Date()) =>
	overheads.reduce(
		(acc, o) => {
			const amount = parseFloat(o.amount);
			acc.total += amount;
			if (o.paid_date) acc.paid += amount;
			else {
				acc.pending += amount;
				if (o.due_date && new Date(o.due_date) < now) acc.overdue += amount;
			}
			return acc;
		},
		{ total: 0, paid: 0, pending: 0, overdue: 0 }
	);
