import { ChevronRight } from "lucide-react";
import { Badge } from "../ui/Badge";
import { TYPE_NAMES } from "./noteFilters";

// Desktop: one line per note, in columns. The header and rows share this template.
const TABLE_COLS = "grid grid-cols-[minmax(160px,1fr)_110px_minmax(0,2fr)_90px_20px] items-center gap-4 px-4";

export const NoteTableHeader = () => (
	<div className={`${TABLE_COLS} border-b border-base-200 py-2.5 text-xs font-semibold text-muted`}>
		<span>Label</span>
		<span>Type</span>
		<span>Options</span>
		<span>Status</span>
		<span />
	</div>
);

const InactiveTag = ({ note }) => (note.is_active ? null : <Badge>Inactive</Badge>);

export const NoteRow = ({ note, onOpen, table = false }) => {
	const options = (note.options ?? []).join(", ");
	const props = { type: "button", "aria-label": `Edit ${note.label}`, onClick: () => onOpen(note) };
	if (table)
		return (
			<button {...props} className={`${TABLE_COLS} press w-full border-b border-base-200 py-3 text-left text-sm last:border-0 hover:bg-base-200/40`}>
				<span className={`truncate text-[15px] font-semibold ${note.is_active ? "" : "text-muted"}`}>{note.label}</span>
				<span className="text-muted">{TYPE_NAMES[note.type] ?? note.type}</span>
				<span className="truncate text-base-content/75">{options}</span>
				<span>{note.is_active ? <Badge tone="success">Active</Badge> : <InactiveTag note={note} />}</span>
				<ChevronRight className="size-4 text-muted" aria-hidden />
			</button>
		);
	return (
		<button {...props} className="press flex w-full items-center gap-3 border-b border-base-200 px-3 py-3 text-left last:border-0 hover:bg-base-200/40 md:px-4">
			<span className="min-w-0 flex-1">
				<span className="flex items-center gap-2">
					<span className={`truncate text-[15px] font-semibold ${note.is_active ? "" : "text-muted"}`}>{note.label}</span>
					<InactiveTag note={note} />
				</span>
				<span className="mt-0.5 block truncate text-[13px] text-muted">
					<span>{TYPE_NAMES[note.type] ?? note.type}</span> · <span className="text-base-content/75">{options}</span>
				</span>
			</span>
			<ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
		</button>
	);
};

// Shaped like NoteRow, so the list doesn't jump when the notes arrive.
export const NoteRowSkeleton = ({ table = false }) =>
	table ? (
		<div className={`${TABLE_COLS} border-b border-base-200 py-3.5 last:border-0`}>
			{["w-2/3", "w-3/4", "w-1/2", "w-14", "w-3"].map((w, i) => (
				<div key={i} className={`skeleton h-3.5 rounded-full ${w}`} />
			))}
		</div>
	) : (
		<div className="border-b border-base-200 px-3 py-3.5 last:border-0 md:px-4">
			<div className="skeleton h-3.5 w-2/5 rounded-full" />
			<div className="skeleton mt-2.5 h-3 w-3/4 rounded-full" />
		</div>
	);
