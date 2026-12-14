import { useId, useState } from "react";
import { X } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { Field } from "../ui/Field";
import { Button } from "../ui/Button";
import { Segmented } from "../ui/Segmented";
import { TYPE_NAMES } from "./noteFilters";

const NEW_OPTIONS = ["No", "Low", "Med", "High"];
const TYPE_OPTIONS = Object.entries(TYPE_NAMES).map(([value, label]) => ({ value, label }));
const TYPE_HINT = {
	radio: "Staff pick one, e.g. Low, Med or High.",
	multiple: "Staff pick any, e.g. No onion and No chili.",
};

/**
 * Create or edit one library note. note: the note to edit, null for a new one. Mount it with a key per
 * note so the form starts from that note. Delete asks in this same sheet (never a pop-up on a pop-up).
 */
export const NoteSheet = ({ open, note, onClose, onSave, onDuplicate, onDelete, saving }) => {
	const [label, setLabel] = useState(note?.label ?? "");
	const [type, setType] = useState(note?.type ?? "radio");
	const [options, setOptions] = useState(note?.options ?? NEW_OPTIONS);
	const [active, setActive] = useState(note?.is_active ?? true);
	const [draft, setDraft] = useState("");
	const [draftError, setDraftError] = useState("");
	const [labelError, setLabelError] = useState("");
	const [confirmDelete, setConfirmDelete] = useState(false);
	const switchId = useId();

	const addOption = () => {
		const value = draft.trim();
		if (!value) return;
		if (options.includes(value)) return setDraftError("Already in the list");
		setOptions([...options, value]);
		setDraft("");
		setDraftError("");
	};

	const save = () => {
		if (!label.trim()) return setLabelError("Give the note a label");
		onSave({ label: label.trim(), type, options, is_active: active });
	};

	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && onClose()}
			title={note ? "Edit note" : "New note"}
			action={
				<button type="button" aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
					<X className="size-4" aria-hidden />
				</button>
			}
			footer={
				<Button onClick={save} loading={saving}>
					Save
				</Button>
			}>
			<Field
				label="Label"
				value={label}
				error={labelError}
				hint="The title staff see when ordering."
				placeholder="e.g. Spice level"
				onChange={(e) => {
					setLabel(e.target.value);
					setLabelError("");
				}}
			/>

			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Staff can choose</div>
				<Segmented options={TYPE_OPTIONS} value={type} onChange={setType} />
				<p className="mt-1 text-xs text-muted">{TYPE_HINT[type]}</p>
			</div>

			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Options</div>
				<div className="mb-2 flex flex-wrap gap-1.5">
					{options.map((o) => (
						<span key={o} className="inline-flex h-8 items-center gap-1 rounded-full bg-base-200 pl-3 pr-1 text-[13px] font-medium">
							{o}
							<button
								type="button"
								aria-label={`Remove option ${o}`}
								disabled={options.length <= 1}
								onClick={() => setOptions(options.filter((x) => x !== o))}
								className="flex size-6 items-center justify-center rounded-full text-muted hover:bg-base-300 disabled:opacity-30">
								<X className="size-3.5" aria-hidden />
							</button>
						</span>
					))}
				</div>
				<div className="flex items-start gap-2">
					<Field
						className="!mb-0 flex-1"
						aria-label="Add option"
						placeholder="Add option"
						value={draft}
						error={draftError}
						onChange={(e) => {
							setDraft(e.target.value);
							setDraftError("");
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								addOption();
							}
						}}
					/>
					<Button variant="secondary" className="h-[46px] min-h-[46px]" onClick={addOption}>
						Add
					</Button>
				</div>
			</div>

			<label htmlFor={switchId} className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-base-200/60 p-3">
				<span>
					<span id={`${switchId}-name`} className="block text-[15px] font-medium">Active</span>
					<span id={`${switchId}-hint`} className="text-xs text-muted">Inactive notes are hidden when assigning notes to menu items.</span>
				</span>
				<input
					id={switchId}
					type="checkbox"
					role="switch"
					aria-labelledby={`${switchId}-name`}
					aria-describedby={`${switchId}-hint`}
					checked={active}
					onChange={(e) => setActive(e.target.checked)}
					className="toggle toggle-primary"
				/>
			</label>

			{note &&
				(confirmDelete ? (
					<div role="group" aria-label="Confirm delete" className="mb-1 rounded-xl bg-base-200/60 p-3">
						<p className="text-sm font-medium">Delete this note?</p>
						<p className="mb-3 text-xs text-muted">Menu items keep it, but it stops showing in the picker.</p>
						<div className="flex gap-2 [&>*]:flex-1">
							<Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>
								Cancel
							</Button>
							<Button variant="danger" size="sm" onClick={onDelete}>
								Yes, delete
							</Button>
						</div>
					</div>
				) : (
					<div className="mb-1 flex gap-2 [&>*]:flex-1">
						<Button variant="secondary" size="sm" onClick={onDuplicate}>
							Duplicate
						</Button>
						<Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
							Delete
						</Button>
					</div>
				))}
		</Sheet>
	);
};
