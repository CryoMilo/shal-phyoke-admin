// The Customers list: sort and filter groups, chips, and the summary line above the list.

export const CUSTOMER_FILTER_GROUPS = [
	{
		key: "sortBy",
		label: "Sort",
		options: [
			{ value: "last_order_at", label: "Most recent" },
			{ value: "total_orders", label: "Most orders" },
			{ value: "name", label: "Name A–Z" },
		],
	},
	{
		key: "show",
		label: "Show",
		options: [
			{ value: "all", label: "Everyone" },
			{ value: "repeat", label: "Repeat only" },
		],
	},
];

export const defaultCustomerFilters = () => ({ sortBy: "last_order_at", show: "all" });

export const customerChips = (filters) => {
	const d = defaultCustomerFilters();
	return CUSTOMER_FILTER_GROUPS.filter((g) => filters[g.key] !== d[g.key]).map((g) => ({
		key: g.key,
		label: g.options.find((o) => o.value === filters[g.key])?.label ?? filters[g.key],
	}));
};

// "995 customers · 42% come back · 243 this month"
export const summaryLine = (overview, activeCount) => {
	const total = overview?.total_customers;
	if (!total) return "";
	const parts = [`${total} customer${total === 1 ? "" : "s"}`, `${Math.round(((overview.repeat_customers || 0) / total) * 100)}% come back`];
	if (activeCount != null) parts.push(`${activeCount} this month`);
	return parts.join(" · ");
};

export const lastOrderLabel = (iso) =>
	iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }) : "Never";
