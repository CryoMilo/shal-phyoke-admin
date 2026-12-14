import { Check } from "lucide-react";

export const ChoiceTile = ({ selected = false, onToggle, className = "", children }) => (
	<button
		type="button"
		aria-pressed={selected}
		onClick={() => onToggle(!selected)}
		className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-field text-sm press transition-colors ${
			selected ? "bg-primary/15 text-base-content ring-[1.5px] ring-inset ring-primary" : "bg-base-100 text-base-content ring-1 ring-inset ring-base-300"
		} ${className}`}>
		{selected && <Check size={16} strokeWidth={2.5} aria-hidden />}
		{children}
	</button>
);
