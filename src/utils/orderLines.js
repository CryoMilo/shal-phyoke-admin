// What the order screens read: one order with its lines (design 5.1), and how an item line is shown.

export const ORDER_SELECT =
	"id, order_number, order_type, table_number, customer_name, customer_phone, delivery_address, customer_id, pos_order_status, payment_status, payment_method, subtotal, discount_amount, delivery_fee, total_amount, notes, created_at, updated_at, delivery_trip_id, delivery_provider, delivery_fee_paid, customers(building_info), order_lines(id, parent_line_id, kind, position, quantity, unit_price, line_total, name_burmese, name_english, note, menu_items(category))";

// An order's item lines for display: each with its extras' names and its total including them.
export const itemLines = (order) => {
	const lines = order.order_lines || [];
	return lines
		.filter((l) => l.kind === "item")
		.sort((a, b) => a.position - b.position)
		.map((l) => {
			const children = lines.filter((c) => c.parent_line_id === l.id);
			const extras = children.filter((c) => c.kind === "extra").map((c) => c.name_burmese);
			const members = children.filter((c) => c.kind === "combo_member").map((c) => c.name_burmese);
			return {
				id: l.id,
				quantity: l.quantity,
				name_burmese: l.name_burmese,
				total: children.reduce((sum, c) => sum + Number(c.line_total), Number(l.line_total)),
				notes: [...extras, ...members, ...(l.note ? l.note.split(", ") : [])],
			};
		});
};

// A refund is stored as cancelled + payment_status refunded; screens label it "refunded".
export const labelRefunds = (orders) =>
	orders.map((o) => (o.payment_status === "refunded" ? { ...o, pos_order_status: "refunded" } : o));

// Order history search and status filter, over the whole loaded day.
export const filterHistory = (orders, { search = "", status = "all" }) => {
	const q = search.toLowerCase();
	return orders.filter(
		(o) =>
			(status === "all" || o.pos_order_status === status) &&
			(o.order_number?.toLowerCase().includes(q) ||
				o.customer_name?.toLowerCase().includes(q) ||
				o.table_number?.toString().includes(search))
	);
};
