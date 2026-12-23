import { supabase } from "../services/supabase";
import { ApiError, run } from "./client";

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
	last_order_at: ["last_order_at", false],
	total_orders: ["total_orders", false],
	name: ["name", true],
};

export const CUSTOMER_PAGE = 50;

// Search matches name, phone or building. Commas and brackets are dropped: they'd break the or() filter.
export const listCustomers = ({ search = "", sortBy = "last_order_at", onlyRepeat = false, offset = 0, limit = CUSTOMER_PAGE }) => {
	let q = supabase
		.from("customers")
		.select(
			"id, name, phone, delivery_address, default_notes, total_orders, total_spent, first_order_at, last_order_at, frequent_notes, favorite_items, building_info, last_delivery_fee, messenger_psid"
		);
	if (onlyRepeat) q = q.gt("total_orders", 1);
	const term = search.trim().replace(/[,()]/g, " ").trim();
	if (term) q = q.or(`name.ilike.%${term}%,phone.ilike.%${term}%,building_info.ilike.%${term}%`);
	const [column, ascending] = SORTS[sortBy] ?? SORTS.last_order_at;
	// id breaks ties, so offset pages never repeat or skip a row.
	return run(
		q
			.order(column, { ascending, nullsFirst: false })
			.order("id", { ascending: true })
			.range(offset, offset + limit - 1)
	);
};

export const getCustomerOverview = () => run(supabase.rpc("get_customer_dashboard_overview"));

// Customers who ordered in the last `days` days, for the summary line.
export const countActiveCustomers = async (days = 30) => {
	const since = new Date(Date.now() - days * 864e5).toISOString();
	const { count, error } = await supabase.from("customers").select("id", { count: "exact", head: true }).gte("last_order_at", since);
	if (error) throw new ApiError(error.message || "Something went wrong", { cause: error, code: error.code });
	return count ?? 0;
};

// The customer sheet's fields. The last fee is never written here: orders keep it.
export const updateCustomer = (id, { name, phone, building_info, delivery_address, default_notes }) =>
	run(
		supabase
			.from("customers")
			.update({ name, phone, building_info, delivery_address, default_notes, updated_at: new Date().toISOString() })
			.eq("id", id)
			.select()
			.single()
	);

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

// Messenger chats Pillow has seen, newest first, with the customer each belongs to (admin and staff).
export const listMessengerChats = async () => (await run(supabase.rpc("messenger_chats"))) ?? [];

// Links a customer to a chat; a customer Pillow made for that chat is merged in. psid null unlinks.
// Coupons an admin gives one customer, used only in the Order App (2026-12-24).
export const giveCoupon = (customerId, { amount, note, expires }) =>
	run(supabase.rpc("give_coupon", { p_customer: customerId, p_amount: amount, p_note: note || null, p_expires: expires || null }));
export const listCustomerCoupons = (customerId) => run(supabase.rpc("customer_coupons_of", { p_customer: customerId }));

export const linkMessenger = (customerId, psid) => run(supabase.rpc("link_messenger", { p_customer: customerId, p_psid: psid }));
