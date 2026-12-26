import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { posAct } from "../../api/requests";
import { stockKeys, useStockBoard } from "../../queries/stock";
import { showToast } from "../../utils/toastUtils";
import { AskCard, ItemCard } from "./StockCard";
import { asksByItem, isReady } from "./requestLogic";

// Staff and admins, top of Active orders: counts app orders wait for, items that ran out, and what cooks.
// The first answer wins; the card then closes on every phone.
export function StockCheckSection() {
	const client = useQueryClient();
	const board = useStockBoard().data;
	const [busy, setBusy] = useState(null); // `${card}:${action}`
	const [now, setNow] = useState(() => Date.now());
	const asks = asksByItem(board?.asks ?? [], board?.safe ?? []);
	const items = board?.items ?? [];
	const open = asks.length + items.length;
	useEffect(() => {
		if (!open) return;
		setNow(Date.now());
		const id = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(id);
	}, [open]);
	if (!open) return null;

	const send = async (card, action, route, body) => {
		if (busy) return;
		setBusy(`${card}:${action}`);
		try {
			await posAct(route, body);
		} catch (e) {
			if (e.code !== "no_longer") showToast.error(e.message);
		}
		client.invalidateQueries({ queryKey: ["requests"] });
		await client.invalidateQueries({ queryKey: stockKeys.all });
		setBusy(null);
	};
	const busyWith = (card) => (busy?.startsWith(`${card}:`) ? busy.slice(card.length + 1) : null);
	const waiting = asks.length + items.filter((i) => i.state === "out" || isReady(i, now)).length;

	return (
		<section>
			<div className="mb-3 flex items-center gap-2">
				<h2 className="text-xl font-black uppercase tracking-tight text-base-content">Stock Check Request</h2>
				{waiting > 0 && <span className="rounded-md bg-base-content px-1.5 text-xs font-extrabold leading-5 text-base-100">{waiting}</span>}
			</div>
			<div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
				{asks.map((a) => (
					<AskCard
						key={a.key}
						ask={a}
						now={now}
						busy={busyWith(a.key)}
						onSend={(n) =>
							a.safe
								? send(a.key, n === null ? "plenty" : "count", "stock", { kind: a.safe.kind, item: a.safe.source_id, action: "safe", n })
								: send(a.key, "count", "count", { draft: a.draft, index: a.index, n })
						}
					/>
				))}
				{items.map((i) => (
					<ItemCard
						key={`${i.id}:${i.state}:${i.until}`}
						item={i}
						now={now}
						busy={busyWith(i.id)}
						onAct={(action, n) => send(i.id, action, "stock", { item: i.id, action, ...(n != null && { n }) })}
					/>
				))}
			</div>
		</section>
	);
}
