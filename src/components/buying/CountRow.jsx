import { Check, ShoppingCart } from "lucide-react";
import { WORDS, cleanNumber, kindOf, stepsFor } from "./buyingLogic";
import { unitIn } from "../../../supabase/functions/telegram/units.ts";
import { Chip, listRow } from "./parts";

const NumberBox = ({ label, unit, value, onChange }) => (
	<label className="flex h-12 min-w-0 flex-1 items-center gap-1 rounded-field border border-base-300 bg-base-100 px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25">
		<input
			value={value ?? ""}
			onChange={(e) => onChange(cleanNumber(e.target.value))}
			inputMode="decimal"
			placeholder="Left"
			aria-label={label}
			autoComplete="off"
			className="w-full min-w-0 bg-transparent text-base font-semibold tabular-nums outline-none placeholder:text-[15px] placeholder:font-normal placeholder:text-muted"
		/>
		<span className="flex-none text-[13px] text-muted">{unit}</span>
	</label>
);

const OutOrNumber = ({ label, unit, value, onChange }) => (
	<>
		<Chip on={value === "0"} onClick={() => onChange("0")} className="w-16 flex-none">
			{WORDS.out}
		</Chip>
		<NumberBox label={`${label} left`} unit={unit} value={value === "0" ? "" : value} onChange={onChange} />
	</>
);

// value: a list, one entry for each state the item is counted in. buy: it must be bought for sure.
export const CountRow = ({ line, value, onChange, buy, onBuy, rowRef }) => {
	const kind = kindOf(line);
	const unit = unitIn(line.unit, "en");
	const set = (n, v) => {
		const next = Array.from({ length: line.parts?.length ?? 1 }, (_, i) => value?.[i] ?? null);
		next[n] = v ?? null;
		onChange(next);
	};
	const choices = kind === "words" ? Object.entries(WORDS) : kind === "steps" ? stepsFor(Number(line.target)).map((s) => [s, s === "0" ? WORDS.out : s]) : null;
	return (
		<li ref={rowRef} className={`scroll-mt-20 px-4 py-3 ${listRow}`}>
			<div className="mb-2 flex items-start justify-between gap-3">
				<span className="min-w-0">
					<span className="block text-base font-semibold leading-[1.7]">{line.my}</span>
					<span className="block text-[13px] text-muted">{kind === "steps" ? `${line.en}, ${unit}` : line.en}</span>
				</span>
				<button
					type="button"
					aria-pressed={buy}
					aria-label={`Buy ${line.my} for sure`}
					onClick={() => onBuy(!buy)}
					className={`press flex h-11 flex-none items-center gap-2 rounded-field px-3 text-[15px] font-semibold transition-colors ${buy ? "bg-primary text-primary-content" : "bg-base-200"}`}>
					{buy ? <Check className="size-5" aria-hidden /> : <ShoppingCart className="size-5" aria-hidden />}
					Buy
				</button>
			</div>
			{line.parts ? (
				<div className="space-y-2">
					{line.parts.map((p, n) => (
						<div key={p} role="group" aria-label={`${line.my} ${p}`} className="flex items-center gap-2">
							<span className="w-[72px] flex-none text-[15px] leading-[1.7]">{p}</span>
							<OutOrNumber label={`${line.my} ${p}`} unit={unit} value={value?.[n]} onChange={(v) => set(n, v)} />
						</div>
					))}
				</div>
			) : (
				<div role="group" aria-label={line.my} className="flex gap-2">
					{choices ? (
						choices.map(([v, text]) => (
							<Chip key={v} on={value?.[0] === v} onClick={() => set(0, v)} className="flex-1">
								{text}
							</Chip>
						))
					) : (
						<OutOrNumber label={line.my} unit={unit} value={value?.[0]} onChange={(v) => set(0, v)} />
					)}
				</div>
			)}
		</li>
	);
};
