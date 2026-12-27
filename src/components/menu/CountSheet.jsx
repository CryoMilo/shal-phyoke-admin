import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useSetLeft } from "../../queries/menu";
import { useStockBoard } from "../../queries/stock";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";

const step = "press grid size-[60px] flex-none place-items-center rounded-field bg-base-300 disabled:opacity-45";

// How many are left of one counted thing, and nothing else (approved mockup 2026-12-27-staff-menu.png, A).
// row: from staffRows. While it cooks nothing is left to show, and 0 is the reason it was opened: both start blank.
const CountSheet = ({ row, onClose }) => {
	const setLeft = useSetLeft();
	const board = useStockBoard().data;
	const [start] = useState(row.show === "left" && row.left ? row.left : null);
	const [n, setN] = useState(start);
	const [sent, setSent] = useState(null);

	const send = async (count, button) => {
		// Only a changed number: sales may have lowered it while this was open.
		if (count === start) return onClose();
		setSent(button);
		// An app order may be waiting for this dish's count: the same number answers it.
		const order = (board?.asks ?? []).find((o) => o.asks.some((a) => a.kind === row.kind && a.source_id === row.id));
		const ask = order && { draft: order.id, index: order.asks.find((a) => a.kind === row.kind && a.source_id === row.id).index };
		try {
			await setLeft.mutateAsync({ kind: row.kind, id: row.id, n: count, ask });
		} catch {
			return; // the shared handler has shown the error; keep the sheet open
		}
		onClose();
	};

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={row.name}
			description="How many are left?"
			footer={
				<>
					<Button variant="danger" disabled={setLeft.isPending} loading={setLeft.isPending && sent === "out"} onClick={() => send(0, "out")}>
						Sold out
					</Button>
					<Button disabled={n == null || setLeft.isPending} loading={setLeft.isPending && sent === "save"} onClick={() => send(n, "save")}>
						Save
					</Button>
				</>
			}>
			<div className="flex items-center gap-3 pt-2">
				<button type="button" aria-label="One less" disabled={!n} onClick={() => setN(n - 1)} className={step}>
					<Minus className="size-6" aria-hidden />
				</button>
				<input
					inputMode="numeric"
					aria-label="How many are left"
					placeholder="–"
					value={n ?? ""}
					onChange={(e) => {
						const digits = e.target.value.replace(/\D/g, "").slice(0, 3);
						setN(digits === "" ? null : Number(digits));
					}}
					className="h-[60px] min-w-0 flex-1 rounded-field border-[1.5px] border-base-300 bg-base-100 text-center text-[30px] font-bold tabular-nums outline-none focus:border-primary"
				/>
				<button type="button" aria-label="One more" onClick={() => setN(Math.min(999, (n ?? 0) + 1))} className={step}>
					<Plus className="size-6" aria-hidden />
				</button>
			</div>
			<div className="mt-3 grid grid-cols-4 gap-2">
				{[3, 5, 10, 20].map((c) => (
					<button key={c} type="button" onClick={() => setN(c)} className="press min-h-11 rounded-field border-[1.5px] border-base-300 font-semibold">
						{c}
					</button>
				))}
			</div>
		</Sheet>
	);
};

export default CountSheet;
