// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { roleOf } from "../utils/roles";

const AuthContext = createContext({});

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
	const [user, setUser] = useState(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		supabase.auth.getSession().then(({ data: { session } }) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});

		const {
			data: { subscription },
		} = supabase.auth.onAuthStateChange((_event, session) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});

		return () => subscription.unsubscribe();
	}, []);

	const signIn = async (email, password) => {
		const { data, error } = await supabase.auth.signInWithPassword({
			email,
			password,
		});
		if (data?.user) {
			setUser(data.user);
		}
		return { data, error };
	};

	// Staff and device accounts: username + 6-digit PIN, checked (with lockout) by the staff-login Edge Function.
	const signInWithPin = async (username, pin) => {
		const { data, error } = await supabase.functions.invoke("staff-login", {
			body: { username, pin },
		});
		if (error) {
			const body = await error.context?.json?.().catch(() => null);
			return { error: { message: body?.error ?? "Sign-in failed. Check your connection." } };
		}
		const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
			access_token: data.access_token,
			refresh_token: data.refresh_token,
		});
		if (sessionData?.user) setUser(sessionData.user);
		return { data: sessionData, error: sessionError };
	};

	const signOut = async () => {
		const { error } = await supabase.auth.signOut();
		if (!error) {
			setUser(null);
		}
		return { error };
	};

	// Role comes from app_metadata (server-written), never user_metadata.
	const { role, modules } = roleOf(user);

	const value = {
		user,
		// Keep profile shape for any components still referencing profile.full_name / profile.email
		profile: user
			? {
					id: user.id,
					email: user.email,
					full_name: user.user_metadata?.full_name ?? null,
					role,
			  }
			: null,
		loading,
		role,
		modules,
		signIn,
		signInWithPin,
		signOut,
		isAdmin: role === "admin",
		isStaff: role === "staff",
		isDevice: role === "device",
		// Server-enforced (RLS sees no role until it's cleared): an admin-set staff PIN must be replaced first.
		mustChangePin: !!user?.app_metadata?.must_change_pin,
		// After change_own_pin: use the fresh session it returns (the old one ends with the PIN change).
		adoptSession: async ({ access_token, refresh_token } = {}) => {
			if (!access_token) return signOut();
			const { data } = await supabase.auth.setSession({ access_token, refresh_token });
			if (data?.user) setUser(data.user);
		},
	};

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
