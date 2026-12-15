import { supabase } from "../services/supabase";
import { run } from "./client";
import { ORDER_SELECT } from "../utils/orderLines";
import { getBangkokDayRange } from "../utils/dateUtils";
import { uuid } from "../utils/uuid";

export const OPEN_STATUSES = ["pending", "ready", "out_for_delivery"];

const rpc = (fn, args) => run(supabase.rpc(fn, args));

// The server prices, numbers and prints (create_order); client_request_id in p makes a retry safe.
export const createOrder = (p) => rpc("create_order", { p });
export const updateOrderLines = (orderId, p) => rpc("update_order_lines", { p_order_id: orderId, p });
export const payOrder = (id, method) => rpc("pay_order", { p_order_id: id, p_method: method });
export const completeOrder = (id) => rpc("complete_order", { p_order_id: id });
export const setOutForDelivery = (id, tripId = null) => rpc("set_out_for_delivery", { p_order_id: id, p_trip_id: tripId });
export const cancelOrder = (id, reason = null, photoPath = null) =>
	rpc("cancel_order", { p_order_id: id, p_reason: reason, p_photo_path: photoPath });
// Private: only admins can look at refund photos.
export const refundPhotoUrl = async (path) =>
	(await run(supabase.storage.from("refund-photos").createSignedUrl(path, 3600))).signedUrl;
export const uploadRefundPhoto = async (orderId, blob) => {
	const path = `${orderId}/${uuid()}.jpg`;
	await run(supabase.storage.from("refund-photos").upload(path, blob, { contentType: "image/jpeg" }));
	return path;
};
export const markReady = (id) => rpc("mark_ready", { p_order_id: id });
export const markDelivered = (id) => rpc("mark_delivered", { p_order_id: id });
export const undoOrderStatus = (id) => rpc("undo_order_status", { p_order_id: id });
// Move one open order's dishes and money into another (nothing prints); undo within 5 minutes.
export const combineOrders = (sourceId, targetId) => rpc("combine_orders", { p_source: sourceId, p_target: targetId });
export const uncombineOrder = (sourceId) => rpc("uncombine_order", { p_source: sourceId });
// The customer's status link token (made on first call, the same after).
export const orderLink = (id) => rpc("order_link", { p_order_id: id });
export const setOrderProof = (id, path) => rpc("set_order_proof", { p_order_id: id, p_path: path });
export const setRideLink = (id, link, cost) => rpc("set_ride_link", { p_order_id: id, p_link: link, p_cost: cost });

// Proof photos: a random name in the order's folder, public URL, purged 20 min after completion.
const PROOFS = "order-proofs";
export const uploadOrderProof = async (orderId, blob) => {
	const path = `${orderId}/${uuid()}.jpg`;
	await run(supabase.storage.from(PROOFS).upload(path, blob, { contentType: "image/jpeg" }));
	return path;
};
export const removeOrderProofFile = (path) => run(supabase.storage.from(PROOFS).remove([path]));
export const proofUrl = (path) => supabase.storage.from(PROOFS).getPublicUrl(path).data.publicUrl;
export const reprintKitchenTicket = (id) => rpc("reprint_kitchen_ticket", { p_order_id: id });

export const listActiveOrders = () =>
	run(
		supabase.from("orders").select(ORDER_SELECT).in("pos_order_status", OPEN_STATUSES).order("created_at", { ascending: true })
	);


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
