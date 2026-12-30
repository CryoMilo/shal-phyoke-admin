import { useQuery } from "@tanstack/react-query";
import * as api from "../api/requests";

// Refreshed by shop:requests broadcasts (useShopRealtime).
export const useOrderRequests = (enabled = true) => useQuery({ queryKey: ["requests", "list"], queryFn: api.listRequests, enabled });
// Read when Revise opens.
export const useRequestFoods = (id) => useQuery({ queryKey: ["requests", "foods", id], queryFn: () => api.requestFoods(id) });
