import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/orders";
import { toBangkokDateString } from "../utils/dateUtils";
import { labelRefunds } from "../utils/orderLines";
import { compressImage } from "../utils/compressImage";
import { calculateWaitingTime, KITCHEN_ACTIVE_WINDOW_MS } from "../utils/waitingTimeUtils";
import { changePaymentMethod } from "../api/cash";

// All kept fresh by the shop:orders broadcast (queries/realtime).
export const orderKeys = {
	all: ["orders"],
	active: ["orders", "active"],
	history: (date) => ["orders", "history", toBangkokDateString(date)],
	kitchenLoad: ["kitchenLoad"],
};

export const useActiveOrders = () => useQuery({ queryKey: orderKeys.active, queryFn: api.listActiveOrders });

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

// The order screens show their own error toasts (with context), so these skip the shared one.
const useOrderWrite = (mutationFn) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		meta: { silentError: true },
		onSuccess: () => client.invalidateQueries({ queryKey: orderKeys.all }),
	});
};

// Cash ↔ QR on a paid order (logged; staff only until the session's close count).
export const useChangePayment = () => useOrderWrite(({ id, method }) => changePaymentMethod(id, method));
export const usePayOrder = () => useOrderWrite(({ id, method }) => api.payOrder(id, method));
export const useCompleteOrder = () => useOrderWrite((id) => api.completeOrder(id));
export const useSetOutForDelivery = () => useOrderWrite(({ id, tripId }) => api.setOutForDelivery(id, tripId));
export const useMarkReady = () => useOrderWrite((id) => api.markReady(id));
export const useMarkDelivered = () => useOrderWrite((id) => api.markDelivered(id));
export const useUndoStatus = () => useOrderWrite((id) => api.undoOrderStatus(id));
export const useCombineOrders = () => useOrderWrite(({ sourceId, targetId }) => api.combineOrders(sourceId, targetId));
export const useUncombineOrder = () => useOrderWrite((sourceId) => api.uncombineOrder(sourceId));
export const useSetRideLink = () => useOrderWrite(({ id, link, cost }) => api.setRideLink(id, link, cost));
// Copying a link changes no order, so nothing to refresh.
export const useOrderLink = () => useMutation({ mutationFn: (id) => api.orderLink(id), meta: { silentError: true } });

// Resize, upload, point the order at it, then drop the photo it replaces (a leftover file is purged anyway).
export const useSaveProof = () =>
	useOrderWrite(async ({ order, file }) => {
		const path = await api.uploadOrderProof(order.id, await compressImage(file));
		await api.setOrderProof(order.id, path);
		if (order.proof_path) await api.removeOrderProofFile(order.proof_path).catch(() => {});
	});
export const useRemoveProof = () =>
	useOrderWrite(async (order) => {
		await api.setOrderProof(order.id, null);
		await api.removeOrderProofFile(order.proof_path).catch(() => {});
	});
// A link to a refund photo, for admins (the bucket is private; the link lasts an hour).
export const useRefundPhotoUrl = (path, enabled) =>
	useQuery({ queryKey: ["refund-photo", path], queryFn: () => api.refundPhotoUrl(path), enabled: Boolean(enabled && path), staleTime: 30 * 60 * 1000 });
// A staff refund uploads its photo first; a failed upload cancels nothing.
export const useCancelOrder = () =>
	useOrderWrite(async ({ id, reason, photo }) =>
		api.cancelOrder(id, reason, photo ? await api.uploadRefundPhoto(id, await compressImage(photo)) : null)
	);
// A reprint changes no order, so nothing to refresh.
export const useReprintTicket = () =>
	useMutation({ mutationFn: (id) => api.reprintKitchenTicket(id), meta: { silentError: true } });
