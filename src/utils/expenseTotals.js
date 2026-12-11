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
