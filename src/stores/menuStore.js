// stores/menuStore.js
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../services/supabase";
import { showToast } from "../utils/toastUtils";

// Fields the store adds for screens; not menu_items columns (combo_members is written via saveComboMembers).
const withoutUiFields = (menuData) => {
	const clean = { ...menuData };
	delete clean.available_extras;
	delete clean.extras;
	delete clean.combo_members;
	return clean;
};

const useMenuStore = create(
	persist(
		(set, get) => ({
			// State
			allMenuItems: [],
			archivedMenuItems: [],
			loading: false,
			searchQuery: "",
			activeCategory: "all",
			showActiveOnly: true,
			filteredMenus: [],
			showRegularOnly: false,
			// state for menu item extras
			menuItemExtras: [],
			loadingExtras: false,

			// ===== SETTERS =====
			setAllMenuItems: (items) => set({ allMenuItems: items }),
			setLoading: (loading) => set({ loading }),

			setSearchQuery: (query) => {
				set({ searchQuery: query });
				get().applyFilters();
			},

			setActiveCategory: (category) => {
				set({ activeCategory: category });
				get().applyFilters();
			},

			setShowActiveOnly: (showActiveOnly) => {
				set({ showActiveOnly });
				get().applyFilters();
			},

			setShowRegularOnly: (showRegularOnly) => {
				set({ showRegularOnly });
				get().applyFilters();
			},

			// ===== FILTERS =====
			applyFilters: () => {
				const {
					allMenuItems,
					searchQuery,
					activeCategory,
					showActiveOnly,
					showRegularOnly,
				} = get();

				let filtered = allMenuItems;

				// Apply search filter
				if (searchQuery.trim()) {
					const query = searchQuery.toLowerCase();
					filtered = filtered.filter(
						(menu) =>
							menu.name_english?.toLowerCase().includes(query) ||
							menu.name_burmese?.toLowerCase().includes(query) ||
							menu.name_thai?.toLowerCase().includes(query) ||
							menu.description?.toLowerCase().includes(query) ||
							(Array.isArray(menu.aliases) &&
								menu.aliases.some((alias) =>
									alias.toLowerCase().includes(query)
								))
					);
				}

				// Apply category filter
				if (activeCategory !== "all") {
					filtered = filtered.filter(
						(menu) => menu.category === activeCategory
					);
				}

				// Apply regular/rotating filter
				if (showRegularOnly) {
					filtered = filtered.filter((menu) => menu.is_regular);
				}

				// Apply active status filter
				if (showActiveOnly) {
					filtered = filtered.filter((menu) => menu.is_active);
				}

				set({ filteredMenus: filtered });
			},

			resetFilters: () => {
				set({
					searchQuery: "",
					activeCategory: "all",
					showActiveOnly: true,
					showRegularOnly: false,
					filteredMenus: get().allMenuItems,
				});
			},

			// ===== GETTERS =====
			getActiveFixedCombos: () => {
				return get().allMenuItems.filter(
					(item) =>
						item.is_combo === true &&
						item.combo_type === "fixed"
				);
			},

			getRegularItemsByCategory: (category) => {
				const state = get();
				return state.allMenuItems.filter(
					(item) =>
						item.is_regular && item.category === category
				);
			},

			getRegularCategories: () => {
				const state = get();
				const categories = [
					...new Set(
						state.allMenuItems
							.filter((item) => item.is_regular)
							.map((item) => item.category)
					),
				];
				return categories.sort();
			},

			// ===== CRUD OPERATIONS =====
			addMenuItem: (menu) => {
				set((state) => ({
					allMenuItems: [...state.allMenuItems, menu],
					filteredMenus: [...state.filteredMenus, menu],
				}));
			},

			updateMenuItem: (id, updatedMenu) => {
				set((state) => {
					const updatedMenus = state.allMenuItems.map((menu) =>
						menu.id === id ? { ...menu, ...updatedMenu } : menu
					);

					return {
						allMenuItems: updatedMenus,
						filteredMenus: updatedMenus,
					};
				});
				get().applyFilters();
			},

			deleteMenuItem: (id) => {
				set((state) => ({
					allMenuItems: state.allMenuItems.filter((menu) => menu.id !== id),
					filteredMenus: state.filteredMenus.filter((menu) => menu.id !== id),
				}));
			},

			// Archived items stay out of allMenuItems (every screen that sells or edits the menu);
			// RegularMenu shows them under its "Archived" filter.
			fetchAllMenuItems: async () => {
				set({ loading: true });
				try {
					const [items, links, members] = await Promise.all([
						supabase
							.from("menu_items")
							.select("*")
							.order("is_regular", { ascending: false })
							.order("category")
							.order("name_burmese"),
						supabase
							.from("menu_item_extras")
							.select("*, extra_item:extra_item_id(id, name_burmese, name_english, is_active, archived_at)")
							.eq("is_active", true)
							.order("sort_order"),
						supabase
							.from("combo_members")
							.select("combo_id, member_item_id, quantity, position")
							.order("position"),
					]);
					const error = items.error || links.error || members.error;
					if (error) throw error;

					const byId = Object.fromEntries((items.data || []).map((i) => [i.id, i]));
					const extrasOf = {};
					for (const l of links.data || []) {
						const x = l.extra_item;
						if (!x || !x.is_active || x.archived_at) continue;
						(extrasOf[l.menu_item_id] ||= []).push({
							id: x.id,
							name_burmese: x.name_burmese,
							name_english: x.name_english,
							unit_price: Number(l.additional_price || 0),
							max_quantity: l.max_quantity,
							is_active: x.is_active,
						});
					}
					const membersOf = {};
					for (const m of members.data || []) {
						(membersOf[m.combo_id] ||= []).push({
							menu_item_id: m.member_item_id,
							name_burmese: byId[m.member_item_id]?.name_burmese,
							quantity: m.quantity,
							position: m.position,
						});
					}

					const all = (items.data || []).map((item) => ({
						...item,
						extras: extrasOf[item.id] || [],
						combo_members: membersOf[item.id] || [],
					}));
					const live = all.filter((i) => !i.archived_at);
					set({
						allMenuItems: live,
						archivedMenuItems: all.filter((i) => i.archived_at),
						filteredMenus: live,
						loading: false,
					});
				} catch (error) {
					console.error("Error fetching menus:", error);
					showToast.error("Failed to load menu items");
					set({ loading: false });
				}
			},

			createMenuItem: async (menuData) => {
				try {
					const cleanData = withoutUiFields(menuData);
					const { data, error } = await supabase
						.from("menu_items")
						.insert([cleanData])
						.select()
						.maybeSingle();

					if (error) throw error;

					if (data) {
						get().addMenuItem(data);
					}
					showToast.success("Menu item created successfully");
					return { data, error: null };
				} catch (error) {
					console.error("Error creating menu:", error);
					showToast.error("Failed to create menu item");
					return { data: null, error };
				}
			},

			updateMenuItemById: async (id, menuData) => {
				try {
					// First, check if the item exists
					const { data: existingItem, error: checkError } = await supabase
						.from("menu_items")
						.select("id")
						.eq("id", id)
						.maybeSingle();

					if (checkError) throw checkError;

					if (!existingItem) {
						showToast.error("Menu item not found");
						return { data: null, error: new Error("Menu item not found") };
					}

					const cleanData = withoutUiFields(menuData);

					// Perform the update
					const { data, error } = await supabase
						.from("menu_items")
						.update(cleanData)
						.eq("id", id)
						.select(); // Remove .maybeSingle() to get array

					if (error) throw error;

					// Check if we got data back
					if (!data || data.length === 0) {
						// If no data returned, fetch the updated item separately
						const { data: refreshedData, error: refreshError } = await supabase
							.from("menu_items")
							.select("*")
							.eq("id", id)
							.single();

						if (refreshError) throw refreshError;

						get().updateMenuItem(id, refreshedData);
						showToast.success("Menu item updated successfully");
						return { data: refreshedData, error: null };
					}

					// Use the first item from the returned array
					const updatedItem = data[0];
					get().updateMenuItem(id, updatedItem);
					showToast.success("Menu item updated successfully");
					return { data: updatedItem, error: null };
				} catch (error) {
					console.error("Error updating menu:", error);
					showToast.error("Failed to update menu item");
					return { data: null, error };
				}
			},

			deleteMenuItemById: async (id) => {
				try {
					const { error } = await supabase
						.from("menu_items")
						.delete()
						.eq("id", id);

					if (error) throw error;

					get().deleteMenuItem(id);
					return { error: null };
				} catch (error) {
					console.error("Error deleting menu:", error);
					// 23503: order lines point at it (order_lines.menu_item_id is on delete restrict)
					if (error.code === "23503") {
						return { error: { ...error, message: "This item has sales history. Archive it instead." } };
					}
					return { error };
				}
			},

			archiveMenuItem: async (id) => {
				const { error } = await supabase
					.from("menu_items")
					.update({ archived_at: new Date().toISOString(), is_active: false })
					.eq("id", id);
				if (error) {
					console.error("Error archiving menu item:", error);
					return { error };
				}
				await get().fetchAllMenuItems();
				return { error: null };
			},

			unarchiveMenuItem: async (id) => {
				const { error } = await supabase.from("menu_items").update({ archived_at: null }).eq("id", id);
				if (error) {
					console.error("Error restoring menu item:", error);
					return { error };
				}
				await get().fetchAllMenuItems();
				return { error: null };
			},

			// Replaces a combo's members: [{ menu_item_id, quantity? }] in order.
			saveComboMembers: async (comboId, members) => {
				const { error: delError } = await supabase.from("combo_members").delete().eq("combo_id", comboId);
				if (delError) return { error: delError };
				if (members.length === 0) return { error: null };
				const { error } = await supabase.from("combo_members").insert(
					members.map((m, i) => ({
						combo_id: comboId,
						member_item_id: m.menu_item_id,
						quantity: m.quantity || 1,
						position: i + 1,
					}))
				);
				return { error };
			},

			toggleMenuStatus: async (id) => {
				try {
					const menu = get().allMenuItems.find((m) => m.id === id);
					if (!menu) throw new Error("Menu not found");

					const newStatus = !menu.is_active;
					const { error } = await supabase
						.from("menu_items")
						.update({ is_active: newStatus })
						.eq("id", id);

					if (error) throw error;

					get().updateMenuItem(id, { is_active: newStatus });
					showToast.success(
						`Menu item is now ${newStatus ? "active" : "inactive"}`
					);
					return { success: true };
				} catch (error) {
					console.error("Error toggling menu status:", error);
					return { success: false, error };
				}
			},

			fetchMenuItemExtras: async (menuItemId) => {
				set({ loadingExtras: true });
				try {
					const { data, error } = await supabase
						.from("menu_item_extras")
						.select(
							`
							*,
							extra_item:extra_item_id (
								id,
								name_burmese,
								name_english,
								price,
								category,
								is_active
							)
						`
						)
						.eq("menu_item_id", menuItemId)
						.eq("is_active", true)
						.order("sort_order");

					if (error) throw error;

					// Filter out inactive items and flatten
					const filteredData = (data || [])
						.filter((extra) => extra.extra_item && extra.extra_item.is_active)
						.map((extra) => ({
							...extra,
							name_burmese: extra.extra_item.name_burmese,
							name_english: extra.extra_item.name_english,
						}));

					set({ menuItemExtras: filteredData });
					return filteredData;
				} catch (error) {
					console.error("Error fetching menu item extras:", error);
					showToast.error("Failed to load extras");
					return []; // Return empty array on error
				} finally {
					set({ loadingExtras: false });
				}
			},

			// Add extra to menu item
			addMenuItemExtra: async (extraData) => {
				try {
					const { data, error } = await supabase
						.from("menu_item_extras")
						.insert([extraData])
						.select()
						.single();

					if (error) throw error;

					// Refresh the list
					await get().fetchMenuItemExtras(extraData.menu_item_id);
					showToast.success("Extra added successfully");

					return data;
				} catch (error) {
					console.error("Error adding menu item extra:", error);
					showToast.error("Failed to add extra");
				}
			},

			// Update menu item extra
			updateMenuItemExtra: async (id, updates) => {
				try {
					const { error } = await supabase
						.from("menu_item_extras")
						.update(updates)
						.eq("id", id);

					if (error) throw error;

					// Refresh the list for the current menu item
					const currentItemId = updates.menu_item_id; // Try to get from updates
					if (currentItemId) {
						await get().fetchMenuItemExtras(currentItemId);
					}
					// No toast for silent reordering
				} catch (error) {
					console.error("Error updating menu item extra:", error);
					showToast.error("Failed to update extra");
				}
			},

			// Remove extra from menu item
			removeMenuItemExtra: async (id) => {
				try {
					const { error } = await supabase
						.from("menu_item_extras")
						.update({ is_active: false })
						.eq("id", id);

					if (error) throw error;
					// No need to fetch here if it was successful, as components handle state
				} catch (error) {
					console.error("Error removing menu item extra:", error);
					showToast.error("Failed to remove extra");
				}
			},
		}),
		{
			name: "menu-store",
			partialize: (state) => ({
				allMenuItems: state.allMenuItems,
				// Don't persist filter states
			}),
		}
	)
);

export default useMenuStore;
