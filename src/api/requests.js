import { supabase } from "../services/supabase";
import { ApiError, run } from "./client";

const URL_BASE = import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co";

// Order requests from the order page (admins).
export const listRequests = () => run(supabase.rpc("order_requests"));

// The foods that can run out in one request, for Revise: { key, name, qty, in, also }.
export const requestFoods = (id) => run(supabase.rpc("request_foods", { p_draft: id }));

// Pillow's POS routes: count, stock, fee, approve, revise, paid, cancel. A refusal throws with the server's code (409 no_longer, short, ...); short says what is missing.
export const posAct = async (route, body) => {
	const token = (await supabase.auth.getSession()).data.session?.access_token;
	let res;
	try {
		res = await fetch(`${URL_BASE}/functions/v1/messenger/pos/${route}`, {
			method: "POST",
			headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
			body: JSON.stringify(body),
		});
	} catch (e) {
		throw new ApiError("Network problem, try again", { cause: e });
	}
	if (res.ok) return;
	const { code, short } = await res.json().catch(() => ({}));
	const message =
		code === "no_longer" ? "Already handled" : code === "auth" ? "Logged out on this device, sign in again" : "Couldn't send, try again";
	throw Object.assign(new ApiError(message, { code: code ?? String(res.status) }), { short });
};
