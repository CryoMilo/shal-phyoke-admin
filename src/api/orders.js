import { supabase } from "../services/supabase";
import { run } from "./client";
import { ORDER_SELECT } from "../utils/orderLines";
import { getBangkokDayRange } from "../utils/dateUtils";

export const OPEN_STATUSES = ["pending", "out_for_delivery"];

const rpc = (fn, args) => run(supabase.rpc(fn, args));

// The server prices, numbers and prints (create_order); client_request_id in p makes a retry safe.
export const createOrder = (p) => rpc("create_order", { p });
export const updateOrderLines = (orderId, p) => rpc("update_order_lines", { p_order_id: orderId, p });
export const payOrder = (id, method) => rpc("pay_order", { p_order_id: id, p_method: method });
export const completeOrder = (id) => rpc("complete_order", { p_order_id: id });
export const setOutForDelivery = (id, tripId = null) => rpc("set_out_for_delivery", { p_order_id: id, p_trip_id: tripId });
export const cancelOrder = (id, reason = null) => rpc("cancel_order", { p_order_id: id, p_reason: reason });
export const reprintKitchenTicket = (id) => rpc("reprint_kitchen_ticket", { p_order_id: id });

export const listActiveOrders = () =>
	run(
		supabase.from("orders").select(ORDER_SELECT).in("pos_order_status", OPEN_STATUSES).order("created_at", { ascending: true })
	);

export const getOrder = (id) => run(supabase.from("orders").select(ORDER_SELECT).eq("id", id).maybeSingle());

// The whole Bangkok day at once (busiest day so far: 159 orders).
export const listOrdersForDay = (date) => {
	const { start, end } = getBangkokDayRange(date);
	return run(
		supabase
			.from("orders")
			.select(ORDER_SELECT)
			.in("pos_order_status", ["completed", "cancelled"])
			.gte("created_at", start)
			.lte("created_at", end)
			.order("created_at", { ascending: false })
			.limit(1000)
	);
};

export const listKitchenOrders = (sinceIso) =>
	run(
		supabase
			.from("orders")
			.select("id, created_at, pos_order_status, order_lines(kind, quantity, name_burmese, name_english, menu_items(category))")
			.in("pos_order_status", ["pending"])
			.gte("created_at", sinceIso)
	);
