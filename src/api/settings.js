import { supabase } from "../services/supabase";
import { run } from "./client";
import { DEFAULT_OPENING_DAYS } from "../constants";

export const DEFAULT_PERMISSIONS = {
	admin: [
		"/dashboard",
		"/orders",
		"/customers",
		"/regular-menu",
		"/daily-expenses",
		"/monthly-overheads",
		"/cash",
		"/employees",
		"/quick-note-settings",
	],
	staff: [
		"/orders",
		"/customers",
		"/regular-menu",
		"/daily-expenses",
		"/quick-note-settings",
	],
};

// Saved permissions from before the Employees page: its old pages become /employees (admins only) or go.
// Cash (the count report) is always an admin page and never a staff one, whatever was saved.
const LEGACY = { "/employee-management": "/employees", "/delivery-trips": null, "/trip-summary": null };
const ADMIN_ONLY = ["/employees", "/cash"];
export const upgradePermissions = (p) => ({
	admin: [...new Set([...(p.admin ?? DEFAULT_PERMISSIONS.admin).map((x) => (x in LEGACY ? LEGACY[x] : x)).filter(Boolean), "/cash"])],
	staff: (p.staff ?? DEFAULT_PERMISSIONS.staff).filter((x) => !(x in LEGACY) && !ADMIN_ONLY.includes(x)),
});

const KEY = "sidebar_permissions";

// The app_settings row holds sidebar permissions plus two shop settings; missing parts fall back to defaults.
export const getStaffAccess = async () => {
	const row = await run(supabase.from("app_settings").select("value").eq("key", KEY).maybeSingle());
	const v = row?.value ?? {};
	return {
		permissions: v.permissions ? upgradePermissions(v.permissions) : DEFAULT_PERMISSIONS,
		autoPrintKitchenTicket: v.autoPrintKitchenTicket ?? false,
		openingDays: v.openingDays ?? DEFAULT_OPENING_DAYS,
	};
};

export const saveStaffAccess = async ({ permissions, autoPrintKitchenTicket, openingDays }) => {
	const value = { permissions, autoPrintKitchenTicket, openingDays };
	await run(
		supabase.from("app_settings").upsert({ key: KEY, value, updated_at: new Date().toISOString() }, { onConflict: "key" })
	);
	return value;
};
