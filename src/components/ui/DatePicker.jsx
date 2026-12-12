import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { addDays, addMonths, addYears, eachDayOfInterval, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from "date-fns";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Sheet } from "./Sheet";
import { fieldBox } from "./fieldStyles";
import { Wheel, Wheels } from "./PickerSheet";

// Everything works on Bangkok day keys ("2026-12-07"), so the phone's own time zone never shifts a day.
const keyOf = (date) => (date ? toBangkokDateString(date) : null);
const localNoon = (key) => {
	const [y, m, d] = key.split("-").map(Number);
	return new Date(y, m - 1, d, 12);
};
const keyFromLocal = (date) => format(date, "yyyy-MM-dd");
const bangkokNoon = (key) => new Date(`${key}T12:00:00+07:00`);
const shiftKey = (key, mode, n) =>
	mode === "month"
		? keyFromLocal(addMonths(startOfMonth(localNoon(key)), n))
		: keyFromLocal(addDays(localNoon(key), n));
const unit = (key, mode) => (mode === "month" ? key.slice(0, 7) : key);
const labelOf = (key, mode) => format(localNoon(key), mode === "month" ? "MMMM yyyy" : "d MMM yyyy");

/**
 * One date picker. value/onChange are Dates; onChange gets noon Bangkok time of the chosen day
 * (month mode: the 1st), so toBangkokDateString(date) is always the day that was tapped.
 * variant "stepper": ‹ date › for page bars, the calendar opens in a Sheet.
 * variant "field": looks like a form field, the calendar opens inline (never a pop-up on a pop-up).
 */
export const DatePicker = ({
	value,
	onChange,
	mode = "date",
	variant = "stepper",
	minDate,
	maxDate = variant === "stepper" ? new Date() : undefined,
	label,
	placeholder = "Select date",
	className = "",
}) => {
	const [open, setOpen] = useState(false);
	const key = keyOf(value);
	const min = keyOf(minDate);
	const max = keyOf(maxDate);
	const allowed = (k) => (!min || unit(k, mode) >= unit(min, mode)) && (!max || unit(k, mode) <= unit(max, mode));
	const pick = (k) => {
		setOpen(false);
		if (allowed(k)) onChange(bangkokNoon(mode === "month" ? `${k.slice(0, 7)}-01` : k));
	};

	const calendar = <CalendarGrid selected={key} mode={mode} allowed={allowed} onPick={pick} />;

	if (variant === "field") {
		return (
			<div className={`mb-3 ${className}`}>
				{label && <div className="block text-[13px] font-medium mb-1.5">{label}</div>}
				<button
					type="button"
					aria-expanded={open}
					aria-label={label ? `${label}: ${key ? labelOf(key, mode) : placeholder}` : undefined}
					onClick={() => setOpen((o) => !o)}
					className={`${fieldBox(false)} justify-between text-left press`}>
					<span className={key ? "" : "text-muted"}>{key ? labelOf(key, mode) : placeholder}</span>
					<Calendar size={18} className="text-muted" aria-hidden />
				</button>
				{open && <div className="mt-2 rounded-box bg-base-100 border border-base-300 p-3">{calendar}</div>}
			</div>
		);
	}

	const step = (n) => key && allowed(shiftKey(key, mode, n)) && pick(shiftKey(key, mode, n));
	const word = mode === "month" ? "month" : "day";
	return (
		<div className={`flex items-center gap-1 bg-base-200 rounded-field p-1 ${className}`}>
			<button
				type="button"
				aria-label={`Previous ${word}`}
				disabled={!key || !allowed(shiftKey(key, mode, -1))}
				onClick={() => step(-1)}
				className="btn btn-ghost btn-square h-11 w-11 min-h-11 press">
				<ChevronLeft size={18} />
			</button>
			<button type="button" onClick={() => setOpen(true)} className="flex-1 h-11 rounded-selector text-[15px] font-medium tabular-nums press">
				{key ? labelOf(key, mode) : placeholder}
			</button>
			<button
				type="button"
				aria-label={`Next ${word}`}
				disabled={!key || !allowed(shiftKey(key, mode, 1))}
				onClick={() => step(1)}
				className="btn btn-ghost btn-square h-11 w-11 min-h-11 press">
				<ChevronRight size={18} />
			</button>
			<Sheet open={open} onOpenChange={setOpen} title={mode === "month" ? "Pick a month" : "Pick a date"}>
				<div className="pb-2">{calendar}</div>
			</Sheet>
		</div>
	);
};

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const MONTHS = Array.from({ length: 12 }, (_, m) => ({ value: m, label: format(new Date(2026, m, 1), "MMMM") }));
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR + 11 - 1940 }, (_, i) => ({ value: 1940 + i, label: String(1940 + i) }));

