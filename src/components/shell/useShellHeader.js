import { createContext, useContext, useEffect } from "react";

// Nested pages (a dish, its quick notes) put a back link and their own title in the phone top bar.
export const ShellHeaderContext = createContext({ header: null, setHeader: () => {} });

// header: { backTo, backLabel, title, iconOnly (only the arrow; the label is read aloud) } while the page is mounted; null clears it.
export const useShellHeader = (header) => {
	const { setHeader } = useContext(ShellHeaderContext);
	const { backTo, backLabel, title, iconOnly } = header ?? {};
	useEffect(() => {
		setHeader(backTo ? { backTo, backLabel, title, iconOnly } : null);
		return () => setHeader(null);
	}, [setHeader, backTo, backLabel, title, iconOnly]);
};
