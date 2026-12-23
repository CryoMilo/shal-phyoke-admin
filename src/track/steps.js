// What the customer's page shows for an order (from get_order_status): the big status, and the steps.
// Cooking is the default; staff tap Ready (takeaway, or a delivery waiting for its rider) and Out for
// delivery. An unpaid order gets a Pay step once it's past cooking.
const FLOW = {
	delivery: ["pending", "ready", "out_for_delivery", "completed"],
	takeaway: ["pending", "ready", "completed"],
};

const rideAppOf = (link) => {
	if (!link) return null;
	if (/grab/i.test(link)) return "Grab";
	if (/bolt/i.test(link)) return "Bolt";
	return "";
};

export const trackView = (o) => {
	const takeaway = o.order_type === "takeaway" || o.order_type === "pickup";
	const rider = !takeaway && o.provider === "bolt";
	const keys = takeaway ? ["cooking", "ready", "collected"] : ["cooking", "packed", rider ? "picked_up" : "on_the_way", "delivered"];
	const times = takeaway
		? [o.created_at, o.ready_at, o.closed_at]
		: [o.created_at, o.ready_at, o.out_for_delivery_at, o.delivered_at ?? o.closed_at];
	// Staff marking Delivered looks the same to the customer as the admin's Complete.
	const done = o.status === "completed" || Boolean(o.delivered_at);
	const at = done ? keys.length - 1 : Math.max(0, FLOW[takeaway ? "takeaway" : "delivery"].indexOf(o.status));
	const last = keys.length - 1;

	const steps = keys.map((key, i) => ({
		key,
		state: i < at || done ? "done" : i === at ? "now" : "todo",
		time: times[i],
	}));
	if (at > 0 && at < last && o.payment_status !== "paid")
		steps.splice(last, 0, { key: "pay", state: "todo", amount: o.total_amount });

	return { hero: keys[at], steps, rideApp: rideAppOf(o.ride_link), takeaway, rider };
};
