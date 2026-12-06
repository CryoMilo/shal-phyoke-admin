import { useEffect, useRef } from "react";
import { supabase } from "../services/supabase";

// One private shop:orders subscription shared by every listener on the page (design 5.8). Each
// message is { id, status, payment_status, updated_at, op }. The page leaves the topic while hidden
// and, on return, rejoins and sends listeners { op: "RESYNC" }, since messages sent meanwhile are lost.
const listeners = new Set();
let channel = null;
let visibilityBound = false;

const join = async () => {
	await supabase.realtime.setAuth();
	if (channel || listeners.size === 0) return;
	channel = supabase
		.channel("shop:orders", { config: { private: true } })
		.on("broadcast", { event: "*" }, ({ payload }) => listeners.forEach((fn) => fn(payload)))
		.subscribe();
};

const leave = () => {
	if (!channel) return;
	supabase.removeChannel(channel);
	channel = null;
};

const onVisibility = async () => {
	if (document.visibilityState === "hidden") {
		leave();
	} else if (listeners.size > 0 && !channel) {
		await join();
		listeners.forEach((fn) => fn({ op: "RESYNC" }));
	}
};

export const subscribeShopOrders = (onMessage) => {
	listeners.add(onMessage);
	if (!visibilityBound) {
		document.addEventListener("visibilitychange", onVisibility);
		visibilityBound = true;
	}
	if (document.visibilityState !== "hidden") join();
	return () => {
		listeners.delete(onMessage);
		if (listeners.size === 0) leave();
	};
};

export const useShopOrdersChannel = (onMessage) => {
	const latest = useRef(onMessage);
	useEffect(() => {
		latest.current = onMessage;
	});
	useEffect(() => subscribeShopOrders((payload) => latest.current(payload)), []);
};
