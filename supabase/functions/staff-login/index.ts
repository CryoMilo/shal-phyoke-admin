// POST { username, pin } -> { access_token, refresh_token }
// Public on purpose (the sign-in screen has no session yet). 5 wrong PINs lock the account for 15 minutes;
// only an admin can unlock early (staff-accounts "unlock").
import { cors, isPin, isUsername, json, normUsername, pinSignIn, serviceClient, WRONG } from "../_shared/pin.ts";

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
		const { data: account, error } = await db
			.from("shop_accounts")
			.select("id, locked_until")
			.eq("username", username)
			.maybeSingle();
		if (error) throw error;
		if (!account) return json({ error: WRONG }, 401);

		if (account.locked_until && new Date(account.locked_until) > new Date()) {
			return json({ error: lockedMessage(account.locked_until), locked_until: account.locked_until }, 423);
		}

		const result = await pinSignIn(account.id, username, pin);
		if (result.failure === "unavailable") {
			return json({ error: "Sign-in is busy. Wait a minute and try again." }, 503);
		}
		if (result.failure === "wrong") {
			const { data: counted, error: countError } = await db.rpc("shop_account_failed", { account_id: account.id });
			if (countError) throw countError;
			const lockedUntil = counted?.[0]?.locked_until;
			if (lockedUntil && new Date(lockedUntil) > new Date()) {
				return json({ error: lockedMessage(lockedUntil), locked_until: lockedUntil }, 423);
			}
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
