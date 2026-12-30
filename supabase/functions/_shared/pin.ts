// Shared by staff-login and staff-accounts.
import { createClient } from "npm:@supabase/supabase-js@2";

export const MODULES = ["pos", "menu", "print"]; // print: the shop computer (tickets and sounds)
export const WRONG = "Wrong username or PIN";

export const isPin = (s: unknown): s is string => typeof s === "string" && /^\d{6}$/.test(s);
export const isUsername = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9._-]{3,20}$/.test(s);
export const normUsername = (s: unknown) => String(s ?? "").trim().toLowerCase();
export const emailFor = (username: string) => `${username}@pin.shalphyoke.invalid`;
export const isModuleList = (m: unknown): m is string[] =>
	Array.isArray(m) && m.length > 0 && m.every((x) => MODULES.includes(x)) && new Set(m).size === m.length;

// "1999-03-07" -> "070399"
export const pinFromBirthDate = (date: unknown) => {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ""));
	return m ? `${m[3]}${m[2]}${m[1].slice(2)}` : null;
};

// The auth password is HMAC(PIN_PEPPER, user_id:pin). The pepper lives only in the function secrets,
// so knowing a username and PIN is not enough to sign in through Supabase Auth directly (no lockout there).
export async function derivePassword(userId: string, pin: string) {
	const pepper = Deno.env.get("PIN_PEPPER");
	if (!pepper || pepper.length < 32) throw new Error("PIN_PEPPER secret is missing or shorter than 32 characters");
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${userId}:${pin}`)));
	// "Pp1!" prefix: satisfies any Auth password-character rule the dashboard may have.
	return "Pp1!" + btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const url = () => Deno.env.get("SUPABASE_URL")!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
export const serviceClient = () => createClient(url(), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, noSession);
export const anonClient = () => createClient(url(), Deno.env.get("SUPABASE_ANON_KEY")!, noSession);

// Counts a try (rate_hits); true while the key is within its limit. If counting fails, people can still get in.
export async function rateOk(db: ReturnType<typeof serviceClient>, key: string, max: number, seconds: number) {
	const { data, error } = await db.rpc("rate_ok", { p_key: key, p_max: max, p_seconds: seconds });
	if (error) console.error("rate_ok", error.message);
	return data !== false;
}

export const cors = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Signs in with the derived password. Returns the session, or "wrong" / "unavailable" (e.g. Auth rate limit).
export async function pinSignIn(userId: string, username: string, pin: string) {
	try {
		const { data, error } = await anonClient().auth.signInWithPassword({
			email: emailFor(username),
			password: await derivePassword(userId, pin),
		});
		if (data?.session) return { session: data.session };
		return { failure: error?.status === 400 ? "wrong" : "unavailable" } as const;
	} catch (e) {
		console.error("pin sign-in error", e);
		return { failure: "unavailable" } as const;
	}
}
