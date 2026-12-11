import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { ALL_CATEGORIES, MENU_TAGS } from "../../constants";
import { useArchiveMenuItem, useDeleteMenuItem, useMenuExtras } from "../../queries/menu";
import { useQuickNotes, notesByIds } from "../../queries/quickNotes";
import { showToast } from "../../utils/toastUtils";
import { Field, MoneyInput } from "../ui/Field";
import { ChoiceTile } from "../ui/ChoiceTile";
import { ListRow } from "../ui/ListRow";
import { Button } from "../ui/Button";
import ImageUploadField from "../common/ImageUploadField";
import { useShellHeader } from "../shell/useShellHeader";
import { useMenuItemEditor } from "./useMenuItemEditor";
import { categoryLabel, tagLabel } from "./menuFilters";
import MenuTrail from "./MenuTrail";
import ExtrasSheet from "./ExtrasSheet";

const card = "rounded-box bg-base-100 p-4 shadow-card";

// Single choice (category) or many (tags) as chips.
const Chips = ({ options, value, onChange, multi = false }) => (
	<div className="flex flex-wrap gap-2">
		{options.map((o) => {
			const on = multi ? value.includes(o.value) : value === o.value;
			return (
				<ChoiceTile
					key={o.value}
					selected={on}
					onToggle={() => onChange(multi ? (on ? value.filter((v) => v !== o.value) : [...value, o.value]) : o.value)}>
					{o.label}
				</ChoiceTile>
			);
		})}
	</div>
);

const Label = ({ children }) => <div className="mb-1.5 text-[13px] font-medium">{children}</div>;

// The dish page: its fields, rows to its own pages, Archive and Delete. Save writes the shared draft.
const DishPage = () => {
	const { item, itemId, isNew, archived, title, save, saving, leave } = useMenuItemEditor();
	const { register, control, watch, formState } = useFormContext();
	const errors = formState.errors;
	const navigate = useNavigate();
	const archiveItem = useArchiveMenuItem();
	const deleteItem = useDeleteMenuItem();
	const { data: extras } = useMenuExtras(isNew ? null : itemId);
	const { notes } = useQuickNotes();
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [extrasOpen, setExtrasOpen] = useState(false);

	useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title });

	const category = watch("category");
	const categories = ALL_CATEGORIES.includes(item?.category ?? category) ? ALL_CATEGORIES : [...ALL_CATEGORIES, item.category];
	const noteNames = notesByIds(notes, watch("quick_note_ids") ?? []).map((n) => n.label);
	const open = (page) => navigate({ to: `/regular-menu/$itemId/${page}`, params: { itemId } });

	// Archive and Restore act at once; unsaved edits stay unsaved. Restore brings it back sold out.
	const setArchived = async (archive) => {
		try {
			await archiveItem.mutateAsync({ id: item.id, archive });
		} catch {
			return;
		}
		showToast.success(archive ? "Archived" : "Restored, sold out for now");
	};
	const remove = async () => {
		try {
			await deleteItem.mutateAsync(item.id);
		} catch {
			return;
		}
		showToast.success("Deleted");
		leave();
	};

	const saveButton = !archived && (
		<Button onClick={save} loading={saving}>
			Save
		</Button>
	);

	return (
		<div className="mx-auto max-w-3xl pb-24 lg:max-w-5xl lg:pb-4">
			<MenuTrail
				parts={[{ label: "Menu", to: "/regular-menu" }, { label: title }]}
				actions={
					<>
						<Link to="/regular-menu" className="btn h-12 min-h-12 border-0 bg-base-300/70 px-5 text-[15px] font-medium">
							Cancel
						</Link>
						{saveButton}
					</>
				}
			/>
			{archived && <p className="mb-3 rounded-box bg-base-200 px-4 py-3 text-sm">Archived: it's off the menu. Restore it to edit.</p>}

			<fieldset disabled={archived} className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
				<div className="flex flex-col gap-4 lg:col-start-2 lg:row-start-1">
					<label className={`${card} flex cursor-pointer items-center gap-3`}>
						<span className="flex-1">
							<span className="block font-semibold">Available</span>
							<span className="block text-sm text-muted">Off marks it sold out in POS</span>
						</span>
						<input type="checkbox" role="switch" className="toggle toggle-primary" {...register("is_active")} />
					</label>
					<div className={card}>
						<ImageUploadField name="image_url" control={control} label="Photo" removeFromStorage={false} />
					</div>
				</div>
				<div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
					<div className={card}>
						<Field label="Burmese name" error={errors.name_burmese?.message} {...register("name_burmese")} />
						<Field label="English name" error={errors.name_english?.message} {...register("name_english")} />
						<MoneyInput label="Price" className="max-w-48" error={errors.price?.message} {...register("price", { valueAsNumber: true })} />
						<div className="mb-3">
							<Label>Category</Label>
							<Controller
								name="category"
								control={control}
								render={({ field }) => (
									<Chips options={categories.map((c) => ({ value: c, label: categoryLabel(c) }))} value={field.value} onChange={field.onChange} />
								)}
							/>
						</div>
						<div>
							<Label>Tags</Label>
							<Controller
								name="tags"
								control={control}
								render={({ field }) => (
									<Chips multi options={MENU_TAGS.map((t) => ({ value: t, label: tagLabel(t) }))} value={field.value ?? []} onChange={field.onChange} />
								)}
							/>
						</div>
					</div>

					<div className={`${card} py-0`}>
						<ListRow title="Quick notes" subtitle={noteNames.length ? noteNames.join(", ") : "None"} onClick={() => open("quick-notes")} />
						{isNew ? (
							<ListRow title="Extras / toppings" subtitle="Save the dish first" />
						) : (
							<ListRow title="Extras / toppings" value={extras?.length ?? 0} onClick={() => setExtrasOpen(true)} />
						)}
						<ListRow title="More details" subtitle="Thai name, description, search words" onClick={() => open("details")} />
					</div>
				</div>

			</fieldset>

			{!isNew && (
				<div className="mt-4 flex flex-wrap items-center gap-2">
					{confirmDelete ? (
						<>
							<span className="text-sm text-muted">Delete for good? Old orders keep their lines.</span>
							<Button variant="danger" size="sm" onClick={remove} loading={deleteItem.isPending}>
								Confirm delete
							</Button>
							<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
								Keep
							</Button>
						</>
					) : (
						<>
							<Button variant="secondary" size="sm" onClick={() => setArchived(!archived)} loading={archiveItem.isPending}>
								{archived ? "Restore" : "Archive"}
							</Button>
							<Button variant="ghost" size="sm" className="text-error" onClick={() => setConfirmDelete(true)}>
								Delete
							</Button>
						</>
					)}
				</div>
			)}

			{!isNew && <ExtrasSheet open={extrasOpen} onOpenChange={setExtrasOpen} menuItemId={itemId} />}

			{saveButton && (
				<div className="fixed inset-x-0 bottom-0 z-20 border-t border-base-300 bg-base-100 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden">
					<Button block onClick={save} loading={saving}>
						Save
					</Button>
				</div>
			)}
		</div>
	);
};

export default DishPage;
