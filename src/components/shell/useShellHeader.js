import { createContext, useContext, useEffect } from "react";

// Nested pages (a dish, its quick notes) put a back link and their own title in the phone top bar.
export const ShellHeaderContext = createContext({ header: null, setHeader: () => {} });

// header: { backTo, backLabel, title } while the page is mounted; null clears it.
export const useShellHeader = (header) => {
	const { setHeader } = useContext(ShellHeaderContext);
	const { backTo, backLabel, title } = header ?? {};
	useEffect(() => {
		setHeader(backTo ? { backTo, backLabel, title } : null);
		return () => setHeader(null);
	}, [setHeader, backTo, backLabel, title]);
};
