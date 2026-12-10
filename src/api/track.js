import { createClient } from "@supabase/supabase-js";

// The customer is never signed in: an anon client with nothing stored in the browser.
const client = createClient(
	import.meta.env.VITE_SUPABASE_URL || "https://placeholder.supabase.co",
	import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "placeholder-key",
	{ auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
);

export const fetchStatus = (token) => client.rpc("get_order_status", { p_token: token });

export const proofUrl = (path) => client.storage.from("order-proofs").getPublicUrl(path).data.publicUrl;
