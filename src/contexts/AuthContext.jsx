import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../services/supabase";

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
	const [user, setUser] = useState(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		// Initial session check
		supabase.auth.getSession().then(({ data: { session } }) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});

		// Listen for auth changes
		const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
			setUser(session?.user ?? null);
			setLoading(false);
		});

		return () => subscription.unsubscribe();
	}, []);

	const signIn = async (email, password) => {
		return await supabase.auth.signInWithPassword({ email, password });
	};

	const signOut = async () => {
		return await supabase.auth.signOut();
	};

	// Determine role from user_metadata
	const role = user?.user_metadata?.role;
	const isAdmin = role === "admin";
	const isStaff = role === "staff";

	const value = {
		user,
		loading,
		role,
		isAdmin,
		isStaff,
		signIn,
		signOut
	};

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
