import { Check } from "lucide-react";
import { useT } from "../../i18n/language";
import { WORDS, answered, cleanNumber, isLow, kindOf, stepsFor } from "./buyingLogic";
import { unitIn } from "../../../supabase/functions/telegram/units.ts";
import { Chip, listRow } from "./parts";

const NumberBox = ({ label, unit, value, onChange }) => (
	<label className="flex h-12 min-w-0 flex-1 items-center gap-1 rounded-field border border-base-300 bg-base-100 px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/25">
		<input
			value={value ?? ""}
			onChange={(e) => onChange(cleanNumber(e.target.value))}
			inputMode="decimal"
			aria-label={label}
			autoComplete="off"
			className="w-full min-w-0 bg-transparent text-base font-semibold tabular-nums outline-none"
		/>
		<span className="flex-none text-[15px] text-muted">{unit}</span>
	</label>
);

const OutOrNumber = ({ label, unit, value, onChange, t }) => (
	<>
		<Chip on={value === "0"} onClick={() => onChange("0")} className="w-16 flex-none">
			{t("out")}
		</Chip>
		<NumberBox label={t("left", { name: label })} unit={unit} value={value === "0" ? "" : value} onChange={onChange} />
	</>
);

// value: a list, one entry for each state the item is counted in. buy: bought even though there is enough; asked only once it is counted.
export const CountRow = ({ line, value, onChange, buy, onBuy, rowRef }) => {
	const t = useT();
	const kind = kindOf(line);
	const unit = unitIn(line.unit, t.lang);
	const counted = answered(line, value);
	const set = (n, v) => {
		const next = Array.from({ length: line.parts?.length ?? 1 }, (_, i) => value?.[i] ?? null);
		next[n] = v ?? null;
		onChange(next);
	};
	const choices = kind === "words" ? Object.keys(WORDS).map((w) => [w, t(w)]) : kind === "steps" ? stepsFor(Number(line.target)).map((s) => [s, s === "0" ? t("out") : s]) : null;
	return (
		<li ref={rowRef} className={`scroll-mt-20 px-4 py-3 ${listRow}`}>
			<div className="mb-1.5 flex min-h-11 items-center justify-between gap-3">
				<span className="min-w-0 text-base font-semibold leading-[1.7]">
					{line.my}
					{kind === "steps" && <span className="ml-2 text-[15px] font-normal text-muted">{unit}</span>}
				</span>
				{counted &&
					(isLow(line, value) ? (
						<span className="flex-none text-sm text-muted">{t("willBeBought")}</span>
					) : (
						<button
							type="button"
							aria-pressed={buy}
							aria-label={`${line.my}: ${t("buyAnyway")}`}
							onClick={() => onBuy(!buy)}
							className={`press flex h-11 flex-none items-center gap-1.5 rounded-field px-3 text-[15px] font-semibold transition-colors ${buy ? "bg-primary text-primary-content" : "-mr-3 underline underline-offset-4"}`}>
							{buy && <Check className="size-5" aria-hidden />}
							{t(buy ? "buy" : "buyAnyway")}
						</button>
					))}
			</div>
			{line.parts ? (
				<div className="space-y-2">
					{line.parts.map((p, n) => (
						<div key={p} role="group" aria-label={`${line.my} ${p}`} className="flex items-center gap-2">
							<span className="w-[72px] flex-none text-[15px] leading-[1.7]">{p}</span>
							<OutOrNumber t={t} label={`${line.my} ${p}`} unit={unit} value={value?.[n]} onChange={(v) => set(n, v)} />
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
						<OutOrNumber t={t} label={line.my} unit={unit} value={value?.[0]} onChange={(v) => set(0, v)} />
					)}
				</div>
			)}
		</li>
	);
};
