import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";

// The staff-accounts Edge Function; its refusals carry a message for the user in the body.
export const accountAction = async (action, params = {}) => {
	const { data, error } = await supabase.functions.invoke("staff-accounts", { body: { action, ...params } });
	if (!error) return data;
	const body = await error.context?.json?.().catch(() => null);
	throw new ApiError(body?.error ?? "Could not reach the server. Check your connection.", { cause: error });
};

// PIN sign-in accounts (staff and shared devices). Admin only: RLS hides the table from everyone else.
export const listAccounts = () =>
	run(
		supabase
			.from("shop_accounts")
			.select("id, username, kind, employee_id, allowed_modules, locked_until, last_login_at")
			.order("username")
	);

export const isLocked = (account) => !!account?.locked_until && new Date(account.locked_until) > new Date();
