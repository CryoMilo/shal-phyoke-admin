import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../services/supabase";

export const useRegularMenuStore = create(
	persist(
		(set, get) => ({
			regularMenus: [],
			loading: false,
			setRegularMenus: (menus) => set({ regularMenus: menus }),
			setLoading: (loading) => set({ loading }),
			addRegularMenu: (menu) =>
				set((state) => ({ regularMenus: [...state.regularMenus, menu] })),
			updateRegularMenu: (id, updatedMenu) =>
				set((state) => ({
					regularMenus: state.regularMenus.map((menu) =>
						menu.id === id ? { ...menu, ...updatedMenu } : menu
					),
				})),
			deleteRegularMenu: (id) =>
				set((state) => ({
					regularMenus: state.regularMenus.filter((menu) => menu.id !== id),
				})),

			getMenusByCategory: (category) => {
				const state = get();
				return state.regularMenus.filter((menu) => menu.category === category);
			},

			fetchMenus: async () => {
				set({ loading: true });
				try {
					const { data, error } = await supabase
						.from("regular_menu")
						.select("*")
						.order("category", { ascending: true })
						.order("name_english", { ascending: true });

					if (error) throw error;
					set({ regularMenus: data || [], loading: false });
				} catch (error) {
					console.error("Error fetching menus:", error);
					set({ loading: false });
				}
			},

			createMenu: async (menuData) => {
				try {
					const { data, error } = await supabase
						.from("regular_menu")
						.insert([menuData])
						.select()
						.single();

					if (error) throw error;

					get().addRegularMenu(data);
					return { data, error: null };
				} catch (error) {
					console.error("Error creating menu:", error);
					return { data: null, error };
				}
			},

			updateMenuById: async (id, menuData) => {
				try {
					const { data, error } = await supabase
						.from("regular_menu")
						.update(menuData)
						.eq("id", id)
						.select()
						.single();

					if (error) throw error;

					get().updateRegularMenu(id, data);
					return { data, error: null };
				} catch (error) {
					console.error("Error updating menu:", error);
					return { data: null, error };
				}
			},

			deleteMenuById: async (id) => {
				try {
					const { error } = await supabase
						.from("regular_menu")
						.delete()
						.eq("id", id);

					if (error) throw error;

					get().deleteRegularMenu(id);
					return { error: null };
				} catch (error) {
					console.error("Error deleting menu:", error);
					return { error };
				}
			},
		}),
		{
			name: "regular-menu-store-v2",
			partialize: (state) => ({ regularMenus: state.regularMenus }),
		}
	)
);
