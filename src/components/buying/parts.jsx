import { useState } from "react";
import { Check, Minus, Plus, TriangleAlert, Undo2 } from "lucide-react";
import { amount, lowText } from "./buyingLogic";

export const card = "overflow-hidden rounded-box bg-base-100 shadow-card";
export const listRow = "border-b border-base-200 last:border-0";

// The page's main action, always in reach of the thumb. On computers it leaves the sidebar free.
export const Bar = ({ children }) => (
	<div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:left-64 [&>*]:flex-1">{children}</div>
);

export const Head = ({ title, sub, right }) => (
	<div className="mx-1 mb-3 flex items-baseline justify-between gap-3">
		<div className="min-w-0">
			<h2 className="text-lg font-semibold">{title}</h2>
			{sub && <p className="text-sm text-muted">{sub}</p>}
		</div>
		{right && <span className="flex-none text-sm tabular-nums text-muted">{right}</span>}
	</div>
);

export const H3 = ({ children }) => <h3 className="mx-1 mb-2 text-[15px] font-semibold">{children}</h3>;

export const Low = () => (
	<span className="inline-flex items-center gap-1 font-semibold text-error">
		<TriangleAlert className="size-4" aria-hidden />
		Low
	</span>
);
// Below what is kept. mark={false} under a title that already says so.
export const LowLine = ({ line, mark = true }) => (
	<span className="flex flex-wrap items-center gap-x-2">
		{mark && <Low />}
		<span>{lowText(line)}</span>
	</span>
);

// Over the items someone volunteered for.
export const HelpHead = ({ name, onBack, busy }) => (
	<div className="mx-1 mb-1 flex items-center justify-between gap-3">
		<h3 className="text-[15px] font-semibold">{name ? `For ${name}, you volunteered` : "You volunteered"}</h3>
		{onBack && (
			<button type="button" disabled={busy} onClick={onBack} className="press flex h-11 flex-none items-center gap-1.5 px-1 text-[15px] text-muted">
				<Undo2 className="size-4" aria-hidden />
				Give back
			</button>
		)}
	</div>
);

export const Chip = ({ on, children, className = "", ...rest }) => (
	<button
		type="button"
		aria-pressed={on}
		className={`press h-12 min-w-0 rounded-field px-1 text-base font-semibold tabular-nums transition-colors ${on ? "bg-primary text-primary-content" : "bg-base-200 text-base-content"} ${className}`}
		{...rest}>
		{children}
	</button>
);

export const Tick = ({ on }) => (
	<span className={`grid size-7 flex-none place-items-center rounded-full border-2 transition-colors ${on ? "border-primary bg-primary text-primary-content" : "border-base-300"}`}>
		{on && <Check className="size-4" strokeWidth={3} aria-hidden />}
	</span>
);

// tick={false}: only the amount can be changed.
export const TickRow = ({ name, sub, label, qty, unit, done, onTick, onQty, tick = true }) => {
	const [edit, setEdit] = useState(false);
	const step = "press grid size-12 place-items-center rounded-field bg-base-200";
	return (
		<li className={listRow}>
			<div className={`flex items-center gap-1 py-2 pr-4 ${tick ? "pl-2" : "pl-4"}`}>
				{tick && (
					<button
						type="button"
						role="checkbox"
						aria-checked={done}
						aria-label={`${label} ${name}`}
						onClick={() => {
							setEdit(false);
							onTick();
						}}
						className="press grid size-12 flex-none place-items-center">
						<Tick on={done} />
					</button>
				)}
				<div className="min-w-0 flex-1">
					<p className="text-base font-semibold leading-[1.7]">{name}</p>
					{sub && <p className="text-[13px] text-muted">{sub}</p>}
				</div>
				<button
					type="button"
					onClick={() => setEdit(!edit)}
					aria-expanded={edit}
					aria-label={`Change amount of ${name}`}
					className="press h-12 flex-none rounded-field bg-base-200 px-3 text-base font-semibold tabular-nums">
					{amount(qty, unit)}
				</button>
			</div>
			{edit && (
				<div className="flex items-center justify-end gap-2 px-4 pb-3 animate-fade-in">
					<button type="button" aria-label="Less" onClick={() => onQty(Math.max(0, qty - 1))} className={step}>
						<Minus className="size-5" aria-hidden />
					</button>
					<span className="w-12 text-center text-lg font-semibold tabular-nums">{qty}</span>
					<button type="button" aria-label="More" onClick={() => onQty(Math.min(999, qty + 1))} className={step}>
						<Plus className="size-5" aria-hidden />
					</button>
				</div>
			)}
		</li>
	);
};

export const Empty = ({ title, children }) => (
	<div className="mx-auto max-w-xl py-10 text-center">
		<p className="mb-4 text-base font-semibold">{title}</p>
		{children}
	</div>
);
