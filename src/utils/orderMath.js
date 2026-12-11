// Live cart preview only. The database (create_order) is the source of truth for money (design 5.4).

const round2 = (n) => Math.round(n * 100) / 100;

// A combo pick's charge is once per combo, whatever its count (as write_order_lines prices it).
export const lineTotal = ({ unit_price, quantity, extras = [], choices = [] }) => {
	const extrasPerUnit = extras.reduce((sum, e) => sum + Number(e.unit_price) * Number(e.quantity), 0);
	const charges = (choices || []).reduce((sum, c) => sum + Number(c.extra_price || 0), 0);
	return round2((Number(unit_price) + extrasPerUnit + charges) * Number(quantity));
};

export const cartSubtotal = (lines = []) => round2(lines.reduce((sum, l) => sum + lineTotal(l), 0));

export const orderTotal = ({ subtotal, discount = 0, deliveryFee = 0 }) =>
	round2(Number(subtotal) - Number(discount || 0) + Number(deliveryFee || 0));

export const tableLabel = (orderType, tableNumber) => {
	if (orderType === "dine_in") return `T-${tableNumber}`;
	if (orderType === "takeaway") return tableNumber ? `TA-T${tableNumber}` : "Takeaway";
	return "Delivery";
};

export const needsTrip = (order) =>
	order.order_type === "delivery" && !order.delivery_trip_id && order.delivery_provider !== "bolt";
