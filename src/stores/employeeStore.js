import { create } from "zustand";
import { supabase } from "../services/supabase";
import { showToast } from "../utils/toastUtils";
import { invokeAccounts } from "./accountStore";

const useEmployeeStore = create((set, get) => ({
	employees: [],
	loading: false,
	activeTab: "employees",

	setActiveTab: (tab) => set({ activeTab: tab }),

	fetchEmployees: async () => {
		set({ loading: true });
		try {
			const { data, error } = await supabase
				.from("employees")
				.select("*")
				.order("name");

			if (error) throw error;
			set({ employees: data || [], loading: false });
		} catch (error) {
			console.error("Error fetching employees:", error);
			showToast.error("Failed to load employees");
			set({ loading: false });
		}
	},

	// Goes through the staff-accounts function so the employee and their PIN sign-in are created together.
	addEmployee: async (employeeData, username) => {
		set({ loading: true });
		const { data, error } = await invokeAccounts("create_employee", {
			employee: employeeData,
			username: username || undefined,
		});
		if (error) {
			showToast.error(error.message);
			set({ loading: false });
			return { success: false, error };
		}
		set((state) => ({
			employees: [...state.employees, data.employee].sort((a, b) => a.name.localeCompare(b.name)),
			loading: false,
		}));
		showToast.success(
			data.account
				? `Employee added: ${data.employee.name}. Sign-in: ${data.account.username}`
				: `Employee added: ${data.employee.name}`
		);
		return { success: true, data: data.employee };
	},

	updateEmployee: async (id, updates) => {
		set({ loading: true });
		try {
			const { data, error } = await supabase
				.from("employees")
				.update({
					...updates,
					updated_at: new Date().toISOString(),
				})
				.eq("id", id)
				.select()
				.single();

			if (error) throw error;

			set((state) => ({
				employees: state.employees
					.map((e) => (e.id === id ? data : e))
					.sort((a, b) => a.name.localeCompare(b.name)),
				loading: false,
			}));

			showToast.success(`Employee updated: ${data.name}`);
			return { success: true, data };
		} catch (error) {
			console.error("Error updating employee:", error);
			showToast.error(error.message || "Failed to update employee");
			set({ loading: false });
			return { success: false, error };
		}
	},

	// Deletes the employee and their sign-in. Refused (with a reason) if they have delivery trips.
	deleteEmployee: async (id) => {
		const employee = get().employees.find((e) => e.id === id);
		set({ loading: true });
		const { error } = await invokeAccounts("delete_employee", { employee_id: id });
		if (error) {
			showToast.error(error.message);
			set({ loading: false });
			return { success: false, error };
		}
		set((state) => ({
			employees: state.employees.filter((e) => e.id !== id),
			loading: false,
		}));
		showToast.success(`Employee removed: ${employee?.name || "Employee"}`);
		return { success: true };
	},
}));

export default useEmployeeStore;
