import { useEffect } from "react";
import { create } from "zustand";

const BUILD_ID = import.meta.env.VITE_BUILD_ID;
const EVERY_MS = 5 * 60 * 1000;

// True when the deployed build differs from the one this page runs. Any failure counts as "same".
export const checkVersion = async (buildId = BUILD_ID, fetchFn = fetch) => {
	try {
		const res = await fetchFn(`/version.json?ts=${Date.now()}`, { cache: "no-store" });
		if (!res.ok) return false;
		const { version } = await res.json();
		return Boolean(version && buildId) && String(version) !== String(buildId);
	} catch {
		return false;
	}
};

const useStale = create(() => ({ stale: false }));
let started = false;

// One poller for the whole page, however many components ask.
const start = () => {
	if (started) return;
	started = true;
	const run = async () => {
		if (!useStale.getState().stale && (await checkVersion())) useStale.setState({ stale: true });
	};
	run();
	setInterval(run, EVERY_MS);
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") run();
	});
};

export const useVersionCheck = () => {
	useEffect(start, []);
	return useStale((s) => s.stale);
};
