import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeShop } from "../api/realtime";

const MERGE_MS = 1000;
export const REFRESH = {
	"shop:orders": [["orders"], ["kitchenLoad"], ["stock"]],
	"shop:menu": [["menu"], ["quickNotes"], ["stock"]],
	"shop:requests": [["requests"], ["stock"]],
	"shop:buying": [["buying"]],
};

// Mounted once while signed in. Turns shop broadcasts into query refreshes; every message for a
// key within MERGE_MS becomes one refresh, so a burst (Reset all trips) costs one refetch.
export const useShopRealtime = () => {
	const client = useQueryClient();
	const timers = useRef(new Map());

	useEffect(() => {
		const pending = timers.current;
		const refresh = (key) => {
			const id = JSON.stringify(key);
			if (pending.has(id)) return;
			pending.set(
				id,
				setTimeout(() => {
					pending.delete(id);
					client.invalidateQueries({ queryKey: key });
				}, MERGE_MS)
			);
		};
		const stops = Object.entries(REFRESH).map(([topic, keys]) =>
			subscribeShop(topic, (msg) => {
				// RESYNC: back from hidden, messages may have been missed, so refresh now whatever their age.
				// Every topic names the stock and each resyncs: that one goes through the merge, so it is read once.
				for (const queryKey of keys) {
					if (msg?.op === "RESYNC" && queryKey[0] !== "stock") client.invalidateQueries({ queryKey });
					else refresh(queryKey);
				}
			})
		);
		return () => {
			stops.forEach((stop) => stop());
			pending.forEach(clearTimeout);
			pending.clear();
		};
	}, [client]);
};
