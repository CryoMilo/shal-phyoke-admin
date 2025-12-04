import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../services/supabase";

export const useRotatingMenuStore = create(
	persist(
		(set, get) => ({
			rotatingMenus: [],
			loading: false,
			searchQuery: "",
			activeCategory: "all",
			showActiveOnly: true,
			filteredMenus: [],

			// Actions
			setRotatingMenus: (menus) => set({ rotatingMenus: menus }),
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
				const { rotatingMenus, searchQuery, activeCategory, showActiveOnly } = get();

				let filtered = rotatingMenus;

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
					filteredMenus: get().rotatingMenus,
				});
			},

			addMenu: (menu) => {
				set((state) => ({
					rotatingMenus: [...state.rotatingMenus, menu],
					filteredMenus: [...state.filteredMenus, menu],
				}));
			},

			updateMenu: (id, updatedMenu) => {
				set((state) => {
					const updatedMenus = state.rotatingMenus.map((menu) =>
						menu.id === id ? { ...menu, ...updatedMenu } : menu
					);

					return {
						rotatingMenus: updatedMenus,
						filteredMenus: updatedMenus, // Will be re-filtered in applyFilters
					};
				});
				get().applyFilters();
			},

			deleteMenu: (id) => {
				set((state) => ({
					rotatingMenus: state.rotatingMenus.filter((menu) => menu.id !== id),
					filteredMenus: state.filteredMenus.filter((menu) => menu.id !== id),
				}));
			},

			fetchMenus: async () => {
				set({ loading: true });
				try {
					const { data, error } = await supabase
						.from("menu_items")
						.select("*")
						.in("category", [
							"Chicken",
							"Pork",
							"Beef",
							"Vege",
							"Salad",
							"Seafood",
							"Special",
							"Soup",
							"Side",
						])
						.order("created_at", { ascending: false });

					if (error) throw error;

					set({
						rotatingMenus: data || [],
						filteredMenus: data || [],
						loading: false,
					});
				} catch (error) {
					console.error("Error fetching menus:", error);
					set({ loading: false });
				}
			},

			fetchMenuWithId: async (id) => {
				try {
					const { data, error } = await supabase
						.from("menu_items")
						.select("*")
						.eq("id", id)
						.single();

					if (error) throw error;
					return { data, error: null };
				} catch (error) {
					console.error("Error fetching menu by id:", error);
					return { data: null, error };
				}
			},
		}),
		{
			name: "rotating-menu-store",
			partialize: (state) => ({ rotatingMenus: state.rotatingMenus }),
		}
	)
);

export default useRotatingMenuStore;

