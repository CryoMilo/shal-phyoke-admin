import { useQuery } from "@tanstack/react-query";
import * as api from "../api/requests";

// Refreshed by shop:requests broadcasts (useShopRealtime).
export const useOrderRequests = (enabled = true) => useQuery({ queryKey: ["requests", "list"], queryFn: api.listRequests, enabled });
export const useStockChecks = (enabled = true) => useQuery({ queryKey: ["requests", "checks"], queryFn: api.listStockChecks, enabled });
