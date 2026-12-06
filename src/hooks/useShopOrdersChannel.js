import { useEffect, useRef } from "react";
import { subscribeShop } from "../api/realtime";

// Kept until the order screens move to queries (data layer plan, Task 8).
export const subscribeShopOrders = (onMessage) => subscribeShop("shop:orders", onMessage);

export const useShopOrdersChannel = (onMessage) => {
	const latest = useRef(onMessage);
	useEffect(() => {
		latest.current = onMessage;
	});
	useEffect(() => subscribeShopOrders((payload) => latest.current(payload)), []);
};
