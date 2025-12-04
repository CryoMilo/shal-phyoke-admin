import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../services/supabase";

export const useRegularMenuStore = create(
	persist(
		(set, get) => ({
			menus: [],
			loading: false,
			searchQuery: "",
			activeCategory: "all",
			showActiveOnly: true,
			filteredMenus: [],

			// Actions
			setMenus: (menus) => set({ menus }),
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

			applyFilters: () => {
				const { menus, searchQuery, activeCategory, showActiveOnly } = get();

				let filtered = menus;

				// Apply search filter
				if (searchQuery.trim()) {
					const query = searchQuery.toLowerCase();
					filtered = filtered.filter(
						(menu) =>
							menu.name_english?.toLowerCase().includes(query) ||
							menu.name_burmese?.toLowerCase().includes(query) ||
							menu.name_thai?.toLowerCase().includes(query) ||
							menu.description?.toLowerCase().includes(query)
					);
				}

				// Apply category filter
				if (activeCategory !== "all") {
					filtered = filtered.filter(
						(menu) => menu.category === activeCategory
					);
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
					filteredMenus: get().menus,
				});
			},

			addMenu: (menu) => {
				set((state) => ({
					menus: [...state.menus, menu],
					filteredMenus: [...state.filteredMenus, menu],
				}));
			},

			updateMenu: (id, updatedMenu) => {
				set((state) => {
					const updatedMenus = state.menus.map((menu) =>
						menu.id === id ? { ...menu, ...updatedMenu } : menu
					);

					return {
						menus: updatedMenus,
						filteredMenus: updatedMenus, // Will be re-filtered in applyFilters
					};
				});
				get().applyFilters();
			},

			deleteMenu: (id) => {
				set((state) => ({
					menus: state.menus.filter((menu) => menu.id !== id),
					filteredMenus: state.filteredMenus.filter((menu) => menu.id !== id),
				}));
			},

			// Get menus by specific category
			getMenusByCategory: (category) => {
				const state = get();
				return state.menus.filter((menu) => menu.category === category);
			},

			// Get all regular items
			getAllRegularItems: () => {
				return get().menus;
			},

			fetchMenus: async () => {
				set({ loading: true });
				try {
					// Changed from menu_items to regular_menu table
					const { data, error } = await supabase
						.from("regular_menu")
						.select("*")
						.order("category", { ascending: true })
						.order("name_english", { ascending: true });

					if (error) throw error;

					set({
						menus: data || [],
						filteredMenus: data || [],
						loading: false,
					});
				} catch (error) {
					console.error("Error fetching regular menus:", error);
					set({ loading: false });
				}
			},

			// Fetch by specific category
			fetchMenusByCategory: async (category) => {
				set({ loading: true });
				try {
					// Changed from menu_items to regular_menu table
					const { data, error } = await supabase
						.from("regular_menu")
						.select("*")
						.eq("category", category)
						.order("name_english", { ascending: true });

					if (error) throw error;

					// Update only the specific category items in state
					const state = get();
					const otherMenus = state.menus.filter(
						(menu) => menu.category !== category
					);
					set({
						menus: [...otherMenus, ...(data || [])],
						filteredMenus: [...otherMenus, ...(data || [])],
						loading: false,
					});

					return { data, error: null };
				} catch (error) {
					console.error(`Error fetching ${category} menus:`, error);
					set({ loading: false });
					return { data: null, error };
				}
			},

			createMenu: async (menuData) => {
				try {
					// Changed from menu_items to regular_menu table
					const { data, error } = await supabase
						.from("regular_menu")
						.insert([menuData])
						.select()
						.single();

					if (error) throw error;

					get().addMenu(data);
					get().applyFilters();
					return { data, error: null };
				} catch (error) {
					console.error("Error creating regular menu:", error);
					return { data: null, error };
				}
			},

			updateMenuById: async (id, menuData) => {
				try {
					// Changed from menu_items to regular_menu table
					const { data, error } = await supabase
						.from("regular_menu")
						.update(menuData)
						.eq("id", id)
						.select()
						.single();

					if (error) throw error;

					get().updateMenu(id, data);
					return { data, error: null };
				} catch (error) {
					console.error("Error updating regular menu:", error);
					return { data: null, error };
				}
			},

			deleteMenuById: async (id) => {
				try {
					// Changed from menu_items to regular_menu table
					const { error } = await supabase
						.from("regular_menu")
						.delete()
						.eq("id", id);

					if (error) throw error;

					get().deleteMenu(id);
					return { error: null };
				} catch (error) {
					console.error("Error deleting regular menu:", error);
					return { error };
				}
			},

			// Toggle menu status (active/inactive)
			toggleMenuStatus: async (id) => {
				try {
					const menu = get().menus.find((m) => m.id === id);
					if (!menu) throw new Error("Menu not found");

					const newStatus = !menu.is_active;
					// Changed from menu_items to regular_menu table
					const { error } = await supabase
						.from("regular_menu")
						.update({ is_active: newStatus })
						.eq("id", id);

					if (error) throw error;

					get().updateMenu(id, { is_active: newStatus });
					return { success: true };
				} catch (error) {
					console.error("Error toggling regular menu status:", error);
					return { success: false, error };
				}
			},

			// Bulk operations
			bulkUpdateMenus: async (updates) => {
				try {
					// Changed from menu_items to regular_menu table
					const { data, error } = await supabase
						.from("regular_menu")
						.upsert(updates)
						.select();

					if (error) throw error;

					// Update local state
					const state = get();
					const updatedMenus = state.menus.map((menu) => {
						const update = updates.find((u) => u.id === menu.id);
						return update ? { ...menu, ...update } : menu;
					});

					// Add new menus that weren't in local state
					const newMenus = updates.filter(
						(update) => !state.menus.some((menu) => menu.id === update.id)
					);

					set({
						menus: [...updatedMenus, ...newMenus],
						filteredMenus: [...updatedMenus, ...newMenus],
					});
					get().applyFilters();
					return { data, error: null };
				} catch (error) {
					console.error("Error bulk updating regular menus:", error);
					return { data: null, error };
				}
			},

			// Get available categories for regular menu
			getAvailableCategories: () => {
				return [
					"Main", // Formerly Regular
					"Drink", // Formerly Regular_Drinks
					"Noodles",
					"Comfort",
					"Combo",
					"AddOn", // Formerly Regular_Extras
				];
			},
		}),
		{
			name: "regular-menu-store",
			partialize: (state) => ({ menus: state.menus }),
		}
	)
);
