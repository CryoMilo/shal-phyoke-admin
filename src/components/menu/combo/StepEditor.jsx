import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search, X } from "lucide-react";
import { Field, MoneyInput } from "../../ui/Field";
import { Button } from "../../ui/Button";

const num = (v, min) => Math.max(min, Number.parseInt(v, 10) || min);
const nameOf = (i) => i?.name_burmese || i?.name_english || "Dish";

// Search the dishes a step can offer: not combos, not archived, not already in the step.
const DishPicker = ({ dishes, taken, onPick }) => {
	const [search, setSearch] = useState("");
	const shown = useMemo(() => {
		const q = search.trim().toLowerCase();
		return dishes
			.filter((d) => !taken.has(d.id) && (!q || `${d.name_burmese} ${d.name_english ?? ""}`.toLowerCase().includes(q)))
			.slice(0, 8);
	}, [dishes, taken, search]);
	return (
		<div className="mt-3">
			<label className="relative block">
				<span className="sr-only">Search dishes</span>
				<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
				<input
					type="search"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Add a dish to this step"
					className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-primary/25"
				/>
			</label>
			{search.trim() && (
				<div className="mt-1 overflow-hidden rounded-field border border-base-300">
					{shown.length === 0 ? (
						<p className="px-3 py-2 text-sm text-muted">No dishes match</p>
					) : (
						shown.map((d) => (
							<button
								key={d.id}
								type="button"
								onClick={() => {
									onPick(d);
									setSearch("");
								}}
								className="press flex w-full items-center justify-between gap-2 border-b border-base-200 px-3 py-2 text-left last:border-0">
								<span className="truncate">{nameOf(d)}</span>
								<span className="text-sm text-muted tabular-nums">฿{Number(d.price)}</span>
							</button>
						))
					)}
				</div>
			)}
		</div>
	);
};

// One step's settings: name, how many to pick, its dishes with charge, count and default.
const StepEditor = ({ step, index, count, dishes, byId, onChange, onMove, onRemove, onDone }) => {
	const set = (patch) => onChange({ ...step, ...patch });
	const setOption = (i, patch) => set({ options: step.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
	const taken = new Set(step.options.map((o) => o.menu_item_id));
	return (
		<div>
			<Field label="Step name" value={step.label} onChange={(e) => set({ label: e.target.value })} placeholder="e.g. Snack" />
			<div className="grid grid-cols-2 gap-3">
				<Field label="Pick at least" type="number" inputMode="numeric" min={0} value={step.min_pick} onChange={(e) => set({ min_pick: num(e.target.value, 0) })} />
				<Field label="Pick at most" type="number" inputMode="numeric" min={1} value={step.max_pick} onChange={(e) => set({ max_pick: num(e.target.value, 1) })} />
			</div>

			<div className="mb-1.5 text-[13px] font-medium">Dishes</div>
			{step.options.length === 0 && <p className="text-sm text-muted">No dishes yet.</p>}
			<ul className="divide-y divide-base-200">
				{step.options.map((o, i) => (
					<li key={o.menu_item_id} className="py-2">
						<div className="flex items-center gap-2">
							<span className="min-w-0 flex-1 truncate font-medium">{nameOf(byId[o.menu_item_id] ?? o)}</span>
							<button type="button" aria-label={`Remove ${nameOf(byId[o.menu_item_id] ?? o)}`} className="press btn btn-ghost btn-square btn-sm" onClick={() => set({ options: step.options.filter((_, j) => j !== i) })}>
								<X className="size-4" aria-hidden />
							</button>
						</div>
						<div className="mt-1 grid grid-cols-[1fr_88px] items-end gap-2">
							<MoneyInput label="Extra charge" className="mb-0" value={o.extra_price} onChange={(e) => setOption(i, { extra_price: e.target.value.replace(/[^\d.]/g, "") })} />
							<Field label="Count" className="mb-0" type="number" inputMode="numeric" min={1} value={o.quantity} onChange={(e) => setOption(i, { quantity: num(e.target.value, 1) })} />
						</div>
						{step.options.length > 1 && (
							<label className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
								<input type="checkbox" className="checkbox checkbox-sm checkbox-primary" checked={Boolean(o.is_default)} onChange={(e) => setOption(i, { is_default: e.target.checked })} />
								Picked by default
							</label>
						)}
					</li>
				))}
			</ul>
			<DishPicker
				dishes={dishes}
				taken={taken}
				onPick={(d) => set({ options: [...step.options, { menu_item_id: d.id, name_burmese: d.name_burmese, extra_price: 0, quantity: 1, is_default: step.options.length === 0 }] })}
			/>

			<div className="mt-5 flex flex-wrap items-center gap-2">
				<Button variant="secondary" size="sm" aria-label="Move step up" disabled={index === 0} onClick={() => onMove(-1)}>
					<ArrowUp className="size-4" aria-hidden />
				</Button>
				<Button variant="secondary" size="sm" aria-label="Move step down" disabled={index === count - 1} onClick={() => onMove(1)}>
					<ArrowDown className="size-4" aria-hidden />
				</Button>
				<Button variant="ghost" size="sm" className="text-error" onClick={onRemove}>
					Remove step
				</Button>
				<span className="flex-1" />
				<Button size="sm" onClick={onDone}>
					Done
				</Button>
			</div>
		</div>
	);
};

export default StepEditor;
