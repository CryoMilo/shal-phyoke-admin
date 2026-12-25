// The Customers list: what to show, the sort, and the summary line above the list.

export const SHOWS = [
	{ value: "all", label: "All" },
	{ value: "app", label: "Order App" },
	{ value: "repeat", label: "Repeat" },
];
export const SORTS = [
	{ value: "last_order_at", label: "Most recent" },
	{ value: "total_orders", label: "Most orders" },
	{ value: "name", label: "Name A–Z" },
];

// "995 customers · 42% come back · 243 this month"
export const summaryLine = (overview, activeCount) => {
	const total = overview?.total_customers;
	if (!total) return "";
	const parts = [`${total.toLocaleString("en-US")} customer${total === 1 ? "" : "s"}`, `${Math.round(((overview.repeat_customers || 0) / total) * 100)}% come back`];
	if (activeCount != null) parts.push(`${activeCount} this month`);
	return parts.join(" · ");
};

export const lastOrderLabel = (iso) =>
	iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }) : "Never";
