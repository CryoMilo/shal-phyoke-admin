import { supabase } from "../services/supabase";
import { run } from "./client";
import { getSetting, saveSetting } from "./settings";

// Settings › Pillow: the Messenger bot's on/off switch and the Canva menu links it sends. Unset = on, no links.
// seen: an admin has opened the page, so the Settings row drops its New tag.
export const getPillow = async () => {
	const v = await getSetting("pillow");
	return { ...v, enabled: v.enabled !== false, menuLinks: { day: v.menuLinks?.day ?? "", night: v.menuLinks?.night ?? "" } };
};
export const savePillow = (value) => saveSetting("pillow", value);

// One Bangkok day of Pillow's numbers (admins only): chats, replies, placed, hands_free, handovers by reason, feedback, tokens.
export const getPillowDay = (day) => run(supabase.rpc("pillow_day", { p_day: day }));
