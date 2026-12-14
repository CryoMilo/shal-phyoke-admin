import { useEffect, useRef, useState } from "react";
import { Minus } from "lucide-react";
import { NOTES } from "../../utils/cashNotes";
import { formatBaht } from "../../utils/money";

// Softened Thai note colours, so the screen stays calm. Not images of real notes.
const COLOR = {
	1000: "oklch(52% 0.06 60)",
	500: "oklch(50% 0.11 305)",
	100: "oklch(55% 0.15 27)",
	50: "oklch(52% 0.11 255)",
	20: "oklch(55% 0.1 155)",
};
const FIRST_REPEAT = 550;
const FASTEST = 90;

export const Note = ({ note, label = true, className = "", style, ...rest }) => (
	<span
		{...rest}
		className={`relative flex items-center overflow-hidden rounded-[5px] px-2 font-bold text-white shadow-[0_1px_2px_oklch(0%_0_0/0.25)] after:absolute after:inset-[3px] after:rounded-[3px] after:border after:border-white/25 ${className}`}
		style={{ background: COLOR[note], ...style }}>
		<span className={`relative ${label ? "" : "invisible"}`}>{note.toLocaleString("en-US")}</span>
	</span>
);

const Stack = ({ note, count, landed }) => {
	const shown = Math.min(count, 6);
	return (
		<span className="relative h-[46px] w-[118px] flex-none" aria-hidden>
			{count === 0 && <span className="absolute inset-x-0 bottom-0 top-1.5 rounded-[6px] border-[1.5px] border-dashed border-base-300" />}
			{Array.from({ length: shown }, (_, i) => (
				<Note
					key={i}
					note={note}
					label={i === shown - 1}
					data-stacked
					className={`h-10 w-24 text-[15px] ${landed && i === shown - 1 ? "animate-note-land" : ""}`}
					// Inline, so Note's own "relative" can't win over it (it did on phones).
					style={{ position: "absolute", left: i * 4, top: 6 - i * 1.2 }}
				/>
			))}
		</span>
	);
};

// The counting box and the row of notes. Tap a note to add one; hold it to keep adding, faster the
// longer it's held. onChange gets an updater.
export const NoteCounter = ({ value, onChange }) => {
	const [landed, setLanded] = useState(null);
	const timer = useRef(null);

	useEffect(() => () => clearTimeout(timer.current), []);

	const add = (note, n = 1) => {
		onChange((v) => ({ ...v, [note]: Math.max(0, Math.min(999, (v[note] ?? 0) + n)) }));
		if (n > 0) setLanded(note);
	};
	const bump = (note) => {
		add(note);
		navigator.vibrate?.(8);
	};
	const repeat = (note, delay) => {
		timer.current = setTimeout(() => {
			bump(note);
			repeat(note, Math.max(FASTEST, delay * 0.8));
		}, delay);
	};
	const press = (note) => {
		clearTimeout(timer.current);
		bump(note);
		repeat(note, FIRST_REPEAT);
	};
	const stop = () => clearTimeout(timer.current);

	return (
		<>
			<div role="group" aria-label="Notes counted" className="flex flex-col gap-1.5 rounded-box bg-base-200 p-3">
				{NOTES.map((note) => {
					const count = value[note] ?? 0;
					return (
						<div key={note} className="flex h-[54px] items-center gap-2.5">
							<Stack note={note} count={count} landed={landed === note} />
							<span className={`min-w-13 text-[17px] font-semibold tabular-nums ${count ? "" : "text-base-300"}`}>× {count}</span>
							<span className="flex-1 text-[13px] text-muted tabular-nums">{count ? formatBaht(count * note) : ""}</span>
							<button
								type="button"
								aria-label={`Take one ${note} out`}
								disabled={!count}
								onClick={() => add(note, -1)}
								className="press grid size-9 place-items-center rounded-full border border-base-300 bg-base-100 disabled:opacity-30">
								<Minus className="size-4" aria-hidden />
							</button>
						</div>
					);
				})}
			</div>
			<div className="mt-3 grid grid-cols-5 gap-2">
				{NOTES.map((note) => (
					<button
						key={note}
						type="button"
						aria-label={`Add one ${note}`}
						// The press already added; a click without a pointer (keyboard) adds here.
						onClick={(e) => e.detail === 0 && add(note)}
						onPointerDown={() => press(note)}
						onPointerUp={stop}
						onPointerLeave={stop}
						onPointerCancel={stop}
						onContextMenu={(e) => e.preventDefault()}
						className="press touch-manipulation select-none [-webkit-touch-callout:none]">
						<Note note={note} className="h-[62px] w-full justify-center text-base" />
					</button>
				))}
			</div>
			<p className="pt-2 text-center text-[12.5px] text-muted">Coins aren't counted.</p>
		</>
	);
};
