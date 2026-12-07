import { supabase } from "../services/supabase";
import { run } from "./client";

export const getCustomer = (id) => run(supabase.from("customers").select("*").eq("id", id).maybeSingle());

export const updateBuildingInfo = (id, info) =>
	run(supabase.from("customers").update({ building_info: info, updated_at: new Date().toISOString() }).eq("id", id));

// POS autocomplete: the RPC already returns building_info.
export const searchCustomers = async (query) => {
	const q = query?.trim();
	if (!q) return [];
	return (await run(supabase.rpc("search_customers", { p_query: q, p_limit: 8 }))) ?? [];
};

const SORTS = {
	total_orders: ["total_orders", false],
	total_spent: ["total_spent", false],
	last_order_at: ["last_order_at", false],
	name: ["name", true],
};

export const CUSTOMER_PAGE = 50;

export const listCustomers = ({ search = "", sortBy = "total_orders", onlyRepeat = false, offset = 0, limit = CUSTOMER_PAGE }) => {
	let q = supabase
		.from("customers")
		.select(
			"id, name, phone, delivery_address, default_notes, total_orders, total_spent, first_order_at, last_order_at, frequent_notes, favorite_items, building_info"
		);
	if (onlyRepeat) q = q.gt("total_orders", 1);
	const term = search.trim();
	if (term) q = q.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
	const [column, ascending] = SORTS[sortBy] ?? SORTS.total_orders;
	// id breaks ties, so offset pages never repeat or skip a row.
	return run(q.order(column, { ascending }).order("id", { ascending: true }).range(offset, offset + limit - 1));
};

export const getCustomerOverview = () => run(supabase.rpc("get_customer_dashboard_overview"));

// The customer's last 15 orders, with their item lines.
export const listCustomerOrders = (customerId) =>
	run(
		supabase
			.from("orders")
			.select(
				"id, order_number, total_amount, created_at, pos_order_status, payment_status, notes, delivery_address, order_lines(kind, quantity, name_burmese, name_english)"
			)
			.eq("customer_id", customerId)
			.order("created_at", { ascending: false })
			.limit(15)
	);
