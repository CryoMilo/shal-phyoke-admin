import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useMediaQuery, WIDE } from "../../hooks/useMediaQuery";
import { Sheet } from "./Sheet";
import { Button } from "./Button";

// Wide screens: the filters drop down under the button. Closes on Escape or a click outside
// (a click inside a dialog, such as a date picker's calendar, is not outside).
const FilterPopover = ({ onClose, anchorRef, children }) => {
	const ref = useRef(null);
	const closeRef = useRef(onClose);
	useEffect(() => {
		closeRef.current = onClose;
	});
	useEffect(() => {
		const onDown = (e) => {
			if (ref.current?.contains(e.target) || anchorRef.current?.contains(e.target) || e.target.closest?.("[role=dialog]")) return;
			closeRef.current();
		};
		const onKey = (e) => e.key === "Escape" && closeRef.current();
		document.addEventListener("mousedown", onDown);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("keydown", onKey);
		};
	}, [anchorRef]);
	return (
		<div
			ref={ref}
			role="group"
			aria-label="Filters"
			className="absolute right-0 top-full z-30 mt-2 w-[380px] rounded-box border border-base-300 bg-base-100 p-4 pb-2 shadow-overlay">
			{children}
		</div>
	);
};

/**
 * A search box and a Filter button in one row, with the chosen filters as removable chips under it.
 * children: the filter controls (a bottom sheet on phones, a pop-over on wide screens; changes apply at once).
 * showLabel: the phone sheet's done button, e.g. "Show 12 orders". action: an extra control after Filter.
 */
export const SearchFilterBar = ({ search, onSearch, placeholder, chips, onClearChip, onReset, showLabel, action, children }) => {
	const wide = useMediaQuery(WIDE);
	const [open, setOpen] = useState(false);
	const button = useRef(null);
	return (
		<>
			<div className="relative flex gap-2">
				<label className="relative min-w-0 flex-1">
					<span className="sr-only">Search</span>
					<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
					<input
						type="search"
						value={search}
						onChange={(e) => onSearch(e.target.value)}
						placeholder={placeholder}
						className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none transition-shadow focus:border-primary focus:ring-3 focus:ring-primary/25"
					/>
				</label>
				<button
					ref={button}
					type="button"
					aria-expanded={open}
					aria-label={chips.length ? `Filter, ${chips.length} on` : "Filter"}
					onClick={() => setOpen((o) => !o)}
					className="press flex h-11 shrink-0 items-center gap-1.5 rounded-field border border-base-300 bg-base-100 px-3.5 text-[15px] font-medium">
					<SlidersHorizontal className="size-[18px]" aria-hidden />
					Filter
					{chips.length > 0 && (
						<span className="rounded-full bg-neutral px-1.5 text-[11px] font-semibold text-neutral-content">{chips.length}</span>
					)}
				</button>
				{action}
				{wide && open && (
					<FilterPopover onClose={() => setOpen(false)} anchorRef={button}>
						{children}
						<div className="flex justify-end pb-2">
							<Button variant="secondary" size="sm" onClick={onReset}>
								Reset
							</Button>
						</div>
					</FilterPopover>
				)}
			</div>

			{chips.length > 0 && (
				<div className="mt-2.5 flex flex-wrap gap-1.5">
					{chips.map((c) => (
						<button
							key={c.key}
							type="button"
							aria-label={`Remove filter ${c.label}`}
							onClick={() => onClearChip(c.key)}
							className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/20 px-3 text-[13px] font-medium">
							{c.label}
							<X className="size-3.5 text-muted" aria-hidden />
						</button>
					))}
				</div>
			)}

			{!wide && (
				<Sheet
					open={open}
					onOpenChange={setOpen}
					title="Filter"
					footer={
						<>
							<Button variant="secondary" className="!flex-none" onClick={onReset}>
								Reset
							</Button>
							<Button onClick={() => setOpen(false)}>{showLabel}</Button>
						</>
					}>
					{children}
				</Sheet>
			)}
		</>
	);
};
