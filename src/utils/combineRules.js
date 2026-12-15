// Combining a customer's second takeaway/delivery order into the first (combine_orders in the database
// checks the same and is the authority). combineBlock(source, target) says, from the target's side, why the
// dragged order can't join it, or null when it can.
const OPEN = ["pending", "ready", "out_for_delivery"];
const METHOD = { cash: "cash", qr: "QR" };

export const combineBlock = (source, target, { isAdmin = false } = {}) => {
	if (source.id === target.id) return "Same order";
	if (!OPEN.includes(source.pos_order_status) || !OPEN.includes(target.pos_order_status)) return "Not open";
	if (source.order_type !== target.order_type)
		return target.order_type === "takeaway" ? "Takeaway, not delivery" : "Delivery, not takeaway";
	if (source.payment_status !== target.payment_status) return target.payment_status === "paid" ? "Already paid" : "Not paid yet";
	if (source.payment_method !== target.payment_method)
		return `Paid by ${METHOD[target.payment_method]}, not ${METHOD[source.payment_method]}`;
	const name = (o) => o.customer_name?.trim().toLowerCase() || null;
	if ((source.customer_id && target.customer_id && source.customer_id !== target.customer_id) || (name(source) && name(target) && name(source) !== name(target)))
		return "Another customer";
	if (Number(source.discount_amount) > 0 && !isAdmin) return "Has a discount: ask an admin";
	if (source.delivery_trip_id && source.delivery_trip_id !== target.delivery_trip_id) return "On a trip of its own";
	return null;
};

// "#013" from "ORD-20261215-013".
export const shortNo = (o) => `#${String(o.order_number).split("-").pop()}`;
