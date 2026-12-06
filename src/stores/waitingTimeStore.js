import { create } from "zustand";
import { supabase } from "../services/supabase";
import { subscribeShopOrders } from "../hooks/useShopOrdersChannel";
import {
	calculateWaitingTime,
	KITCHEN_ACTIVE_WINDOW_MS,
} from "../utils/waitingTimeUtils";

const useWaitingTimeStore = create((set, get) => ({
	dishCount: 0,
	timeWindow: "10 – 15 mins",
	status: "quick",
	label: "Quick",
	badgeColor: "badge-success text-success-content",
	textColor: "text-success",
	bgColor: "bg-success/10 border-success/30",
	rawMinutes: 10,
	loading: false,
	lastUpdated: null,

	fetchWaitingTime: async () => {
		try {
			set({ loading: true });
			const cutoffTime = new Date(
				Date.now() - KITCHEN_ACTIVE_WINDOW_MS
			).toISOString();

			const { data, error } = await supabase
				.from("orders")
				.select("id, created_at, pos_order_status, order_lines(kind, quantity, name_burmese, name_english, menu_items(category))")
				.in("pos_order_status", ["pending", "preparing", "ready"])
				.gte("created_at", cutoffTime);

			if (error) throw error;

			const waitInfo = calculateWaitingTime(data || []);

			set({
				...waitInfo,
				loading: false,
				lastUpdated: new Date(),
			});

			return waitInfo;
		} catch (error) {
			console.error("Error calculating kitchen waiting time:", error);
			set({ loading: false });
			return get();
		}
	},

	// Any order change (or a RESYNC after the page was hidden) refetches the estimate.
	subscribeToOrders: () => {
		get().fetchWaitingTime();
		return subscribeShopOrders(() => get().fetchWaitingTime());
	},
}));

export default useWaitingTimeStore;
