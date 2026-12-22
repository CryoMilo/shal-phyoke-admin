import { useState } from "react";
import { Check } from "lucide-react";
import { fieldBox } from "../ui/fieldStyles";
import { Controller, useFormContext } from "react-hook-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { ALL_CATEGORIES, MENU_TAGS } from "../../constants";
import { useMenuExtras, useMenuItems } from "../../queries/menu";
import { useQuickNotes, notesByIds } from "../../queries/quickNotes";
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
import DishUsesSheet from "./DishUsesSheet";
import DishSuggestSheet from "./DishSuggestSheet";
import { OutTag } from "./SharedItemsCard";
import ItemActions from "./ItemActions";
import LeftTodaySheet from "./LeftTodaySheet";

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

// Menu grouping (mockup E1, 2026-12-23): type a group, or tap one already used in this category.
const GroupField = ({ category, itemId, menu = [], register, setValue, value }) => {
	const used = {};
	for (const m of menu) if (m.group_name && m.category === category && !m.archived_at) used[m.group_name] = (used[m.group_name] ?? 0) + (m.id === itemId ? 0 : 1);
	const mine = (value ?? "").trim();
	return (
		<div className="mb-3">
			<Label>Group</Label>
			<input aria-label="Group" placeholder="None" maxLength={60} className={fieldBox()} {...register("group_name")} />
			<p className="mt-1.5 text-[12.5px] leading-snug text-muted">
				Items with the same group show as one entry in POS and the order page. {categoryLabel(category)} items only.
			</p>
			{Object.keys(used).length > 0 && (
				<div className="mt-2 flex flex-wrap gap-2">
					{Object.entries(used).map(([name, n]) => {
						const on = mine === name;
						const count = n + (on ? 1 : 0);
						return (
							<button
								key={name}
								type="button"
								aria-pressed={on}
								onClick={() => setValue("group_name", on ? "" : name, { shouldDirty: true })}
								className={`press flex h-10 items-center gap-1.5 rounded-selector px-3 text-sm ${on ? "bg-secondary font-semibold text-secondary-content" : "border border-base-300 bg-base-100"}`}>
								{on && <Check className="size-4" aria-hidden />}
								{name}
								<span className="text-xs opacity-70">
									{count} item{count === 1 ? "" : "s"}
								</span>
							</button>
						);
					})}
				</div>
			)}
		</div>
	);
};

// The dish page: its fields, rows to its own pages, Archive and Delete. Save writes the shared draft.
const DishPage = () => {
	const { item, itemId, isNew, archived, title, save, saving } = useMenuItemEditor();
	const { register, control, watch, setValue, formState } = useFormContext();
	const errors = formState.errors;
	const navigate = useNavigate();
	const { data: extras } = useMenuExtras(isNew ? null : itemId);
	const { notes } = useQuickNotes();
	const [extrasOpen, setExtrasOpen] = useState(false);
	const [usesOpen, setUsesOpen] = useState(false);
	const [suggestOpen, setSuggestOpen] = useState(false);
	const [leftOpen, setLeftOpen] = useState(false);
	const { items: menu, shared } = useMenuItems();
	const suggest = menu?.find((i) => i.id === watch("suggest_id"));
	const uses = shared.filter((s) => item?.shared_ids?.includes(s.id));
	const outBy = item?.out_by ?? [];

	useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title });

	const category = watch("category");
	const categories = ALL_CATEGORIES.includes(item?.category ?? category) ? ALL_CATEGORIES : [...ALL_CATEGORIES, item.category];
	const noteNames = notesByIds(notes, watch("quick_note_ids") ?? []).map((n) => n.label);
	const open = (page) => navigate({ to: `/regular-menu/$itemId/${page}`, params: { itemId } });

	const saveButton = !archived && (
		<Button onClick={save} loading={saving}>
			Save
		</Button>
	);

	return (
		<div className="mx-auto max-w-3xl pb-24 lg:max-w-none lg:pb-4">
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
							<span className="block text-sm text-muted">
								{outBy.length && watch("is_active") ? (
									<>
										On, but out while <b className="font-semibold text-error">{outBy.join(", ")}</b> is out
									</>
								) : (
									"Off marks it sold out in POS"
								)}
							</span>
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
						{!watch("is_combo") && <GroupField category={category} itemId={itemId} menu={menu} register={register} setValue={setValue} value={watch("group_name")} />}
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
						<ListRow
							title="Uses"
							subtitle={
								isNew ? (
									"Save the dish first"
								) : uses.length ? (
									<>
										{uses.some((s) => !s.in_stock) && <OutTag />}
										{uses.map((s) => [s.name_burmese, s.name_english].filter(Boolean).join(" · ")).join(", ")}
									</>
								) : (
									"None"
								)
							}
							onClick={isNew ? undefined : () => setUsesOpen(true)}
						/>
						{/* A stock-check dish with no shared item counts itself; with shared items, count those instead. */}
						{!isNew && item?.requires_stock_check && !item.shared_ids?.length && (
							<ListRow title="Left today" value={item.left ?? "Not counted"} onClick={() => setLeftOpen(true)} />
						)}
						<ListRow
							title="If out, suggest"
							subtitle={suggest ? [suggest.name_burmese, suggest.name_english].filter(Boolean).join(" · ") : "None"}
							onClick={() => setSuggestOpen(true)}
						/>
						<ListRow title="More details" subtitle="Thai name, description, search words" onClick={() => open("details")} />
					</div>
				</div>

			</fieldset>

			<ItemActions />

			{!isNew && <ExtrasSheet open={extrasOpen} onOpenChange={setExtrasOpen} menuItemId={itemId} />}
			{suggestOpen && (
				<DishSuggestSheet
					open
					onOpenChange={setSuggestOpen}
					dishId={itemId}
					onPick={(id) => {
						setValue("suggest_id", id, { shouldDirty: true });
						setSuggestOpen(false);
					}}
				/>
			)}
			{leftOpen && <LeftTodaySheet dish={item} onClose={() => setLeftOpen(false)} />}
			{usesOpen && <DishUsesSheet open onOpenChange={setUsesOpen} menuItemId={itemId} sharedIds={item?.shared_ids ?? []} />}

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
