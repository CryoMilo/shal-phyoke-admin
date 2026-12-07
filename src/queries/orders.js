import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/orders";
import { toBangkokDateString } from "../utils/dateUtils";
import { calculateWaitingTime, KITCHEN_ACTIVE_WINDOW_MS } from "../utils/waitingTimeUtils";

// All kept fresh by the shop:orders broadcast (queries/realtime).
export const orderKeys = {
	all: ["orders"],
	active: ["orders", "active"],
	history: (date) => ["orders", "history", toBangkokDateString(date)],
	kitchenLoad: ["kitchenLoad"],
};

export const useActiveOrders = () => useQuery({ queryKey: orderKeys.active, queryFn: api.listActiveOrders });

// A refund is stored as cancelled + payment_status refunded; the screen labels it "refunded".
const labelRefunds = (orders) =>
	orders.map((o) => (o.payment_status === "refunded" ? { ...o, pos_order_status: "refunded" } : o));

export const useOrderHistory = (date) =>
	useQuery({ queryKey: orderKeys.history(date), queryFn: () => api.listOrdersForDay(date), select: labelRefunds });

const QUIET = calculateWaitingTime([]);

export const useKitchenLoad = () => {
	const q = useQuery({
		queryKey: orderKeys.kitchenLoad,
		queryFn: () => api.listKitchenOrders(new Date(Date.now() - KITCHEN_ACTIVE_WINDOW_MS).toISOString()),
		select: (orders) => calculateWaitingTime(orders),
	});
	return { ...(q.data ?? QUIET), isPending: q.isPending };
};

const useOrderWrite = (mutationFn) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => client.invalidateQueries({ queryKey: orderKeys.all }),
	});
};

export const usePayOrder = () => useOrderWrite(({ id, method }) => api.payOrder(id, method));
export const useCompleteOrder = () => useOrderWrite((id) => api.completeOrder(id));
export const useSetOutForDelivery = () => useOrderWrite(({ id, tripId }) => api.setOutForDelivery(id, tripId));
export const useCancelOrder = () => useOrderWrite(({ id, reason }) => api.cancelOrder(id, reason));
export const useReprintTicket = () => useOrderWrite((id) => api.reprintKitchenTicket(id));
