import { format } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/trips";
import { showToast } from "../utils/toastUtils";
import { DEFAULT_TRIP_FEE } from "../constants";

export const tripKeys = {
	all: ["trips"],
	today: ["trips", "today"],
	month: (date) => ["trips", "month", format(date, "yyyy-MM")],
};

export const useTodayTrips = ({ enabled = true } = {}) =>
	useQuery({ queryKey: tripKeys.today, queryFn: api.listTodayTrips, enabled });

// { trips, boltOrders } for the month of `date`.
export const useMonthTrips = (date) => useQuery({ queryKey: tripKeys.month(date), queryFn: () => api.listMonthTrips(date) });

// A trip write changes trips and the orders they carry.
const useTripWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (data, vars) => {
			showToast.success(typeof success === "function" ? success(vars) : success);
			client.invalidateQueries({ queryKey: tripKeys.all });
			return client.invalidateQueries({ queryKey: ["orders"] });
		},
	});
};

export const useRecordStaffTrip = () =>
	useTripWrite(api.recordStaffTrip, ({ tripFee }) => `Trip recorded for staff (฿${(Number(tripFee) || DEFAULT_TRIP_FEE).toFixed(2)})`);
export const useRecordBolt = () =>
	useTripWrite(api.recordBoltDelivery, ({ orderIds }) => `Marked ${orderIds.length} order(s) for Bolt delivery`);
export const useUnmarkBolt = () => useTripWrite(api.unmarkBoltDelivery, "Removed Bolt delivery assignment");
export const useDeleteTrip = () => useTripWrite(api.deleteTrip, "Trip deleted successfully");
export const useTransferTrip = () =>
	useTripWrite(({ id, employeeId }) => api.transferTrip(id, employeeId), "Trip transferred successfully");
export const useResetTrips = () => useTripWrite(api.resetAllTrips, "All delivery trips have been reset successfully");
