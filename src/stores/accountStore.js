import { create } from "zustand";
import { supabase } from "../services/supabase";
import { showToast } from "../utils/toastUtils";

// Calls the staff-accounts Edge Function. Returns { data } or { error } with the server's message.
export const invokeAccounts = async (action, params = {}) => {
	const { data, error } = await supabase.functions.invoke("staff-accounts", {
		body: { action, ...params },
	});
	if (!error) return { data };
	const body = await error.context?.json?.().catch(() => null);
	return { error: { message: body?.error ?? "Could not reach the server. Check your connection." } };
};

// PIN sign-in accounts (staff and shared devices). Admin only: RLS hides the table from everyone else.
const useAccountStore = create((set, get) => ({
	accounts: [],
	loading: false,

	fetchAccounts: async () => {
		set({ loading: true });
		const { data, error } = await supabase
			.from("shop_accounts")
			.select("id, username, kind, employee_id, allowed_modules, locked_until, last_login_at")
			.order("username");
		if (error) showToast.error("Failed to load sign-in accounts");
		set({ accounts: data ?? [], loading: false });
	},

	// Runs an action, toasts the outcome, refreshes the list. Returns true on success.
	run: async (action, params, successMessage) => {
		const { error } = await invokeAccounts(action, params);
		if (error) {
			showToast.error(error.message);
			return false;
		}
		if (successMessage) showToast.success(successMessage);
		await get().fetchAccounts();
		return true;
	},

	accountForEmployee: (employeeId) => get().accounts.find((a) => a.employee_id === employeeId),
}));

export const isLocked = (account) => !!account?.locked_until && new Date(account.locked_until) > new Date();

export default useAccountStore;
