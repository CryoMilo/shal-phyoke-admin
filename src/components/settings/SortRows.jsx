import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";

// Rows you drag by the grip (or move with the arrow keys on it). Each drop saves the new order.
export const SortRows = ({ items, keyOf, label, onMove, rowClass = "min-h-[64px] gap-3 px-3", children }) => {
	const [drag, setDrag] = useState(null); // {from, dy, h}
	const start = useRef(0);
	const to = drag ? Math.max(0, Math.min(items.length - 1, drag.from + Math.round(drag.dy / drag.h))) : null;
	return items.map((item, i) => {
		const moving = drag?.from === i;
		const shift = drag && !moving ? (i > drag.from && i <= to ? -drag.h : i < drag.from && i >= to ? drag.h : 0) : 0;
		return (
			<div
				key={keyOf(item)}
				className={`relative flex items-center border-t border-base-200 bg-base-100 first:border-0 ${rowClass} ${moving ? "z-10 shadow-raised" : "transition-transform"}`}
				style={{ transform: `translateY(${moving ? drag.dy : shift}px)` }}>
				<button
					type="button"
					aria-label={`Move ${label(item)}`}
					className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-base-content/40 outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
					onKeyDown={(e) => {
						if (e.key === "ArrowUp" && i > 0) onMove(i, i - 1);
						if (e.key === "ArrowDown" && i < items.length - 1) onMove(i, i + 1);
					}}
					onPointerDown={(e) => {
						e.currentTarget.setPointerCapture(e.pointerId);
						start.current = e.clientY;
						setDrag({ from: i, dy: 0, h: e.currentTarget.parentElement.offsetHeight });
					}}
					onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - start.current })}
					onPointerUp={() => {
						if (drag && to !== drag.from) onMove(drag.from, to);
						setDrag(null);
					}}
					onPointerCancel={() => setDrag(null)}>
					<GripVertical className="size-5" aria-hidden />
				</button>
				{children(item, i)}
			</div>
		);
	});
};
