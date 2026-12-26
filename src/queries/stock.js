import { useQuery } from "@tanstack/react-query";
import * as api from "../api/stock";

// Both refreshed by shop:orders, shop:menu and shop:requests broadcasts (useShopRealtime).
export const stockKeys = { all: ["stock"] };
export const useStockBoard = () => useQuery({ queryKey: ["stock", "board"], queryFn: () => api.stockBoard() });
export const useStockLeft = () => useQuery({ queryKey: ["stock", "left"], queryFn: () => api.stockLeft() });
export const useStockSafe = () => useQuery({ queryKey: ["stock", "safe"], queryFn: () => api.stockSafe() });
