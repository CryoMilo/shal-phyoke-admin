import { supabase } from "../services/supabase";
import { run } from "./client";
import { DEFAULT_OPENING_DAYS } from "../constants";
import { toBangkokDateString } from "../utils/dateUtils";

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

// The app_settings row: sidebar permissions, the opening days and the kitchen ticket switch (create_order reads it).
// Missing parts fall back to defaults.
const toStaffAccess = (v) => ({
	permissions: v.permissions ? upgradePermissions(v.permissions) : DEFAULT_PERMISSIONS,
	openingDays: v.openingDays ?? DEFAULT_OPENING_DAYS,
	autoPrintKitchenTicket: v.autoPrintKitchenTicket ?? false,
});
export const getStaffAccess = async () => toStaffAccess(await getSetting(KEY));

// patch: only the parts that change; the rest of the row stays as saved.
export const saveStaffAccess = async (patch) => toStaffAccess(await saveSetting(KEY, { ...(await getSetting(KEY)), ...patch }));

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

// Settings › Closed days: [{ id, from_day, to_day, why }], the ones over now left out.
export const listClosedDays = () => run(supabase.from("closed_days").select("id, from_day, to_day, why").gte("to_day", toBangkokDateString(new Date())).order("from_day"));
export const addClosedDays = (row) => run(supabase.from("closed_days").insert(row));
export const removeClosedDays = (id) => run(supabase.from("closed_days").delete().eq("id", id));
