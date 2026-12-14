import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { useQuickNotes, activeNotes } from "../../queries/quickNotes";
import { filterNotes, TYPE_NAMES } from "../quickNotes/noteFilters";
import { useMenuItemEditor } from "./useMenuItemEditor";
import SubPage from "./SubPage";

// Which quick notes the POS offers for this dish. Search by label or option; ticks outside the search stay.
const QuickNotesPage = () => {
	const { archived } = useMenuItemEditor();
	const { watch, setValue } = useFormContext();
	const { notes } = useQuickNotes();
	const [search, setSearch] = useState("");
	const ids = watch("quick_note_ids") ?? [];
	const shown = useMemo(() => filterNotes(activeNotes(notes), { search }), [notes, search]);
	const toggle = (id) =>
		setValue("quick_note_ids", ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id], { shouldDirty: true });

	return (
		<SubPage title="Quick notes">
			<label className="relative mb-3 block">
				<span className="sr-only">Search notes</span>
				<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
				<input
					type="search"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search notes"
					className="h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none transition-shadow focus:border-primary focus:ring-3 focus:ring-primary/25"
				/>
			</label>
			<p className="mx-1 mb-2 text-sm text-muted">{ids.length ? `${ids.length} ticked` : "None ticked"}</p>
			{shown.length === 0 ? (
				<p className="py-8 text-center font-semibold">No notes match</p>
			) : (
				<fieldset disabled={archived} className="min-w-0 overflow-hidden rounded-box bg-base-100 shadow-card">
					{shown.map((n) => (
						<label key={n.id} className="flex cursor-pointer items-center gap-3 border-b border-base-200 px-4 py-3 last:border-0">
							<input type="checkbox" className="checkbox checkbox-primary" checked={ids.includes(n.id)} onChange={() => toggle(n.id)} />
							<span className="min-w-0 flex-1">
								<span className="block truncate text-[15px]">{n.label}</span>
								<span className="block truncate text-xs text-muted">{(n.options ?? []).join(", ")}</span>
							</span>
							<span className="shrink-0 text-xs text-muted">{TYPE_NAMES[n.type] ?? n.type}</span>
						</label>
					))}
				</fieldset>
			)}
		</SubPage>
	);
};

export default QuickNotesPage;
