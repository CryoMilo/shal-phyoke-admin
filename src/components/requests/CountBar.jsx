import { useState } from "react";
import { ClipboardList, Send, Volume2 } from "lucide-react";
import { Button } from "../ui/Button";
import { COUNT_MAX, clampCount, countRows, dishFigure, pickFor } from "./countLogic";

const TAG = { dish: "Dish", set: "Set", addon: "Add-on" };
const OPTIONS = [
	{ key: "yes", label: "Enough", sub: (need) => `${need} or more` },
	{ key: "fewer", label: "Fewer", sub: () => "fewer left" },
	{ key: "none", label: "None left", sub: () => "sold out" },
];

// What in the order needs this item: the dish itself, a set's part, an add-on (approved mockup K1, 2026-12-23).
function UsedBy({ r }) {
	if (!r.used.length && !r.dishes.length) return null;
	return (
		<div className="mt-1 space-y-0.5 text-xs text-base-content/70">
			<div className="text-muted">Used by:</div>
			{r.used.length
				? r.used.map((u, k) => (
						<div key={k} className="flex items-center gap-1.5">
							<span className="rounded-[5px] bg-secondary/25 px-1.5 text-[10.5px] font-extrabold uppercase text-secondary-content">{TAG[u.as] ?? u.as}</span>
							<span className="truncate">
								{u.as === "addon" ? `on ${u.line}` : u.line} ×{u.qty}
								{u.each > 1 ? ` (${u.each} each)` : ""}
							</span>
						</div>
					))
				: r.dishes.map((d) => (
						<div key={d.name}>
							{d.name} · {d.uses} each
						</div>
					))}
		</div>
	);
}

// The slider: 0–20 in whole steps, a mark at what this order needs. Moving it picks Fewer (or None left at 0).
function Slider({ name, need, value, idle, onChange }) {
	const pct = (v) => `${(Math.min(v, COUNT_MAX) / COUNT_MAX) * 100}%`;
	return (
		<div className="relative flex-1 pt-3.5">
			<span className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[10px] font-extrabold text-secondary-content" style={{ left: pct(need) }}>
				needs {need}
			</span>
			<input
				type="range"
				min={0}
				max={COUNT_MAX}
				step={1}
				aria-label={`${name} left, slider`}
				value={value ?? 0}
				onChange={(e) => onChange(Number(e.target.value))}
				className={`range range-xs range-neutral w-full ${idle ? "opacity-40" : ""}`}
			/>
			<div className="flex justify-between px-0.5 text-[10px] tabular-nums text-muted" aria-hidden>
				{[0, 5, 10, 15, 20].map((n) => (
					<span key={n}>{n}</span>
				))}
			</div>
		</div>
	);
}

// The stock count, one row per item: Enough, Fewer (a number) or None left. Shared by staff (Active orders) and admins (request sheet).
// inline: the quieter version inside the admin's sheet.
export function CountBar({ check, title, clock, inline = false, busy = false, onSend }) {
	const rows = countRows(check);
	const [vals, setVals] = useState({}); // index → { pick: "yes" | "fewer" | "none", n: number | null }
	const set = (i, v) => setVals((s) => ({ ...s, [i]: { ...s[i], ...v } }));
	const answer = (v) => (v?.pick === "yes" ? "yes" : v?.pick === "none" ? 0 : v?.pick === "fewer" && v.n != null ? v.n : undefined);
	const ready = rows.every((r) => answer(vals[r.index]) !== undefined);
	const Icon = inline ? ClipboardList : Volume2;
	return (
		<div className={`overflow-hidden rounded-box bg-base-100 ${inline ? "mt-2 border-[1.5px] border-base-300" : "border-2 border-base-content shadow-card"}`}>
			<div className={`flex items-center gap-2 px-3 py-2.5 ${inline ? "bg-base-200" : "bg-base-content text-base-100"}`}>
				<Icon className="size-4" aria-hidden />
				<b className="flex-1 text-[14.5px]">{title}</b>
				{clock && <span className="font-mono text-xs font-semibold opacity-85">{clock}</span>}
			</div>
			{rows.map((r) => {
				const v = vals[r.index] ?? {};
				const shown = v.pick === "none" ? 0 : v.pick === "fewer" ? v.n : null;
				const slide = (n) => set(r.index, { pick: pickFor(n), n });
				return (
					<div key={r.index} className="border-t border-base-300 px-3 py-3 first-of-type:border-t-0">
						<b className="block text-[16px]">{r.name}</b>
						<UsedBy r={r} />
						<div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label={`${r.name} answer`}>
							{OPTIONS.map((o) => {
								const on = v.pick === o.key;
								return (
									<button
										key={o.key}
										type="button"
										role="radio"
										aria-checked={on}
										onClick={() => set(r.index, { pick: o.key, ...(o.key === "none" ? { n: 0 } : o.key === "yes" ? { n: null } : {}) })}
										className={`press flex min-h-12 flex-col items-center justify-center rounded-field border-[1.5px] px-1 text-[13px] font-extrabold leading-tight ${
											on ? "border-base-content bg-base-content text-base-100" : `border-base-300 bg-base-100 ${o.key === "none" ? "text-error-content" : ""}`
										}`}>
										{o.label}
										<small className={`text-[10.5px] font-semibold ${on ? "opacity-80" : "text-muted"}`}>{o.sub(r.need)}</small>
									</button>
								);
							})}
						</div>
						<div className="mt-2 flex items-center gap-2.5">
							<Slider name={r.name} need={r.need} value={shown} idle={v.pick === "yes" || v.pick === undefined} onChange={slide} />
							<input
								inputMode="numeric"
								aria-label={`${r.name} left`}
								placeholder="–"
								value={shown ?? ""}
								onChange={(e) => {
									const n = clampCount(e.target.value);
									if (n == null) set(r.index, { pick: "fewer", n: null });
									else slide(n);
								}}
								className={`h-11 w-14 flex-none rounded-field border-[1.5px] bg-base-100 text-center text-lg font-bold tabular-nums outline-none focus:border-base-content ${shown != null ? "border-primary" : "border-base-300"}`}
							/>
						</div>
						{r.shared && shown != null && r.dishes.length > 0 && (
							<p className="mt-1 text-[11.5px] text-muted">
								{r.dishes.map((d) => `${d.name}: ${dishFigure(shown, [d])}`).join(" · ")}
							</p>
						)}
					</div>
				);
			})}
			<div className="border-t border-base-300 px-3 pb-3 pt-2.5">
				<Button block disabled={!ready} loading={busy} onClick={() => onSend(rows.map((r) => ({ index: r.index, n: answer(vals[r.index]) })))}>
					{!inline && <Send className="size-4" aria-hidden />}
					Send count
				</Button>
			</div>
		</div>
	);
}
