import { useCallback, useEffect, useState } from "react";
import { fetchStatus } from "../api/track";

const LINK_LIFE_MS = 20 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// The order behind a link. No live updates: it is read on open, on Refresh, when the customer comes back
// to the tab, and when the link runs out.
// status: loading | error | missing | ok (data.state: open | expired | cancelled)
export function useTrack(token) {
	const [view, setView] = useState({ status: "loading" });
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);

	const load = useCallback(async () => {
		setBusy(true);
		const { data, error } = await fetchStatus(token);
		setBusy(false);
		setFailed(Boolean(error));
		if (error) setView((v) => (v.status === "ok" ? v : { status: "error" }));
		else setView(data ? { status: "ok", data, checkedAt: Date.now() } : { status: "missing" });
	}, [token]);

	useEffect(() => {
		load();
	}, [load]);

	const open = view.data?.state === "open";
	useEffect(() => {
		if (!open) return;
		const onVisible = () => document.visibilityState === "visible" && load();
		document.addEventListener("visibilitychange", onVisible);
		return () => document.removeEventListener("visibilitychange", onVisible);
	}, [open, load]);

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

	return { ...view, busy, failed, refresh: load };
}
