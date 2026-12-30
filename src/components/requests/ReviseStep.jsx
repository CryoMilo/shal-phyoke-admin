import { useState } from "react";
import { Tick } from "../buying/parts";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Sheet } from "../ui/Sheet";
import { useRequestFoods } from "../../queries/requests";

// What ran out in a request: the ticked foods go off everywhere and the order goes back to the customer (approved mockup, 2026-12-30).
export function ReviseStep({ r, busy, onBack, onClose, onSend }) {
	const { data: foods, error, refetch } = useRequestFoods(r.id);
	const [on, setOn] = useState([]);
	const flip = (key) => setOn((l) => (l.includes(key) ? l.filter((x) => x !== key) : [...l, key]));
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="What ran out?"
			description="It turns off now, and the customer changes the cart."
			footer={
				<>
					<Button variant="secondary" disabled={busy} onClick={onBack}>
						Back
					</Button>
					<Button className="flex-[1.6]" disabled={!on.length} loading={busy} onClick={() => onSend(on)}>
						Send back
					</Button>
				</>
			}>
			{error && !foods ? (
				<ErrorState title="Couldn't load the food" message={error.message} onRetry={refetch} />
			) : (
				<ul className="pb-1">
					{foods
						? foods.map((f) => {
								const ticked = on.includes(f.key);
								return (
									<li key={f.key} className="border-b border-base-200 last:border-0">
										<button type="button" role="checkbox" aria-checked={ticked} disabled={busy} onClick={() => flip(f.key)} className="press flex min-h-16 w-full items-center gap-3 py-2.5 text-left">
											<Tick on={ticked} />
											<span className="min-w-0 flex-1">
												<b className="block text-[17px] font-semibold leading-[1.7]">{f.name}</b>
												{f.in.length > 0 && <span className="block text-sm leading-[1.7] text-muted">In {f.in.join(", ")}</span>}
												{ticked && f.also.length > 0 && <span className="block text-sm leading-[1.7]">Also turns off {f.also.join(", ")}</span>}
											</span>
											<span className="flex-none self-start pt-1 text-[15px] tabular-nums text-muted">{f.qty}x</span>
										</button>
									</li>
								);
							})
						: [0, 1, 2].map((i) => <li key={i} className="skeleton my-2 h-14 rounded-field" />)}
				</ul>
			)}
			<p className="py-3 text-sm leading-relaxed text-muted">Everything turned off comes back on tomorrow at 07:00. You can turn it on earlier in Menu.</p>
		</Sheet>
	);
}
