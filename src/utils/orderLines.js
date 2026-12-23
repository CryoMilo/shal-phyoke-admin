// What the order screens read: one order with its lines (design 5.1), and how an item line is shown.

export const ORDER_SELECT =
	"id, order_number, order_type, table_number, customer_name, customer_phone, delivery_address, customer_id, pos_order_status, payment_status, payment_method, subtotal, discount_amount, delivery_fee, total_amount, notes, created_at, updated_at, delivery_trip_id, delivery_provider, delivery_fee_paid, ready_at, out_for_delivery_at, proof_path, ride_link, ride_cost, created_by_name, delivered_at, delivered_by_name, cancel_reason, cancelled_by_name, refund_photo_path, combined_into, combined:combined_into(order_number), customers(building_info), order_lines(id, parent_line_id, kind, position, quantity, unit_price, line_total, name_burmese, name_english, note, menu_items(category))";

// An order's item lines for display: notes = extras' names then the line's note; members = a combo's
// dishes, each with its count and note; total includes them all.
export const itemLines = (order) => {
	const lines = order.order_lines || [];
	return lines
		.filter((l) => l.kind === "item")
		.sort((a, b) => a.position - b.position)
		.map((l) => {
			const children = lines.filter((c) => c.parent_line_id === l.id).sort((a, b) => a.position - b.position);
			const extras = children.filter((c) => c.kind === "extra").map((c) => c.name_burmese);
			const members = children
				.filter((c) => c.kind === "combo_member")
				.map((c) => ({ id: c.id, name_burmese: c.name_burmese, quantity: c.quantity, note: c.note || null }));
			return {
				id: l.id,
				quantity: l.quantity,
				name_burmese: l.name_burmese,
				total: children.reduce((sum, c) => sum + Number(c.line_total), Number(l.line_total)),
				notes: [...extras, ...(l.note ? l.note.split(", ") : [])],
				members,
			};
		});
};

// A refund is stored as cancelled + payment_status refunded, a combined order as cancelled + combined_into;
// screens label them "refunded" and "combined".
export const labelRefunds = (orders) =>
	orders.map((o) =>
		o.combined_into ? { ...o, pos_order_status: "combined" } : o.payment_status === "refunded" ? { ...o, pos_order_status: "refunded" } : o
	);

// Order history search and status filter, over the whole loaded day.
const PAYMENT_MATCH = {
	cash: (o) => o.payment_status === "paid" && o.payment_method === "cash",
	qr: (o) => o.payment_status === "paid" && o.payment_method === "qr",
	unpaid: (o) => o.payment_status === "unpaid",
};

// History search and filters over the loaded day. Search also matches the dishes on the order.
export const filterHistory = (orders, { search = "", status = "all", type = "all", payment = "all" }) => {
	const q = search.trim().toLowerCase();
	const has = (text) => text?.toLowerCase().includes(q);
	return orders.filter(
		(o) =>
			(status === "all" || o.pos_order_status === status) &&
			(type === "all" || o.order_type === type) &&
			(payment === "all" || PAYMENT_MATCH[payment](o)) &&
			(!q ||
				has(o.order_number) ||
				has(o.customer_name) ||
				o.table_number?.toString().includes(q) ||
				o.order_lines?.some((l) => has(l.name_burmese) || has(l.name_english)))
	);
};

const TYPE_NAMES = { dine_in: "Dine in", takeaway: "Takeaway", pickup: "Pickup", delivery: "Delivery" };
export const orderTypeName = (type) => TYPE_NAMES[type] ?? type;

// What staff call an order: the customer, else its table (a takeaway's number is its buzzer).
export const orderTitle = (o) =>
	o.customer_name ||
	(o.table_number ? `${o.order_type === "takeaway" ? "Buzzer" : "Table"} ${o.table_number}` : `${orderTypeName(o.order_type)} order`);
