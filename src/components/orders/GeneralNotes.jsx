import { StickyNote } from "lucide-react";

// The order's general notes (from the POS "Order notes"), easy to spot in the pop-ups.
export const GeneralNotes = ({ notes }) =>
	notes?.trim() ? (
		<div className="rounded-xl bg-base-200/60 p-3">
			<div className="mb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase opacity-50">
				<StickyNote className="size-3" aria-hidden /> General notes
			</div>
			<p className="whitespace-pre-wrap text-sm">{notes}</p>
		</div>
	) : null;
