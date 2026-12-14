// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from "react";
import * as auth from "../api/auth";
import { clearQueryCache } from "../queries/client";
import { roleOf } from "../utils/roles";

const AuthContext = createContext({});

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
	const [user, setUser] = useState(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		auth
			.getSession()
			.then((session) => setUser(session?.user ?? null))
			.catch(() => setUser(null))
			.finally(() => setLoading(false));

		return auth.onAuthChange((session) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});
	}, []);

	// Screens expect { data, error } back, never a throw.
	const signIn = async (email, password) => {
		try {
			const data = await auth.signInWithEmail(email, password);
			if (data?.user) setUser(data.user);
			return { data, error: null };
		} catch (error) {
			return { data: null, error };
		}
	};

	// Staff and device accounts: username + 6-digit PIN, checked (with lockout) by the staff-login Edge Function.
	const signInWithPin = async (username, pin) => {
		try {
			const data = await auth.signInWithPin(username, pin);
			if (data?.user) setUser(data.user);
			return { data, error: null };
		} catch (error) {
			return { data: null, error };
		}
	};

	// Clears the cached data too, so the next account on a shared phone never sees this one's.
	const signOut = async () => {
		try {
			await auth.signOut();
		} catch (error) {
			return { error };
		}
		await clearQueryCache();
		setUser(null);
		return { error: null };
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
			const data = await auth.setSession({ access_token, refresh_token }).catch(() => null);
			if (data?.user) setUser(data.user);
		},
	};

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
