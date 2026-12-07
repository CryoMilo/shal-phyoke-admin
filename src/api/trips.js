import { startOfMonth, endOfMonth } from "date-fns";
import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";
import { getBangkokDayRange } from "../utils/dateUtils";
import { DEFAULT_TRIP_FEE } from "../constants";

export const listTodayTrips = () => {
	const { start, end } = getBangkokDayRange();
	return run(
		supabase
			.from("delivery_trips")
			.select(
				"id, employee_id, trip_fee, order_count, notes, created_at, employees (id, name, phone), orders (id, order_number, customer_name, total_amount, pos_order_status)"
			)
			.gte("created_at", start)
			.lte("created_at", end)
			.order("created_at", { ascending: false })
	);
};

// The month's staff trips (with their orders) and its Bolt orders.
export const listMonthTrips = async (date) => {
	const from = startOfMonth(date).toISOString();
	const to = endOfMonth(date).toISOString();
	const [trips, boltOrders] = await Promise.all([
		run(
			supabase
				.from("delivery_trips")
				.select(
					"id, employee_id, trip_fee, order_count, notes, created_at, employees (id, name, phone, is_active), orders (id, order_number, customer_name, total_amount, pos_order_status, created_at)"
				)
				.gte("created_at", from)
				.lte("created_at", to)
				.order("created_at", { ascending: false })
		),
		run(
			supabase
				.from("orders")
				.select("id, order_number, customer_name, total_amount, delivery_fee, created_at, pos_order_status")
				.eq("delivery_provider", "bolt")
				.gte("created_at", from)
				.lte("created_at", to)
				.order("created_at", { ascending: false })
		),
	]);
	return { trips: trips ?? [], boltOrders: boltOrders ?? [] };
};

// Each write is one trip function: one transaction, and it checks the caller may use the POS.
const rpc = (fn, args) => run(supabase.rpc(fn, args));

export const recordStaffTrip = async ({ employeeId, orderIds, tripFee = DEFAULT_TRIP_FEE, notes = null }) => {
	if (!employeeId || !orderIds?.length) throw new ApiError("Please select a staff member and at least one order");
	const fee = Number(tripFee) || DEFAULT_TRIP_FEE;
	return rpc("create_staff_trip", { p_employee_id: employeeId, p_order_ids: orderIds, p_trip_fee: fee, p_notes: notes || null });
};

export const recordBoltDelivery = async ({ orderIds }) => {
	if (!orderIds?.length) throw new ApiError("Please select at least one order for Bolt");
	return rpc("mark_bolt", { p_order_ids: orderIds });
};

export const unmarkBoltDelivery = (orderId) => rpc("unmark_bolt", { p_order_id: orderId });
export const deleteTrip = (id) => rpc("delete_trip", { p_trip_id: id });

export const transferTrip = async (id, employeeId) => {
	if (!id || !employeeId) throw new ApiError("Missing trip or staff information");
	return rpc("transfer_trip", { p_trip_id: id, p_employee_id: employeeId });
};

export const resetAllTrips = () => rpc("reset_all_trips");
