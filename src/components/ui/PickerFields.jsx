import { useRef, useState } from "react";
import { Calendar, Clock } from "lucide-react";
import { format } from "date-fns";
import { fieldBox } from "./fieldStyles";
import { PickerSheet, Wheel, Wheels } from "./PickerSheet";
import { CalendarGrid } from "./DatePicker";

const localNoon = (key) => {
	const [y, m, d] = key.split("-").map(Number);
	return new Date(y, m - 1, d, 12);
};
const dateText = (key) => format(localNoon(key), "EEE d MMM yyyy");

// Label, a field-looking button, and the hint or error under it.
const Shell = ({ label, text, placeholder, icon, error, hint, disabled, onOpen, anchor, className, size = "md", bare = false }) => (
	<div className={`${bare ? "" : size === "sm" ? "mb-2" : "mb-3"} ${className}`}>
		{label && !bare && <div className="mb-1.5 block text-[13px] font-medium">{label}</div>}
		<button
			ref={anchor}
			type="button"
			disabled={disabled}
			aria-haspopup="dialog"
			aria-label={`${label ?? ""}: ${text ?? placeholder}`}
			onClick={onOpen}
			className={`${fieldBox(error, size)} justify-between text-left press disabled:opacity-50`}>
			<span className={`tabular-nums ${text ? "" : "text-muted"}`}>{text ?? placeholder}</span>
			{!bare && icon}
		</button>
		{(error || hint) && <p className={`mt-1 text-xs ${error ? "font-medium text-secondary" : "text-muted"}`}>{error || hint}</p>}
	</div>
);

const ClearButton = ({ onClick }) => (
	<button type="button" className="text-[15px] text-error-content press" onClick={onClick}>
		Clear
	</button>
);

/**
 * A date field that opens the picker sheet with a calendar. value/onChange: "yyyy-mm-dd" ("" when empty).
 * min/max: "yyyy-mm-dd". optional: offers Clear.
 */
export const DateField = ({ label, value, onChange, min, max, optional = false, placeholder = "Choose a date", disabled, error, hint, size, className = "" }) => {
	const [open, setOpen] = useState(false);
	const anchor = useRef(null);
	const allowed = (k) => (!min || k >= min) && (!max || k <= max);
	const close = () => setOpen(false);
	return (
		<>
			<Shell {...{ label, placeholder, error, hint, disabled, anchor, className, size }} text={value ? dateText(value) : null} icon={<Calendar size={18} className="text-muted" aria-hidden />} onOpen={() => setOpen(true)} />
			<PickerSheet
				open={open}
				onClose={close}
				title={label ?? "Date"}
				anchorRef={anchor}
				footer={optional && value ? <ClearButton onClick={() => (onChange(""), close())} /> : null}>
				<CalendarGrid selected={value || null} mode="date" allowed={allowed} onPick={(k) => (onChange(k), close())} />
			</PickerSheet>
		</>
	);
};

const pad = (n) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: pad(h) }));

/**
 * A time field that opens hour and minute wheels. value/onChange: "HH:MM" ("" when empty).
 * step: minutes between choices (an odd saved minute is still shown). optional: offers Clear.
 * bare: just the time box, no label above or clock icon (the label still names it and titles the sheet).
 */
export const TimeField = ({ label, value, onChange, step = 5, optional = false, placeholder = "Set time", initial = "09:00", disabled, error, hint, size, className = "", bare = false }) => {
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState({ h: 9, m: 0 });
	const anchor = useRef(null);
	const text = value ? value.slice(0, 5) : null;
	const openSheet = () => {
		const [h, m] = (text ?? initial).split(":").map(Number);
		setDraft({ h, m });
		setOpen(true);
	};
	const minutes = [...new Set([...Array.from({ length: 60 / step }, (_, i) => i * step), draft.m])].sort((a, b) => a - b).map((m) => ({ value: m, label: pad(m) }));
	const close = () => setOpen(false);
	return (
		<>
			<Shell {...{ label, text, placeholder, error, hint, disabled, anchor, className, size, bare }} icon={<Clock size={18} className="text-muted" aria-hidden />} onOpen={openSheet} />
			<PickerSheet
				open={open}
				onClose={close}
				onDone={() => (onChange(`${pad(draft.h)}:${pad(draft.m)}`), close())}
				title={label ?? "Time"}
				anchorRef={anchor}
				footer={optional && value ? <ClearButton onClick={() => (onChange(""), close())} /> : null}>
				<Wheels>
					<Wheel label="Hour" className="flex-1" items={HOURS} value={draft.h} onChange={(h) => setDraft((d) => ({ ...d, h }))} />
					<div className="relative flex items-center text-[20px] font-semibold" aria-hidden>
						:
					</div>
					<Wheel label="Minute" className="flex-1" items={minutes} value={draft.m} onChange={(m) => setDraft((d) => ({ ...d, m }))} />
				</Wheels>
			</PickerSheet>
		</>
	);
};
