import { Split } from "lucide-react";
import { lineTotal } from "../../../utils/orderMath";
import { Money } from "../../ui/Money";

const step = "press flex size-10 items-center justify-center text-lg";

// One cart line: name, price maths, extras, note, split and the quantity stepper. A combo lists its
// picked dishes (with their notes) under it; tapping them reopens the combo sheet.
const CartLine = ({ line, onLess, onMore, onSplit, onEditNote, onEditPicks }) => {
	const total = lineTotal(line);
	const hasNote = line.note || line.extras.length > 0;
	return (
		<div className={`border-b border-base-200 py-3 ${line.is_combo ? "bg-primary/5 -mx-2 px-2 rounded-field" : ""}`}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 flex-1">
					<p className="font-semibold leading-snug">{line.name_burmese}</p>
					<p className="text-xs text-muted">
						<Money value={total / line.quantity} /> × {line.quantity} = <Money value={total} />
					</p>
					{line.extras.length > 0 && (
						<p className="text-xs text-extra">+ {line.extras.map((e) => e.name_burmese).join(", ")}</p>
					)}
					{line.choices && (
						<button type="button" onClick={() => onEditPicks?.(line)} className="press mt-1 block w-full text-left" aria-label={`Change picks for ${line.name_burmese}`}>
							{line.choicesStale ? (
								<span className="text-xs font-medium text-error">Choices changed. Tap to pick again</span>
							) : (
								<ul className="space-y-0.5 border-l-2 border-base-300 pl-2 text-xs">
									{line.choices.map((c) => (
										<li key={`${c.step_id}:${c.menu_item_id}`}>
											• {c.quantity > 1 && `${c.quantity}× `}
											{c.name_burmese}
											{Number(c.extra_price) > 0 && <span className="text-muted"> +฿{Number(c.extra_price)}</span>}
											{c.note && <span className="block pl-3 text-note">→ {c.note}</span>}
										</li>
									))}
								</ul>
							)}
						</button>
					)}
					{line.note && <p className="mt-0.5 line-clamp-2 text-xs text-note">“{line.note}”</p>}
				</div>
				<div className="flex flex-none items-center rounded-field bg-primary/20">
					<button type="button" aria-label="Less" className={step} onClick={onLess}>
						−
					</button>
					<span className="w-6 text-center font-semibold tabular-nums">{line.quantity}</span>
					<button type="button" aria-label="More" className={step} onClick={onMore}>
						+
					</button>
				</div>
			</div>
			<div className="mt-1.5 flex items-center gap-2">
				<button type="button" onClick={() => onEditNote(line)} className="press min-h-8 text-sm font-medium text-note">
					{hasNote ? "Edit note" : "+ Add note"}
				</button>
				{line.quantity > 1 && (
					<button
						type="button"
						aria-label="Split"
						title="Split into separate lines"
						onClick={onSplit}
						className="press flex min-h-8 items-center gap-1 rounded-selector px-2 text-sm text-muted hover:bg-base-200">
						<Split className="size-4" aria-hidden />
					</button>
				)}
			</div>
		</div>
	);
};

export default CartLine;
