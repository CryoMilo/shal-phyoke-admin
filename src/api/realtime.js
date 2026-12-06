import { supabase } from "../services/supabase";

// One private channel per shop topic (shop:orders, shop:menu), shared by every listener on the
// page. The page leaves its topics while hidden and, on return, rejoins and sends listeners
// { op: "RESYNC" }, since messages sent meanwhile are lost.
const topics = new Map(); // topic -> { listeners: Set, channel }
let visibilityBound = false;

const entry = (topic) => {
	if (!topics.has(topic)) topics.set(topic, { listeners: new Set(), channel: null });
	return topics.get(topic);
};

const join = async (topic) => {
	await supabase.realtime.setAuth();
	const t = entry(topic);
	if (t.channel || t.listeners.size === 0) return;
	t.channel = supabase
		.channel(topic, { config: { private: true } })
		.on("broadcast", { event: "*" }, ({ payload }) => t.listeners.forEach((fn) => fn(payload)))
		.subscribe();
};

const leave = (topic) => {
	const t = entry(topic);
	if (!t.channel) return;
	supabase.removeChannel(t.channel);
	t.channel = null;
};

const onVisibility = async () => {
	for (const [topic, t] of topics) {
		if (document.visibilityState === "hidden") {
			leave(topic);
		} else if (t.listeners.size > 0 && !t.channel) {
			await join(topic);
			t.listeners.forEach((fn) => fn({ op: "RESYNC" }));
		}
	}
};

export const subscribeShop = (topic, onMessage) => {
	const t = entry(topic);
	t.listeners.add(onMessage);
	if (!visibilityBound) {
		document.addEventListener("visibilitychange", onVisibility);
		visibilityBound = true;
	}
	if (document.visibilityState !== "hidden") join(topic);
	return () => {
		t.listeners.delete(onMessage);
		if (t.listeners.size === 0) leave(topic);
	};
};

// The "play a sound" channel other shop screens listen to (not private; unchanged from before).
let alertChannel = null;
export const getSoundAlertChannel = () => {
	if (!alertChannel) {
		alertChannel = supabase.channel("shop-sound-alerts", { config: { broadcast: { ack: true } } });
		alertChannel.subscribe((status) => {
			if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
				console.warn("Sound alerts broadcast channel disconnected. Will recreate on next trigger.");
				alertChannel = null;
			}
		});
	}
	return alertChannel;
};
