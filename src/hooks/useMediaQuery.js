import { useSyncExternalStore } from "react";

// Tablets and desktops: sheets become centred panels, toasts move to the right.
export const WIDE = "(min-width: 768px)";
// Computers: the sidebar stays open and the login is a plain card.
export const DESKTOP = "(min-width: 1024px)";

const query = (q) => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(q) : null);

export const useMediaQuery = (q) =>
	useSyncExternalStore(
		(onChange) => {
			const mql = query(q);
			mql?.addEventListener?.("change", onChange);
			return () => mql?.removeEventListener?.("change", onChange);
		},
		() => query(q)?.matches ?? false,
		() => false,
	);
