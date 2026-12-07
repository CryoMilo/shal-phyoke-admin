import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/menu";
import { showToast } from "../utils/toastUtils";

export const menuKeys = { all: ["menu"], extras: (id) => ["menu", "extras", id] };

const EMPTY = { active: [], archived: [] };

// { active, archived }; kept fresh by the shop:menu broadcast and persisted for instant start-up.
export const useMenu = () => useQuery({ queryKey: menuKeys.all, queryFn: api.listMenuItems });

// Convenience for screens that only sell or edit live items.
export const useMenuItems = () => {
	const q = useMenu();
	return { ...q, items: (q.data ?? EMPTY).active, archived: (q.data ?? EMPTY).archived };
};

const useMenuWrite = (mutationFn, { success, ...options } = {}) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		...options,
		onSuccess: (...args) => {
			if (success) showToast.success(typeof success === "function" ? success(...args) : success);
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
export const useSaveComboMembers = () => useMenuWrite(({ comboId, members }) => api.saveComboMembers(comboId, members));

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
