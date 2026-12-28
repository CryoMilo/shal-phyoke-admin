import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useAuth } from "../contexts/AuthContext";
import { ERRORS, NAMES, WORDS } from "./words";

// The language chosen on this phone. Until someone chooses, staff read Burmese and everyone else English.
export const useLanguage = create(persist((set) => ({ chosen: null, choose: (chosen) => set({ chosen }) }), { name: "language" }));

export const translator = (lang) => {
	const at = lang === "my" ? 1 : 0;
	const t = (key, vars) => {
		const text = WORDS[key][at];
		return typeof text === "function" ? text(vars) : text;
	};
	t.lang = lang;
	// Names the app or an admin gives (pages, shelves), and errors from the database: English when there is no Burmese yet.
	t.label = (name) => (at && NAMES[name]) || name;
	t.error = (message) => (at && ERRORS[message]) || message;
	return t;
};

export const useT = () => {
	const { role } = useAuth();
	const chosen = useLanguage((s) => s.chosen);
	const lang = chosen ?? (role === "staff" ? "my" : "en");
	return useMemo(() => translator(lang), [lang]);
};
