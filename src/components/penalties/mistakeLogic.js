// The split the database makes (save_mistake), for the live preview in the form. Same rules, same order.

export const monthPay = (person, openDays) => Number(person.salary ?? Number(person.daily_rate) * openDays);

// { id: whole baht } by salary, adding up to the amount: round down, then one more baht to the largest remainders.
export const splitBySalary = (amount, people, openDays) => {
	const pays = people.map((p) => Math.round(monthPay(p, openDays) * 100));
	const weights = pays.some((p) => p > 0) ? pays : pays.map(() => 1);
	const total = weights.reduce((a, b) => a + b, 0);
	const parts = people.map((p, i) => ({ id: p.id, low: Math.floor((amount * weights[i]) / total), rest: (amount * weights[i]) % total }));
	const left = amount - parts.reduce((n, p) => n + p.low, 0);
	const order = [...parts].sort((a, b) => b.rest - a.rest || (a.id < b.id ? -1 : 1));
	return Object.fromEntries(parts.map((p) => [p.id, p.low + (order.indexOf(p) < left ? 1 : 0)]));
};

// Names of people whose share is over 10% of their pay for the month.
export const bigShares = (shares, people, openDays) => people.filter((p) => shares[p.id] > monthPay(p, openDays) / 10).map((p) => p.name);
