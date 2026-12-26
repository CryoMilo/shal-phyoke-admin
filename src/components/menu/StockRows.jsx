import { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { Switch } from "../settings/parts";

// The stock rows a shared item and an ordinary dish have in common.
const step = "press grid size-11 flex-none place-items-center rounded-field bg-base-300 disabled:opacity-45";

export const SwitchRow = ({ title, sub, on, onChange }) => (
	<div className="flex min-h-[60px] items-center gap-3 border-t border-base-300 py-2 first:border-0">
		<span className="flex-1">
			<span className="block text-[15px]">{title}</span>
			<span className="block text-[13px] text-muted">{sub}</span>
		</span>
		<Switch on={on} label={title} onChange={onChange} />
	</div>
);

// value: the typed number as text; "" is none.
const NumberRow = ({ title, hint, less = "One less", more = "One more", value, onChange }) => {
	const id = useId();
	return (
		<div className="flex min-h-[60px] items-center gap-3 border-t border-base-300 py-2">
			<div className="min-w-0 flex-1">
				<label htmlFor={id} className="block text-[15px]">
					{title}
				</label>
				<p id={`${id}-hint`} className="text-[13px] text-muted">
					{hint}
				</p>
			</div>
			<div className="flex items-center gap-2">
				<button type="button" aria-label={less} disabled={!Number(value)} onClick={() => onChange(String(Number(value) - 1))} className={step}>
					<Minus className="size-4" aria-hidden />
				</button>
				<input
					id={id}
					aria-describedby={`${id}-hint`}
					inputMode="numeric"
					placeholder="–"
					value={value}
					onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 3))}
					className="h-11 w-[60px] rounded-field border-[1.5px] border-base-300 bg-base-100 text-center text-lg font-bold tabular-nums outline-none focus:border-primary"
				/>
				<button type="button" aria-label={more} onClick={() => onChange(String(Math.min(999, Number(value) + 1)))} className={step}>
					<Plus className="size-4" aria-hidden />
				</button>
			</div>
		</div>
	);
};

// "" is not counted yet.
export const LeftToday = (props) => <NumberRow title="Left today" hint="Goes down with each sale. Clears at 7:00." {...props} />;

export const SafeFirst = (props) => (
	<NumberRow title="Safe to sell first" hint="Staff are asked once this many are sold." less="One less safe" more="One more safe" {...props} />
);