// The month grid (or the 12 months in month mode). Day mode: the month title opens month and year wheels.
export const CalendarGrid = ({ selected, mode, allowed, onPick }) => {
	const today = keyOf(new Date());
	const [view, setView] = useState(() => localNoon(selected ?? today));
	const [wheels, setWheels] = useState(false);
	const navBtn = "btn btn-ghost btn-square btn-sm press";

	if (mode === "month") {
		const year = view.getFullYear();
		return (
			<div>
				<div className="flex items-center justify-between mb-2">
					<button type="button" aria-label="Previous year" className={navBtn} onClick={() => setView(addYears(view, -1))}>
						<ChevronLeft size={18} />
					</button>
					<span className="font-semibold">{year}</span>
					<button type="button" aria-label="Next year" className={navBtn} onClick={() => setView(addYears(view, 1))}>
						<ChevronRight size={18} />
					</button>
				</div>
				<div role="grid" className="grid grid-cols-3 gap-1.5">
					{Array.from({ length: 12 }, (_, m) => {
						const k = keyFromLocal(new Date(year, m, 1, 12));
						const on = selected?.slice(0, 7) === k.slice(0, 7);
						return (
							<button
								key={k}
								type="button"
								disabled={!allowed(k)}
								aria-current={on || undefined}
								onClick={() => onPick(k)}
								className={`h-11 rounded-selector text-sm press disabled:opacity-30 ${on ? "bg-primary text-primary-content font-semibold" : "hover:bg-base-200"}`}>
								{format(new Date(year, m, 1), "MMM")}
							</button>
						);
					})}
				</div>
			</div>
		);
	}

	const days = eachDayOfInterval({
		start: startOfWeek(startOfMonth(view), { weekStartsOn: 1 }),
		end: endOfWeek(endOfMonth(view), { weekStartsOn: 1 }),
	});
	return (
		<div>
			<div className="flex items-center justify-between mb-2">
				<button
					type="button"
					aria-label={`Choose month and year, ${format(view, "MMMM yyyy")}`}
					aria-expanded={wheels}
					className="flex items-center gap-1 rounded-selector px-2 py-1 font-semibold press hover:bg-base-200"
					onClick={() => setWheels((w) => !w)}>
					{format(view, "MMMM yyyy")}
					<ChevronDown size={16} className={`transition-transform ${wheels ? "rotate-180" : "-rotate-90"}`} aria-hidden />
				</button>
				{!wheels && (
					<span className="flex">
						<button type="button" aria-label="Previous month" className={navBtn} onClick={() => setView(addMonths(view, -1))}>
							<ChevronLeft size={18} />
						</button>
						<button type="button" aria-label="Next month" className={navBtn} onClick={() => setView(addMonths(view, 1))}>
							<ChevronRight size={18} />
						</button>
					</span>
				)}
			</div>
			{wheels && (
				<Wheels>
					<Wheel label="Month" className="flex-[3]" items={MONTHS} value={view.getMonth()} onChange={(m) => setView(new Date(view.getFullYear(), m, 1, 12))} />
					<Wheel label="Year" className="flex-[2]" items={YEARS} value={view.getFullYear()} onChange={(y) => setView(new Date(y, view.getMonth(), 1, 12))} />
				</Wheels>
			)}
			<div role="grid" hidden={wheels} className="grid grid-cols-7 gap-1 text-center">
				{WEEKDAYS.map((d) => (
					<div key={d} className="text-[11px] font-medium text-muted py-1">
						{d}
					</div>
				))}
				{days.map((d) => {
					const k = keyFromLocal(d);
					const inMonth = d.getMonth() === view.getMonth();
					const on = k === selected;
					return (
						<button
							key={k}
							type="button"
							disabled={!allowed(k)}
							aria-current={on || undefined}
							onClick={() => onPick(k)}
							className={`h-10 rounded-selector text-sm tabular-nums press disabled:opacity-30 ${
								on ? "bg-primary text-primary-content font-semibold" : k === today ? "ring-1 ring-inset ring-primary" : "hover:bg-base-200"
							} ${inMonth ? "" : "text-muted"}`}>
							{d.getDate()}
						</button>
					);
				})}
			</div>
		</div>
	);
};
