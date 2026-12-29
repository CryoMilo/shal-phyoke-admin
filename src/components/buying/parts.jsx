import { useState } from "react";
import { Check, Minus, Plus, TriangleAlert, Undo2 } from "lucide-react";
import { useT } from "../../i18n/language";
import { amount, lowText } from "./buyingLogic";

export const card = "overflow-hidden rounded-box bg-base-100 shadow-card";
export const listRow = "border-b border-base-200 last:border-0";

// The page's main action, always in reach of the thumb. On computers it leaves the sidebar free.
export const Bar = ({ children }) => (
	<div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:left-64 [&>*]:flex-1 [&>*]:px-2">{children}</div>
);

export const Head = ({ title, sub, right }) => (
	<div className="mx-1 mb-3 flex items-baseline justify-between gap-3">
		<div className="min-w-0">
			<h2 className="text-lg font-semibold leading-[1.7]">{title}</h2>
			{sub && <p className="text-sm text-muted">{sub}</p>}
		</div>
		{right && <span className="flex-none text-sm tabular-nums text-muted">{right}</span>}
	</div>
);

export const H3 = ({ children }) => <h3 className="mx-1 mb-2 text-[15px] font-semibold leading-[1.7]">{children}</h3>;

// Names with something on the right, only to read.
export const ItemList = ({ rows }) => (
	<ul className={card}>
		{rows.map(({ id, name, right }) => (
			<li key={id} className={`flex min-h-14 items-center justify-between gap-3 px-4 py-2 ${listRow}`}>
				<span className="text-base font-semibold leading-[1.7]">{name}</span>
				<span className="flex-none text-[15px] text-muted">{right}</span>
			</li>
		))}
	</ul>
);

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
export const HelpHead = ({ name, onBack, busy }) => {
	const t = useT();
	return (
		<div className="mx-1 mb-1 flex min-h-11 items-center justify-between gap-3">
			<h3 className="text-[15px] font-semibold leading-[1.7]">{name ? t("theirItems", { name }) : t("nobodysItems")}</h3>
			{onBack && (
				<button type="button" disabled={busy} onClick={onBack} className="press flex h-11 flex-none items-center gap-1.5 px-1 text-[15px] text-muted">
					<Undo2 className="size-4" aria-hidden />
					{t("giveBack")}
				</button>
			)}
		</div>
	);
};

// A choice that must stay in reach but is rarely the right one.
export const Quiet = ({ children, ...rest }) => (
	<button type="button" className="press mx-auto flex min-h-12 items-center px-3 text-center text-[15px] text-muted underline underline-offset-4" {...rest}>
		{children}
	</button>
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

const step = "press grid size-12 place-items-center rounded-field bg-base-200";
const Stepper = ({ qty, onQty, less, more }) => (
	<div className="flex items-center justify-end gap-2 px-4 pb-3 animate-fade-in">
		<button type="button" aria-label={less} onClick={() => onQty(Math.max(0, qty - 1))} className={step}>
			<Minus className="size-5" aria-hidden />
		</button>
		<span className="w-12 text-center text-lg font-semibold tabular-nums">{qty}</span>
		<button type="button" aria-label={more} onClick={() => onQty(Math.min(999, qty + 1))} className={step}>
			<Plus className="size-5" aria-hidden />
		</button>
	</div>
);

// The staff's row: tap the name to tick it, tap the amount to change it. No onTick: only the amount.
export const StaffRow = ({ name, sub, qty, unit, done, onTick, onQty }) => {
	const t = useT();
	const [edit, setEdit] = useState(false);
	const text = (
		<span className="min-w-0">
			<b className="block text-base font-semibold leading-[1.7]">{name}</b>
			{sub && <span className="block text-sm leading-[1.7] text-muted">{sub}</span>}
		</span>
	);
	return (
		<li className={listRow}>
			<div className="flex items-center">
				{onTick ? (
					<button
						type="button"
						role="checkbox"
						aria-checked={done}
						aria-label={t("came", { name })}
						onClick={() => {
							setEdit(false);
							onTick();
						}}
						className="press flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left">
						<Tick on={done} />
						{text}
					</button>
				) : (
					<div className="min-w-0 flex-1 py-2 pl-4">{text}</div>
				)}
				<button
					type="button"
					onClick={() => setEdit(!edit)}
					aria-expanded={edit}
					aria-label={t("changeAmount", { name })}
					className="press min-h-16 flex-none px-4 text-base tabular-nums underline decoration-base-300 underline-offset-4">
					{amount(qty, unit, t.lang)}
				</button>
			</div>
			{edit && <Stepper qty={qty} onQty={onQty} less={t("less")} more={t("more")} />}
		</li>
	);
};

// Admins' order list. tick={false}: only the amount can be changed.
export const TickRow = ({ name, sub, label, qty, unit, done, onTick, onQty, tick = true }) => {
	const [edit, setEdit] = useState(false);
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
			{edit && <Stepper qty={qty} onQty={onQty} less="Less" more="More" />}
		</li>
	);
};

export const Empty = ({ title, children }) => (
	<div className="mx-auto max-w-xl py-10 text-center">
		<p className="mb-4 text-base font-semibold leading-[1.7]">{title}</p>
		{children}
	</div>
);
