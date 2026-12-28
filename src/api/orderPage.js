import { compressImage } from "../utils/compressImage";
import { createClient } from "@supabase/supabase-js";

// The customer never signs in: the link token is the only key. Reads of the menu go straight to the database
// (a token-locked function); everything else goes through Pillow's /page routes, which answer with the state.
const URL_BASE = import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co";
const client = createClient(URL_BASE, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "placeholder-key", {
	auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const PAGE = `${URL_BASE}/functions/v1/messenger/page`;

export class PageError extends Error {
	constructor(status, body) {
		super(body?.code ?? `http ${status}`);
		this.status = status;
		this.body = body ?? {};
	}
}

// A read with no answer in 15 s is given up, so a lost connection can't hold back the next one.
const patience = () => {
	const stop = new AbortController();
	setTimeout(() => stop.abort(), 15_000);
	return stop.signal;
};

export async function readMenu(token) {
	const { data, error } = await client.rpc("order_page_menu", { p_token: token }).abortSignal(patience());
	if (error) throw error;
	return data; // null: the link is unknown or expired
}

// My orders: this chat's last 20 orders, [] when none, null when the link is unknown.
export async function readHistory(token) {
	const { data, error } = await client.rpc("order_page_history", { p_token: token });
	if (error) throw error;
	return data;
}

// Two fingerprints, <customer>.<orders>: the first differs once the shop merges them or gives a coupon, the second when their order moves.
export async function readMark(token) {
	const { data, error } = await client.rpc("order_page_mark", { p_token: token }).abortSignal(patience());
	if (error) throw error;
	return data;
}

// Tells when this customer's order changed; the message is empty, so read again. The channel is named by a hash of the link
// (bot_orders_broadcast_requests), never the link itself. onLive: whether the line is up. Returns the stop function.
export function listenOrder(token, onChange, onLive) {
	let channel = null;
	let stopped = false;
	const join = async () => {
		const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
		if (stopped) return;
		const name = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
		channel = client
			.channel(`order:${name}`)
			.on("broadcast", { event: "changed" }, () => onChange())
			.subscribe((status) => !stopped && onLive(status === "SUBSCRIBED"));
	};
	join().catch(() => !stopped && onLive(false));
	return () => {
		stopped = true;
		if (channel) client.removeChannel(channel);
	};
}

async function call(path, init) {
	const res = await fetch(`${PAGE}/${path}`, { method: "POST", ...init });
	const body = await res.json().catch(() => null);
	if (!res.ok) throw new PageError(res.status, body);
	return body;
}
export const act = (path, token, body = {}, signal) =>
	call(path, { signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, token }) });
export const readState = (token) => act("state", token, {}, patience());
// Slips come off phone cameras or screenshots: shrink to 1600 px JPEG first, sharp enough to read a transfer.
export async function uploadSlip(token, file, pay) {
	const small = await compressImage(file, 1600, 0.8).catch(() => file);
	const form = new FormData();
	form.set("token", token);
	form.set("pay", pay);
	form.set("file", small, "slip.jpg");
	return call("slip", { body: form });
}

// Damian's pictures for the home cards, in the public "order-page" bucket: popular.webp, cat-<category>.webp.
// A name starting with "/" is a picture that ships with the app.
export const pictureUrl = (name) => (name.startsWith("/") ? name : client.storage.from("order-page").getPublicUrl(name).data.publicUrl);
