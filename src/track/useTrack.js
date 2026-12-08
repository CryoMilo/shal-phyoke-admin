import { useCallback, useEffect, useRef, useState } from "react";
import { fetchStatus, listenForChanges } from "../api/track";

const LINK_LIFE_MS = 20 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// The order behind a link, kept live without polling: one realtime message → one read, a second later.
// status: loading | error | missing | ok (data.state: open | expired | cancelled)
export function useTrack(token) {
	const [view, setView] = useState({ status: "loading" });
	const load = useCallback(async () => {
		const { data, error } = await fetchStatus(token);
		if (error) setView((v) => (v.status === "ok" ? v : { status: "error" }));
		else setView(data ? { status: "ok", data } : { status: "missing" });
	}, [token]);

	useEffect(() => {
		load();
	}, [load]);

	const live = view.status === "loading" || view.status === "error" || view.data?.state === "open";

	const timer = useRef();
	useEffect(() => {
		if (!live) return;
		const stop = listenForChanges(token, () => {
			clearTimeout(timer.current);
			timer.current = setTimeout(load, 1000);
		});
		const onVisible = () => document.visibilityState === "visible" && load();
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			clearTimeout(timer.current);
			stop();
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [live, token, load]);

	// Read again when the link runs out, so the page turns into the expired screen by itself.
	const created = view.data?.created_at;
	const closed = view.data?.closed_at;
	useEffect(() => {
		if (!created) return;
		const ends = [Date.parse(created) + MAX_AGE_MS];
		if (closed) ends.push(Date.parse(closed) + LINK_LIFE_MS);
		const t = setTimeout(load, Math.max(0, Math.min(...ends) - Date.now()) + 1000);
		return () => clearTimeout(t);
	}, [created, closed, load]);

	return { ...view, retry: load };
}
