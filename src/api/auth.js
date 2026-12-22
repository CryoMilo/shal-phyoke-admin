import { supabase } from "../services/supabase";
import { run, ApiError } from "./client";

export const getSession = async () => (await run(supabase.auth.getSession())).session;

export const onAuthChange = (cb) => {
	const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session));
	return () => data.subscription.unsubscribe();
};

export const signInWithEmail = (email, password) => run(supabase.auth.signInWithPassword({ email, password }));

export const setSession = ({ access_token, refresh_token }) =>
	run(supabase.auth.setSession({ access_token, refresh_token }));

// Staff and device accounts: username + 6-digit PIN, checked (with lockout) by the staff-login Edge Function.
export const signInWithPin = async (username, pin) => {
	const { data, error } = await supabase.functions.invoke("staff-login", { body: { username, pin } });
	if (error) {
		const body = await error.context?.json?.().catch(() => null);
		throw new ApiError(body?.error ?? "Sign-in failed. Check your connection.", { cause: error });
	}
	return setSession(data);
};

// Local only: the default (global) logs the same account out on every other phone, and Pillow's POS routes refuse those.
export const signOut = () => run(supabase.auth.signOut({ scope: "local" }));

