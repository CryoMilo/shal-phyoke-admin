import { create } from "zustand";
import { supabase } from "../services/supabase";
import { showToast } from "../utils/toastUtils";
import { startOfMonth, endOfMonth } from "date-fns";
import { getBangkokDayRange } from "../utils/dateUtils";
import { DEFAULT_TRIP_FEE } from "../constants";

const useDeliveryTripStore = create((set, get) => ({
	todayTrips: [],
	monthlyTrips: [],
	boltMonthlyOrders: [],
	loading: false,

	fetchTodayTrips: async () => {
		try {
			const { start: todayStart, end: todayEnd } = getBangkokDayRange();

			const { data, error } = await supabase
				.from("delivery_trips")
				.select(`
					id,
					employee_id,
					trip_fee,
					order_count,
					notes,
					created_at,
					employees (id, name, phone),
					orders (id, order_number, customer_name, total_amount, pos_order_status)
				`)
				.gte("created_at", todayStart)
				.lte("created_at", todayEnd)
				.order("created_at", { ascending: false });

			if (error) throw error;
			set({ todayTrips: data || [] });
			return data || [];
		} catch (error) {
			console.error("Error fetching today's delivery trips:", error);
			return [];
		}
	},

	fetchMonthlyTrips: async (date = new Date()) => {
		set({ loading: true });
		try {
			const monthStart = startOfMonth(date).toISOString();
			const monthEnd = endOfMonth(date).toISOString();

			// 1. Fetch delivery trips with employee and linked orders
			const { data: tripsData, error: tripsError } = await supabase
				.from("delivery_trips")
				.select(`
					id,
					employee_id,
					trip_fee,
					order_count,
					notes,
					created_at,
					employees (id, name, phone, is_active),
					orders (id, order_number, customer_name, total_amount, pos_order_status, created_at)
				`)
				.gte("created_at", monthStart)
				.lte("created_at", monthEnd)
				.order("created_at", { ascending: false });

			if (tripsError) throw tripsError;

			// 2. Fetch Bolt delivery orders for the same month
			const { data: boltData, error: boltError } = await supabase
				.from("orders")
				.select("id, order_number, customer_name, total_amount, delivery_fee, created_at, pos_order_status")
				.eq("delivery_provider", "bolt")
				.gte("created_at", monthStart)
				.lte("created_at", monthEnd)
				.order("created_at", { ascending: false });

			if (boltError) throw boltError;

			set({
				monthlyTrips: tripsData || [],
				boltMonthlyOrders: boltData || [],
				loading: false,
			});
		} catch (error) {
			console.error("Error fetching monthly delivery trips:", error);
			showToast.error("Failed to load delivery trips data");
			set({ loading: false });
		}
	},

	// Each write is one trip function (create_staff_trip, mark_bolt, …): it runs in one transaction,
	// so a trip is never left half-recorded, and it checks the caller may use the POS.
	runTripWrite: async (fn, args, successMessage, { refresh = true } = {}) => {
		set({ loading: true });
		const { data, error } = await supabase.rpc(fn, args);
		if (error) {
			console.error(`Error in ${fn}:`, error);
			showToast.error(error.message || "Failed to update delivery trips");
			set({ loading: false });
			return { success: false, error };
		}
		showToast.success(successMessage);
		if (refresh) await get().fetchTodayTrips();
		set({ loading: false });
		return { success: true, data };
	},

	recordStaffTrip: async ({ employeeId, orderIds, tripFee = DEFAULT_TRIP_FEE, notes = null }) => {
		if (!employeeId || !orderIds || orderIds.length === 0) {
			showToast.error("Please select a staff member and at least one order");
			return { success: false };
		}
		const fee = Number(tripFee) || DEFAULT_TRIP_FEE;
		const res = await get().runTripWrite(
			"create_staff_trip",
			{ p_employee_id: employeeId, p_order_ids: orderIds, p_trip_fee: fee, p_notes: notes || null },
			`Trip recorded for staff (฿${fee.toFixed(2)})`
		);
		return res.success ? { success: true, trip: { id: res.data } } : res;
	},

	recordBoltDelivery: async ({ orderIds }) => {
		if (!orderIds || orderIds.length === 0) {
			showToast.error("Please select at least one order for Bolt");
			return { success: false };
		}
		const { success, error } = await get().runTripWrite(
			"mark_bolt",
			{ p_order_ids: orderIds },
			`Marked ${orderIds.length} order(s) for Bolt delivery`,
			{ refresh: false }
		);
		return error ? { success, error } : { success };
	},

	unmarkBoltDelivery: async (orderId) => {
		if (!orderId) return { success: false };
		const { success, error } = await get().runTripWrite(
			"unmark_bolt",
			{ p_order_id: orderId },
			"Removed Bolt delivery assignment",
			{ refresh: false }
		);
		return error ? { success, error } : { success };
	},

	deleteTrip: async (tripId, successMessage = "Trip deleted successfully") => {
		if (!tripId) return { success: false };
		const { success, error } = await get().runTripWrite("delete_trip", { p_trip_id: tripId }, successMessage);
		if (success) set((state) => ({ monthlyTrips: state.monthlyTrips.filter((t) => t.id !== tripId) }));
		return error ? { success, error } : { success };
	},

	undoTrip: async (tripId) => {
		return get().deleteTrip(tripId, "Trip undone successfully");
	},

	transferTrip: async (tripId, newEmployeeId) => {
		if (!tripId || !newEmployeeId) {
			showToast.error("Missing trip or staff information");
			return { success: false };
		}
		const { success, error } = await get().runTripWrite(
			"transfer_trip",
			{ p_trip_id: tripId, p_employee_id: newEmployeeId },
			"Trip transferred successfully"
		);
		return error ? { success, error } : { success };
	},

	resetAllTrips: async () => {
		set({ loading: true });
		const { error } = await supabase.rpc("reset_all_trips");
		if (error) {
			console.error("Error resetting all delivery trips:", error);
			showToast.error("Failed to reset delivery trips");
			set({ loading: false });
			return { success: false, error };
		}
		showToast.success("All delivery trips have been reset successfully");
		set({ todayTrips: [], monthlyTrips: [], loading: false });
		return { success: true };
	},
}));

export default useDeliveryTripStore;
