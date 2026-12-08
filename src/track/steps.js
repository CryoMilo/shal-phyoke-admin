// What the customer's page shows for an order (from get_order_status): the big status, and the steps.
// Cooking is the default; staff tap Ready (takeaway) or Out for delivery. An unpaid order gets a Pay step
// once it's ready or on its way.
const ORDER = {
	delivery: ["pending", "out_for_delivery", "completed"],
	takeaway: ["pending", "ready", "completed"],
};

const rideAppOf = (link) => {
	if (!link) return null;
	if (/grab/i.test(link)) return "Grab";
	if (/bolt/i.test(link)) return "Bolt";
	return "";
};

export const trackView = (o) => {
	const takeaway = o.order_type === "takeaway";
	const rider = !takeaway && o.provider === "bolt";
	const middle = takeaway ? "ready" : rider ? "picked_up" : "on_the_way";
	const last = takeaway ? "collected" : "delivered";
	const at = Math.max(0, ORDER[takeaway ? "takeaway" : "delivery"].indexOf(o.status));
	const stateOf = (i) => (i < at || o.status === "completed" ? "done" : i === at ? "now" : "todo");

	const steps = [
		{ key: "cooking", state: stateOf(0), time: o.created_at },
		{ key: middle, state: stateOf(1), time: takeaway ? o.ready_at : o.out_for_delivery_at },
		{ key: last, state: stateOf(2), time: o.closed_at },
	];
	if (at === 1 && o.payment_status !== "paid") steps.splice(2, 0, { key: "pay", state: "todo", amount: o.total_amount });

	return { hero: [`cooking`, middle, last][at], steps, rideApp: rideAppOf(o.ride_link), takeaway, rider };
};
