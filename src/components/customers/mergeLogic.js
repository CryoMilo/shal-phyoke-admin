import { formatBaht } from "../../utils/money";

const digits = (s) => String(s ?? "").replace(/\D/g, "");
const key = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9\u1000-\u109f]/g, "");
const place = (s) => String(s ?? "").split(",")[0].trim().toLowerCase();

// What two customers have in common, compared as the database does (customer_matches).
export const sameParts = (a, b) => ({
	phone: digits(a.phone).length >= 8 && digits(a.phone) === digits(b.phone),
	place: !!place(a.delivery_address) && place(a.delivery_address) === place(b.delivery_address),
	name: !!key(a.name) && key(a.name) === key(b.name),
});

export const whySame = (a, b) => {
	const s = sameParts(a, b);
	if (s.phone) return s.place ? "Same phone and address" : s.name ? "Same name and phone" : "Same phone only, so check first";
	return s.place ? "Same name and building" : "Same name only, so check first";
};

// The Messenger customer goes first: their name is the one picked to stay.
export const appFirst = (a, b) => (b.messenger_psid && !a.messenger_psid ? [b, a] : [a, b]);

const time = (c) => (c.pending ? Infinity : c.last_order_at ? Date.parse(c.last_order_at) : -Infinity);

// The merged customer, line by line, as merge_customers makes it. a.pending: a first order, not a saved customer yet.
export const mergeRows = (a, b, coupons = 0) => {
	const [late, early] = time(b) > time(a) ? [b, a] : [a, b];
	const [first, second] = a.messenger_psid ? [a, b] : [late, early];
	const pick = (x, y, field) => (x[field] ? [x[field], y[field], x] : [y[field], null, y]);
	const rows = [
		a.pending
			? { label: "Orders", value: String(b.total_orders ?? 0), from: "plus this one" }
			: { label: "Orders", value: String((a.total_orders ?? 0) + (b.total_orders ?? 0)), from: `${a.total_orders ?? 0} + ${b.total_orders ?? 0}` },
		a.pending
			? { label: "Spent", value: formatBaht(b.total_spent ?? 0), from: "" }
			: {
					label: "Spent",
					value: formatBaht(Number(a.total_spent ?? 0) + Number(b.total_spent ?? 0)),
					from: `${formatBaht(a.total_spent ?? 0)} + ${formatBaht(b.total_spent ?? 0)}`,
				},
	];
	const [phone, lost, phoneOf] = pick(first, second, "phone");
	if (phone) rows.push({ label: "Phone", value: phone, from: !lost ? `from ${phoneOf.name}` : digits(phone) === digits(lost) ? "same" : `replaces ${lost}` });
	const [address, older, addressOf] = pick(late, early, "delivery_address");
	if (address) rows.push({ label: "Address", value: address, from: older ? "latest order" : `from ${addressOf.name}` });
	for (const [label, field] of [["Building", "building_info"], ["Notes", "default_notes"]]) {
		const [value, , of] = pick(late, early, field);
		if (value) rows.push({ label, value, from: `from ${of.name}` });
	}
	if (coupons > 0) rows.push({ label: "Coupons", value: String(coupons), from: "kept" });
	return rows;
};
