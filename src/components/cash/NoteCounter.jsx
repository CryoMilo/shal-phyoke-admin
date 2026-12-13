import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

export const Note = ({ note, label = true, className = "", style }) => (
	<span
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
					className={`absolute h-10 w-24 text-[15px] ${landed && i === shown - 1 ? "animate-note-land" : ""}`}
					style={{ left: i * 4, top: 6 - i * 1.2 }}
				/>
			))}
		</span>
	);
};

// The counting box and the row of notes to drag from. Drag a note into the box to add one; hold it there
// to keep adding, faster the longer it's held. Tapping a note adds one too. onChange gets an updater.
export const NoteCounter = ({ value, onChange }) => {
	const boxRef = useRef(null);
	const [drag, setDrag] = useState(null); // { note, x, y, added, hot }
	const [landed, setLanded] = useState(null);
	const timer = useRef(null);
	const dragged = useRef(false); // a drag that reached the box isn't also a tap

	useEffect(() => () => clearTimeout(timer.current), []);

	const add = (note, n = 1) => {
		onChange((v) => ({ ...v, [note]: Math.max(0, Math.min(999, (v[note] ?? 0) + n)) }));
		if (n > 0) setLanded(note);
	};

	const start = (note, e) => {
		dragged.current = false;
		e.currentTarget.setPointerCapture?.(e.pointerId);
		setDrag({ note, x: e.clientX, y: e.clientY, added: 0, hot: false });
	};
	const bump = (note) => {
		add(note);
		navigator.vibrate?.(8);
		setDrag((d) => d && { ...d, added: d.added + 1 });
	};
	const repeat = (note, delay) => {
		timer.current = setTimeout(() => {
			bump(note);
			repeat(note, Math.max(FASTEST, delay * 0.8));
		}, delay);
	};
	const move = (e) => {
		if (!drag) return;
		const b = boxRef.current.getBoundingClientRect();
		const hot = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom;
		if (hot && !drag.hot) {
			dragged.current = true;
			bump(drag.note);
			repeat(drag.note, FIRST_REPEAT);
		} else if (!hot && drag.hot) {
			clearTimeout(timer.current);
		}
		setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, hot });
	};
	const end = () => {
		clearTimeout(timer.current);
		setDrag(null);
	};

	return (
		<>
			<div
				ref={boxRef}
				role="group"
				aria-label="Notes counted"
				className={`flex flex-col gap-1.5 rounded-box border-2 border-dashed p-3 transition-colors ${
					drag?.hot ? "border-primary bg-primary/10" : "border-transparent bg-base-200"
				}`}>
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
						onClick={() => {
							if (dragged.current) dragged.current = false;
							else add(note);
						}}
						onPointerDown={(e) => start(note, e)}
						onPointerMove={move}
						onPointerUp={end}
						onPointerCancel={end}
						className="cursor-grab touch-none active:cursor-grabbing">
						<Note note={note} className="h-[62px] w-full justify-center text-base" />
					</button>
				))}
			</div>
			<p className="pt-2 text-center text-[12.5px] text-muted">Coins aren't counted.</p>
			{drag &&
				createPortal(
					<>
						<Note
							note={drag.note}
							className="drag pointer-events-none fixed z-50 h-[46px] w-24 -translate-x-1/2 -translate-y-1/2 -rotate-4 shadow-[0_12px_24px_-6px_oklch(0%_0_0/0.35)]"
							style={{ left: drag.x, top: drag.y }}
						/>
						{drag.added > 0 && (
							<span
								className="pointer-events-none fixed z-50 translate-x-2.5 -translate-y-[46px] rounded-full bg-base-content px-2 py-0.5 text-[13px] font-bold text-base-100"
								style={{ left: drag.x, top: drag.y }}>
								+{drag.added}
							</span>
						)}
					</>,
					document.body
				)}
		</>
	);
};
