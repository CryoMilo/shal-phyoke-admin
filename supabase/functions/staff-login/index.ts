// POST { username, pin } -> { access_token, refresh_token }
// Public on purpose (the sign-in screen has no session yet). 5 wrong PINs lock the account for 15 minutes;
// only an admin can unlock early (staff-accounts "unlock"). One internet address gets 30 tries in 15 minutes (the whole
// shop shares one), so nobody can walk through usernames. Inactive employees can't sign in.
import { cors, isPin, isUsername, json, normUsername, pinSignIn, rateOk, serviceClient, WRONG } from "../_shared/pin.ts";

const lockedMessage = (until: string) =>
	`Too many wrong PINs. Try again after ${new Date(until).toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}, or ask an admin to unlock.`;

Deno.serve(async (req) => {
	if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
	if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

	try {
		const body = await req.json().catch(() => ({}));
		const username = normUsername(body.username);
		const pin = body.pin;
		if (!isUsername(username) || !isPin(pin)) return json({ error: WRONG }, 401);

		const db = serviceClient();
		// Set by Cloudflare in front of Supabase; a caller can't fake it.
		const ip = req.headers.get("cf-connecting-ip");
		if (ip && !(await rateOk(db, `login:${ip}`, 30, 900))) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
		const { data: account, error } = await db
			.from("shop_accounts")
			.select("id, employees(is_active)")
			.eq("username", username)
			.maybeSingle();
		if (error) throw error;
		// deno-lint-ignore no-explicit-any
		if (!account || (account as any).employees?.is_active === false) return json({ error: WRONG }, 401);

		// Claim the attempt before checking the PIN, so parallel guesses can't get past 5.
		const { data: attempt, error: attemptError } = await db.rpc("shop_account_attempt", { account_id: account.id });
		if (attemptError) throw attemptError;
		if (attempt == null) {
			const { data: now } = await db.from("shop_accounts").select("locked_until").eq("id", account.id).single();
			if (now?.locked_until && new Date(now.locked_until) > new Date()) {
				return json({ error: lockedMessage(now.locked_until), locked_until: now.locked_until }, 423);
			}
			return json({ error: "Too many tries at once. Wait a moment and try again." }, 429);
		}

		const result = await pinSignIn(account.id, username, pin);
		if (result.failure) {
			// The 5th attempt always ends in an expiring lock, so the counter can't stay stuck at 5.
			if (attempt >= 5) {
				const { data: lockedUntil, error: lockError } = await db.rpc("shop_account_lock", { account_id: account.id });
				if (lockError) throw lockError;
				return json({ error: lockedMessage(lockedUntil), locked_until: lockedUntil }, 423);
			}
			if (result.failure === "unavailable") return json({ error: "Sign-in is busy. Wait a minute and try again." }, 503);
			return json({ error: WRONG }, 401);
		}

		await db
			.from("shop_accounts")
			.update({ failed_attempts: 0, last_login_at: new Date().toISOString() })
			.eq("id", account.id);
		return json({ access_token: result.session!.access_token, refresh_token: result.session!.refresh_token });
	} catch (e) {
		console.error("staff-login failed", e);
		return json({ error: "Sign-in failed. Please try again." }, 500);
	}
});
