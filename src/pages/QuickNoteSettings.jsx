import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import {
	useQuickNotes,
	useAddQuickNote,
	useUpdateQuickNote,
	useDuplicateQuickNote,
	useDeleteQuickNote,
} from "../queries/quickNotes";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { SearchFilterBar } from "../components/ui/SearchFilterBar";
import { FilterGroups } from "../components/ui/FilterGroups";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { groupChips } from "../components/ui/filterChips";
import { NoteRow, NoteRowSkeleton, NoteTableHeader } from "../components/quickNotes/NoteRow";
import { NoteSheet } from "../components/quickNotes/NoteSheet";
import { DEFAULT_NOTE_FILTERS, NOTE_GROUPS, filterNotes } from "../components/quickNotes/noteFilters";
import SuggestedNotes from "../components/notes/SuggestedNotes";

// The library of note templates (spice level, no onion...) that menu items offer on the POS.
const QuickNoteSettings = () => {
	// Same breakpoint as History: one-line columns need room beside the open sidebar.
	const desktop = useMediaQuery("(min-width: 1280px)");
	const { notes, isPending, isError, refetch } = useQuickNotes();
	const addNote = useAddQuickNote();
	const updateNote = useUpdateQuickNote();
	const duplicateNote = useDuplicateQuickNote();
	const deleteNote = useDeleteQuickNote();

	const [search, setSearch] = useState("");
	const [filters, setFilters] = useState(DEFAULT_NOTE_FILTERS);
	// editing: null (closed), "new", or the note being edited. sheetKey restarts the form per opening.
	const [editing, setEditing] = useState(null);
	const [sheetKey, setSheetKey] = useState(0);

	const shown = useMemo(() => filterNotes(notes, { search, ...filters }), [notes, search, filters]);
	const chips = groupChips(NOTE_GROUPS, filters);
	const n = shown.length;
	const notesWord = `note${n === 1 ? "" : "s"}`;
	const note = editing === "new" ? null : editing;

	const open = (target) => {
		setEditing(target);
		setSheetKey((k) => k + 1);
	};
	const close = () => setEditing(null);
	const changeFilters = (patch) => setFilters((f) => ({ ...f, ...patch }));

	const save = async (payload) => {
		try {
			if (note) await updateNote.mutateAsync({ id: note.id, updates: payload });
			else await addNote.mutateAsync(payload);
			close();
		} catch {
			// the shared mutation error toast already told the user; the sheet stays open
		}
	};

	return (
		<div className={desktop ? "" : "mx-auto max-w-3xl"}>
			<SearchFilterBar
				search={search}
				onSearch={setSearch}
				placeholder="Label or option"
				chips={chips}
				onClearChip={(key) => changeFilters({ [key]: "all" })}
				onReset={() => setFilters(DEFAULT_NOTE_FILTERS)}
				showLabel={`Show ${n} ${notesWord}`}
				action={
					<Button className="h-11 min-h-11 shrink-0" onClick={() => open("new")}>
						<Plus className="size-[18px]" aria-hidden />
						New
					</Button>
				}>
				<FilterGroups groups={NOTE_GROUPS} values={filters} onChange={changeFilters} />
			</SearchFilterBar>

			{isError ? (
				<ErrorState title="Couldn't load the notes" onRetry={refetch} className="mt-4" />
			) : (
				<>
					<p className="mx-1 mb-1.5 mt-3 h-4 text-xs text-muted">{!isPending && `${n} ${notesWord}`}</p>
					<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
						{desktop && <NoteTableHeader />}
						{isPending ? (
							<div aria-busy="true">
								{Array.from({ length: 6 }, (_, i) => (
									<NoteRowSkeleton key={i} table={desktop} />
								))}
							</div>
						) : n === 0 ? (
							<p className="px-4 py-12 text-center text-sm text-muted">
								{notes.length ? "No notes match the search or filters" : "No notes yet. Tap New to add the first one."}
							</p>
						) : (
							shown.map((x) => <NoteRow key={x.id} note={x} onOpen={open} table={desktop} />)
						)}
					</div>
				</>
			)}

			<SuggestedNotes />

			<NoteSheet
				key={sheetKey}
				open={editing !== null}
				note={note}
				saving={addNote.isPending || updateNote.isPending}
				onClose={close}
				onSave={save}
				onDuplicate={() => {
					duplicateNote.mutate(note.id);
					close();
				}}
				onDelete={() => {
					deleteNote.mutate({ id: note.id, label: note.label });
					close();
				}}
			/>
		</div>
	);
};

export default QuickNoteSettings;
