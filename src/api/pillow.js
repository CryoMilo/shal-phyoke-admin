import { supabase } from "../services/supabase";
import { run } from "./client";
import { getSetting, saveSetting } from "./settings";
import { compressImage } from "../utils/compressImage";
import { unusedPictures } from "../components/settings/appHome";

// Settings › Pillow: the Messenger bot's on/off switch and the Canva menu links it sends. Unset = on, no links.
// seen: an admin has opened the page, so the Settings row drops its New tag.
export const getPillow = async () => {
	const v = await getSetting("pillow");
	return { ...v, enabled: v.enabled !== false, menuLinks: { day: v.menuLinks?.day ?? "", night: v.menuLinks?.night ?? "" } };
};
export const savePillow = (value) => saveSetting("pillow", value);

// One Bangkok day of Pillow's numbers (admins only): chats, replies, placed, hands_free, handovers by reason, feedback, tokens.
export const getPillowDay = (day) => run(supabase.rpc("pillow_day", { p_day: day }));

// ---- The Gemini key: replaced through pillow_set_gemini_key (kept in Vault); settings show only { last4, at, by }.
// The order page: delivery places (presets), the special request ticks, stamps and coupons. One row, saved whole.
export const getOrderPage = () => getSetting("order_page");
export const saveOrderPage = (value) => saveSetting("order_page", value);

export const getKeyMeta = () => getSetting("pillow_key");
export const setGeminiKey = (key) => run(supabase.rpc("pillow_set_gemini_key", { p_key: key }));
// Asks Google whether the key is accepted, from the admin's browser; the key goes nowhere else.
// shortcut: lists models (works on a key whose daily quota is used up); a real reply needs a message call.
export const testGeminiKey = async (key) => {
	const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key.trim() } });
	if (res.ok) return true;
	const body = await res.json().catch(() => ({}));
	throw new Error(body.error?.message || `Google said ${res.status}`);
};

// ---- Ways to pay (one per method and kind). Only admins can read or change them.
export const listWays = () => run(supabase.from("payment_ways").select("*").order("method").order("kind"));

// Saving a default clears the method's other default first (one default per method).
export const saveWay = async (way) => {
	const row = { ...way, updated_at: new Date().toISOString() };
	if (row.is_default) {
		let q = supabase.from("payment_ways").update({ is_default: false }).eq("method", row.method).eq("is_default", true);
		if (row.id) q = q.neq("id", row.id);
		await run(q);
	}
	return run(supabase.from("payment_ways").upsert(row, { onConflict: "method,kind" }).select().single());
};

export const removeWay = async ({ id, image_path }) => {
	await run(supabase.from("payment_ways").delete().eq("id", id));
	if (image_path) await run(supabase.storage.from("pillow").remove([image_path]));
};

// A new QR gets a new name, so the bot never sends a cached old picture. Returns the storage path.
export const uploadQr = async (method, file) => {
	const path = `qr/${method}-${Date.now()}.${file.name.split(".").pop() || "jpg"}`;
	await run(supabase.storage.from("pillow").upload(path, file, { contentType: file.type || "image/jpeg" }));
	return path;
};
export const removeQr = (path) => run(supabase.storage.from("pillow").remove([path]));
export const qrUrl = async (path) => (await run(supabase.storage.from("pillow").createSignedUrl(path, 3600))).signedUrl;

// App home pictures (banners, category cards) and Pillow's greeting picture (folder "greeting"): made smaller first, then
// into the public order-page bucket. Returns the path the settings keep; the URL is built from it.
export const uploadHomePicture = async (file, max = 1600, folder = "home") => {
	const small = await compressImage(file, max, 0.82).catch(() => file);
	const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
	await run(supabase.storage.from("order-page").upload(path, small, { cacheControl: "31536000", contentType: small.type || "image/jpeg" }));
	return path;
};
export const homePictureUrl = (path) => supabase.storage.from("order-page").getPublicUrl(path).data.publicUrl;
// After a save: delete the home/ pictures the setting as stored (read again, not this page's copy) no longer uses (Damian, 2026-12-23).
export const pruneHomePictures = async () => {
	const [files, page] = await Promise.all([run(supabase.storage.from("order-page").list("home", { limit: 1000 })), getOrderPage()]);
	const gone = unusedPictures((files ?? []).filter((f) => f.id), page.home); // folders have no id
	if (gone.length) await run(supabase.storage.from("order-page").remove(gone));
};
