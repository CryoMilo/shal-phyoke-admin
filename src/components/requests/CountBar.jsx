import { useState } from "react";
import { Check, ClipboardList, Send, Volume2 } from "lucide-react";
import { Button } from "../ui/Button";
import { countRows, dishFigure } from "./countLogic";

// The stock count, one row per item: a count or Enough. Shared by staff (Active orders) and admins (request sheet).
// inline: the quieter version inside the admin's sheet.
export function CountBar({ check, title, clock, inline = false, busy = false, onSend }) {
	const rows = countRows(check);
	const [vals, setVals] = useState({});
	const set = (i, v) => setVals((s) => ({ ...s, [i]: v }));
	const ready = rows.every((r) => vals[r.index] === "yes" || /^\d{1,3}$/.test(vals[r.index] ?? ""));
	const Icon = inline ? ClipboardList : Volume2;
	return (
		<div className={`overflow-hidden rounded-box bg-base-100 ${inline ? "mt-2 border-[1.5px] border-base-300" : "border-2 border-base-content shadow-card"}`}>
			<div className={`flex items-center gap-2 px-3 py-2.5 ${inline ? "bg-base-200" : "bg-base-content text-base-100"}`}>
				<Icon className="size-4" aria-hidden />
				<b className="flex-1 text-[14.5px]">{title}</b>
				{clock && <span className="font-mono text-xs font-semibold opacity-85">{clock}</span>}
			</div>
			{rows.map((r) => {
				const v = vals[r.index];
				const n = /^\d+$/.test(v ?? "") ? Number(v) : null;
				return (
					<div key={r.index} className="border-t border-base-300 px-3 py-2.5 first-of-type:border-t-0">
						<div className="flex items-center gap-2">
							<div className="min-w-0 flex-1">
								<b className="block text-[15px]">{r.name}</b>
								<small className="text-xs text-muted">
									{r.shared ? "Shared · " : ""}needs {r.need}
								</small>
							</div>
							<input
								inputMode="numeric"
								aria-label={`${r.name} left`}
								placeholder="–"
								value={v === "yes" ? "" : (v ?? "")}
								onChange={(e) => set(r.index, e.target.value.replace(/\D/g, "").slice(0, 3))}
								className={`h-11 w-[62px] rounded-field border-[1.5px] bg-base-100 text-center text-lg font-bold tabular-nums outline-none focus:border-primary ${n != null ? "border-primary" : "border-base-300"}`}
							/>
							<button
								type="button"
								aria-pressed={v === "yes"}
								onClick={() => set(r.index, v === "yes" ? undefined : "yes")}
								className={`press flex h-11 items-center gap-1 rounded-field px-3 text-[13.5px] font-bold ${v === "yes" ? "bg-success/30 text-success-content" : "bg-base-200 text-base-content/80"}`}>
								<Check className="size-4" aria-hidden />
								Enough
							</button>
						</div>
						{r.shared &&
							r.dishes.map((d) => (
								<div key={d.name} className="ml-0.5 mt-1.5 flex items-center gap-2 text-[12.5px] text-base-content/70">
									<span className="-mt-2 size-2.5 flex-none rounded-bl border-b-[1.5px] border-l-[1.5px] border-base-300" />
									<span className="flex-1">
										{d.name} · {d.uses} each
									</span>
									<b className="tabular-nums text-base-content">{n != null ? dishFigure(n, [d]) : "–"}</b>
								</div>
							))}
					</div>
				);
			})}
			<div className="border-t border-base-300 px-3 pb-3 pt-2.5">
				<Button block disabled={!ready} loading={busy} onClick={() => onSend(rows.map((r) => ({ index: r.index, n: vals[r.index] === "yes" ? "yes" : Number(vals[r.index]) })))}>
					{!inline && <Send className="size-4" aria-hidden />}
					Send count
				</Button>
			</div>
		</div>
	);
}
