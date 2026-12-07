const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ฿1,234 for whole baht, ฿385.50 otherwise; anything that isn't a number shows ฿0.
export const formatBaht = (value) => {
	const n = Math.round(Number(value) * 100) / 100;
	if (!Number.isFinite(n)) return "฿0";
	const abs = Math.abs(n);
	const text = Number.isInteger(abs) ? whole.format(abs) : cents.format(abs);
	return `${n < 0 ? "-" : ""}฿${text}`;
};
