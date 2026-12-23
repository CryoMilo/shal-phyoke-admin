import { format } from "date-fns";
import { toBangkokDateString } from "../../../utils/dateUtils";
import { groupChips } from "../../ui/filterChips";

export const FILTER_GROUPS = [
	{
		key: "type",
		label: "Order type",
		options: [
			{ value: "all", label: "All" },
			{ value: "dine_in", label: "Dine in" },
			{ value: "takeaway", label: "Takeaway" },
			{ value: "pickup", label: "Pickup" },
			{ value: "delivery", label: "Delivery" },
		],
	},
	{
		key: "payment",
		label: "Payment",
		options: [
			{ value: "all", label: "All" },
			{ value: "cash", label: "Cash" },
			{ value: "qr", label: "QR" },
			{ value: "unpaid", label: "Unpaid" },
		],
	},
	{
		key: "status",
		label: "Status",
		options: [
			{ value: "all", label: "All" },
			{ value: "completed", label: "Completed" },
			{ value: "cancelled", label: "Cancelled" },
			{ value: "refunded", label: "Refunded" },
			{ value: "combined", label: "Combined" },
		],
	},
];

export const defaultFilters = () => ({ date: new Date(), type: "all", payment: "all", status: "all" });

// The filters that differ from the defaults, as removable chips. The day counts when it isn't today.
export const activeChips = (filters) => {
	const day = toBangkokDateString(filters.date);
	const date = day !== toBangkokDateString() ? [{ key: "date", label: format(new Date(`${day}T12:00:00`), "d MMM") }] : [];
	return [...date, ...groupChips(FILTER_GROUPS, filters)];
};
