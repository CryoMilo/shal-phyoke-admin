import { supabase } from "../services/supabase";
import { run } from "./client";
import { DEFAULT_OPENING_DAYS } from "../constants";

export const DEFAULT_PERMISSIONS = {
	admin: [
		"/dashboard",
		"/orders",
		"/order-requests",
		"/customers",
		"/regular-menu",
		"/daily-expenses",
		"/monthly-overheads",
		"/cash",
		"/employees",
		"/quick-note-settings",
		"/closing-stock",
		"/buying",
	],
	staff: [
		"/orders",
		"/customers",
		"/regular-menu",
		"/daily-expenses",
		"/quick-note-settings",
		"/closing-stock",
		"/stock",
	],
};

// Saved permissions from before the Employees page: its old pages become /employees (admins only) or go.
// Cash (the count report) and Order requests are always admin pages and never staff ones, whatever was saved.
const LEGACY = { "/employee-management": "/employees", "/delivery-trips": null, "/trip-summary": null };
const ADMIN_ONLY = ["/employees", "/cash", "/order-requests", "/buying"];
export const upgradePermissions = (p) => ({
	admin: [...new Set([...(p.admin ?? DEFAULT_PERMISSIONS.admin).map((x) => (x in LEGACY ? LEGACY[x] : x)).filter(Boolean), "/cash", "/order-requests"])],
	staff: (p.staff ?? DEFAULT_PERMISSIONS.staff).filter((x) => !(x in LEGACY) && !ADMIN_ONLY.includes(x)),
});

const KEY = "sidebar_permissions";

export const getSetting = async (key) => (await run(supabase.from("app_settings").select("value").eq("key", key).maybeSingle()))?.value ?? {};
export const saveSetting = async (key, value) => {
	await run(supabase.from("app_settings").upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" }));
	return value;
};

// The app_settings row holds sidebar permissions plus the opening days; missing parts fall back to defaults.
export const getStaffAccess = async () => {
	const v = await getSetting(KEY);
	return {
		permissions: v.permissions ? upgradePermissions(v.permissions) : DEFAULT_PERMISSIONS,
		openingDays: v.openingDays ?? DEFAULT_OPENING_DAYS,
	};
};

// The row also holds the kitchen ticket switch (autoPrintKitchenTicket), which no page shows: keep what is there.
export const saveStaffAccess = async ({ permissions, openingDays }) => saveSetting(KEY, { ...(await getSetting(KEY)), permissions, openingDays });

// Settings › Dispatch message: { pickup, drop_phone, drop_nophone, call, pickupHeading, deliverHeading }; unset = default.
export const getDispatchTexts = () => getSetting("dispatch_message");
export const saveDispatchTexts = (texts) => saveSetting("dispatch_message", texts);

// Settings › Bot alerts (admins only): { texts, off, lateMinutes, nudgeMinutes, printerMinutes }.
export const getTelegramSettings = () => getSetting("telegram");
export const saveTelegramSettings = (value) => saveSetting("telegram", value);

// "Send test to Admins": a template draft { key, text } or a scheduled message { bot, text }.
export const sendTelegramTest = (extra) => run(supabase.rpc("telegram_send_test", { p_extra: extra }));

// Scheduled messages from the last 30 days on: waiting ones and what went out (or was skipped).
export const listScheduled = () =>
	run(
		supabase
			.from("telegram_scheduled")
			.select("id, bot, chat, text, send_at, sent_at")
			.gte("send_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
			.order("send_at")
	);

// date "2026-12-24" and time "09:00" are Bangkok time.
export const saveScheduled = ({ id, bot, chat, text, date, time }) => {
	const row = { bot, chat, text: text.trim(), send_at: new Date(`${date}T${time}:00+07:00`).toISOString() };
	return run(id ? supabase.from("telegram_scheduled").update(row).eq("id", id) : supabase.from("telegram_scheduled").insert(row));
};
export const cancelScheduled = (id) => run(supabase.from("telegram_scheduled").delete().eq("id", id));
