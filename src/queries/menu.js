import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/menu";
import * as sharedApi from "../api/sharedItems";
import { stockKeys, useStockLeft, useStockSafe } from "./stock";
import { showToast } from "../utils/toastUtils";

export const menuKeys = { all: ["menu"], extras: (id) => ["menu", "extras", id] };

const EMPTY = { active: [], archived: [], shared: [] };

// { active, archived, shared }; kept fresh by the shop:menu broadcast and persisted for instant start-up.
export const useMenu = () => useQuery({ queryKey: menuKeys.all, queryFn: api.listMenuItems });

// Convenience for screens that only sell or edit live items, with what is left of each: its own short query,
// so a sale doesn't re-read the whole menu.
export const useMenuItems = () => {
	const q = useMenu();
	const left = useStockLeft().data;
	const safe = useStockSafe().data;
	const m = useMemo(() => api.withStock(q.data ?? EMPTY, left, safe), [q.data, left, safe]);
	return { ...q, items: m.active, archived: m.archived, shared: m.shared ?? [] };
};

const useMenuWrite = (mutationFn, { success, ...options } = {}) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		...options,
		onSuccess: (...args) => {
			if (success) showToast.success(typeof success === "function" ? success(...args) : success);
			client.invalidateQueries({ queryKey: stockKeys.all });
			return client.invalidateQueries({ queryKey: menuKeys.all });
		},
	});
};

export const useCreateMenuItem = () =>
	useMenuWrite((data) => api.createMenuItem(data), { success: "Menu item created successfully" });
export const useUpdateMenuItem = () =>
	useMenuWrite(({ id, data }) => api.updateMenuItem(id, data), { success: "Menu item updated successfully" });
export const useDeleteMenuItem = () => useMenuWrite((id) => api.deleteMenuItem(id));
export const useArchiveMenuItem = () =>
	useMenuWrite(({ id, archive }) => (archive ? api.archiveMenuItem(id) : api.unarchiveMenuItem(id)));
export const useSaveComboSteps = () => useMenuWrite(({ comboId, steps }) => api.saveComboSteps(comboId, steps));

// Flips the item in the cache at once (as the old store did), then confirms with the server.
export const useToggleMenuActive = () => {
	const client = useQueryClient();
	const flip = (id, isActive) =>
		client.setQueryData(menuKeys.all, (m) =>
			m && { ...m, active: m.active.map((i) => (i.id === id ? { ...i, is_active: isActive } : i)) }
		);
	return useMutation({
		mutationFn: ({ id, isActive }) => api.setMenuItemActive(id, isActive),
		onMutate: ({ id, isActive }) => flip(id, isActive),
		onError: (_e, { id, isActive }) => flip(id, !isActive),
		onSuccess: (_d, { isActive }) => showToast.success(`Menu item is now ${isActive ? "active" : "inactive"}`),
		onSettled: () => client.invalidateQueries({ queryKey: menuKeys.all }),
	});
};

export const useMenuExtras = (menuItemId) =>
	useQuery({ queryKey: menuKeys.extras(menuItemId), queryFn: () => api.listExtras(menuItemId), enabled: !!menuItemId });

export const useAddExtra = () => useMenuWrite((data) => api.addExtra(data), { success: "Extra added successfully" });
export const useUpdateExtra = () => useMenuWrite(({ id, updates }) => api.updateExtra(id, updates));
export const useRemoveExtra = () => useMenuWrite((id) => api.removeExtra(id));

// Shared items. The switch flips in the cache at once; the refetch then marks the dishes that use it.
export const useToggleShared = () => {
	const client = useQueryClient();
	const flip = (id, inStock) =>
		client.setQueryData(menuKeys.all, (m) => m && { ...m, shared: (m.shared ?? []).map((s) => (s.id === id ? { ...s, in_stock: inStock } : s)) });
	return useMutation({
		mutationFn: ({ id, inStock }) => sharedApi.setSharedInStock(id, inStock),
		onMutate: ({ id, inStock }) => flip(id, inStock),
		onError: (_e, { id, inStock }) => flip(id, !inStock),
		onSettled: () => client.invalidateQueries({ queryKey: menuKeys.all }),
	});
};
export const useSaveShared = () => useMenuWrite((data) => sharedApi.saveSharedItem(data), { success: "Shared item saved" });
export const useSetDishStock = () => useMenuWrite(({ id, count }) => sharedApi.setDishStock(id, count));
export const useSetLeft = () => useMenuWrite((row) => sharedApi.setLeft(row));
export const useDeleteShared = () => useMenuWrite((id) => sharedApi.deleteSharedItem(id), { success: "Shared item deleted" });
export const useSetDishShared = () =>
	useMenuWrite(({ menuItemId, sharedIds }) => sharedApi.setDishShared(menuItemId, sharedIds), { success: "Saved" });
