import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { posAct } from "../../api/requests";
import { useStockChecks } from "../../queries/requests";
import { showToast } from "../../utils/toastUtils";
import { CountBar } from "./CountBar";

const since = (t, now) => {
	const s = Math.max(0, Math.floor((now - Date.parse(t)) / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Staff, top of Active orders: counts Pillow needs before an app order can be approved. Dishes and numbers only.
// The first phone to send wins; the others' bars close. After 2 minutes the count moves to admins.
export function StockCheckSection() {
	const client = useQueryClient();
	const checks = useStockChecks().data ?? [];
	const [busy, setBusy] = useState(null);
	const [gone, setGone] = useState([]);
	const [now, setNow] = useState(() => Date.now());
	const open = checks.filter((c) => !gone.includes(c.id));
	useEffect(() => {
		if (!open.length) return;
		const id = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(id);
	}, [open.length]);
	if (!open.length) return null;

	const send = async (c, rows) => {
		setBusy(c.id);
		try {
			for (const b of rows) await posAct("count", { draft: c.id, ...b });
			showToast.success("Count sent");
		} catch (e) {
			if (e.code !== "not_yours" && e.code !== "no_longer") return showToast.error(e.message);
			showToast.success("Stock check answered on another phone");
		} finally {
			setBusy(null);
			client.invalidateQueries({ queryKey: ["requests"] });
		}
		setGone((g) => [...g, c.id]);
	};

	return (
		<section>
			<div className="mb-3 flex items-center gap-2">
				<h2 className="text-xl font-black uppercase tracking-tight text-base-content">Stock Check Request</h2>
				<span className="rounded-md bg-base-content px-1.5 text-xs font-extrabold leading-5 text-base-100">{open.length}</span>
			</div>
			<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
				{open.map((c) => (
					<CountBar key={c.id} check={c} title="Count what's left" clock={c.count_at ? since(c.count_at, now) : null} busy={busy === c.id} onSend={(rows) => send(c, rows)} />
				))}
			</div>
		</section>
	);
}
