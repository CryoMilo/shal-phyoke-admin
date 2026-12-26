import { Fragment, useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useMenuItems } from "../../../queries/menu";
import { useQuickNotes, notesByIds } from "../../../queries/quickNotes";
import { useMediaQuery, DESKTOP } from "../../../hooks/useMediaQuery";
import { dishesTotal, stepSummary } from "../../../utils/comboLogic";
import { Field, MoneyInput } from "../../ui/Field";
import { ListRow } from "../../ui/ListRow";
import { Button } from "../../ui/Button";
import { Sheet } from "../../ui/Sheet";
import { useShellHeader } from "../../shell/useShellHeader";
import { useMenuItemEditor } from "../useMenuItemEditor";
import MenuTrail from "../MenuTrail";
import ItemActions from "../ItemActions";
import StockCheckCard from "../StockCheckCard";
import StepEditor from "./StepEditor";

const card = "rounded-box bg-base-100 p-4 shadow-card";
const nameOf = (i) => i?.name_burmese || i?.name_english || "Dish";
const sellable = (i) => Boolean(i?.is_active && !i.archived_at && !i.out_by?.length);

const Wire = () => <div className="mx-auto h-4 w-0.5 bg-base-300" aria-hidden />;
const AddHere = ({ onClick, label }) => (
	<>
		<Wire />
		<button
			type="button"
			aria-label={label}
			onClick={onClick}
			className="press mx-auto flex size-8 items-center justify-center rounded-full border-[1.5px] border-dashed border-muted bg-base-100 text-muted hover:border-base-content hover:text-base-content">
			<Plus className="size-4" aria-hidden />
		</button>
		<Wire />
	</>
);

// One step as a box in the flow: its kind, name, how many to pick and its dishes.
const StepNode = ({ step, byId, selected, onSelect }) => {
	const choice = step.options.length > 1;
	return (
		<button
			type="button"
			onClick={onSelect}
			aria-pressed={selected}
			className={`press block w-full rounded-box border-[1.5px] bg-base-100 p-3 text-left transition-colors ${
				selected ? "border-base-content ring-3 ring-primary" : "border-base-300 hover:border-primary"
			}`}>
			<span className="flex items-center gap-2">
				<span className="rounded-md bg-base-200 px-1.5 py-0.5 text-[11px]">{choice ? "Choice" : "Dish"}</span>
				<span className="truncate font-semibold">{step.label || "New step"}</span>
			</span>
			<span className="mt-0.5 block text-xs text-muted">{step.options.length ? stepSummary(step) : "No dishes yet"}</span>
			{choice && (
				<span className="mt-1.5 flex flex-wrap gap-1">
					{step.options.map((o) => (
						<span
							key={o.menu_item_id}
							className={`rounded-full border border-base-300 bg-base-200 px-2 py-0.5 text-xs ${sellable(byId[o.menu_item_id]) ? "" : "text-muted line-through"}`}>
							{o.quantity > 1 && `${o.quantity}× `}
							{nameOf(byId[o.menu_item_id] ?? o)}
							{Number(o.extra_price) > 0 && ` +฿${Number(o.extra_price)}`}
							{o.is_default && " · default"}
						</span>
					))}
				</span>
			)}
		</button>
	);
};

const newStep = () => ({ label: "", min_pick: 1, max_pick: 1, options: [] });

// The combo builder: the combo on top, its steps as connected boxes below; a box opens its settings
// (a sheet on phones, a card on the right on computers). Save writes the combo and its steps.
const ComboPage = () => {
	const { itemId, archived, title, save, saving } = useMenuItemEditor();
	const { register, watch, setValue, formState } = useFormContext();
	const errors = formState.errors;
	const desktop = useMediaQuery(DESKTOP);
	const navigate = useNavigate();
	const { items } = useMenuItems();
	const { notes } = useQuickNotes();
	const [selected, setSelected] = useState(null);
	useShellHeader({ backTo: "/regular-menu", backLabel: "Menu", title });

	const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
	const dishes = useMemo(() => items.filter((i) => !i.is_combo), [items]);
	const steps = watch("steps") ?? [];
	const price = Number(watch("price")) || 0;
	const total = dishesTotal({ price, combo_steps: steps }, byId);
	const noteNames = notesByIds(notes, watch("quick_note_ids") ?? []).map((n) => n.label);

	const setSteps = (next) => setValue("steps", next, { shouldDirty: true });
	const insertAt = (i) => {
		setSteps([...steps.slice(0, i), newStep(), ...steps.slice(i)]);
		setSelected(i);
	};
	const move = (i, by) => {
		const next = [...steps];
		[next[i], next[i + by]] = [next[i + by], next[i]];
		setSteps(next);
		setSelected(i + by);
	};
	const remove = (i) => {
		setSteps(steps.filter((_, j) => j !== i));
		setSelected(null);
	};

	const editor = selected != null && steps[selected] && (
		<StepEditor
			step={steps[selected]}
			index={selected}
			count={steps.length}
			dishes={dishes}
			byId={byId}
			onChange={(s) => setSteps(steps.map((x, j) => (j === selected ? s : x)))}
			onMove={(by) => move(selected, by)}
			onRemove={() => remove(selected)}
			onDone={() => setSelected(null)}
		/>
	);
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

			<fieldset disabled={archived} className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
				<div className="flex min-w-0 flex-col gap-4">
					<div className={card}>
						<Field label="Burmese name" error={errors.name_burmese?.message} {...register("name_burmese")} />
						<Field label="English name" error={errors.name_english?.message} {...register("name_english")} />
						<MoneyInput label="Price" className="mb-0 max-w-48" error={errors.price?.message} {...register("price", { valueAsNumber: true })} />
					</div>

					<section aria-label="Steps" className="rounded-box bg-base-200/60 p-4">
						<div className="rounded-box bg-primary p-3 text-primary-content">
							<p className="font-semibold">{watch("name_burmese") || "New combo"}</p>
							<p className="text-sm">
								฿{price}
								{total > 0 && ` · Dishes ฿${total}${total > price ? ` · saves ฿${total - price}` : ""}`}
							</p>
						</div>
						{steps.map((s, i) => (
							<Fragment key={s.id ?? `new-${i}`}>
								<AddHere label={`Add a step before ${s.label || "this step"}`} onClick={() => insertAt(i)} />
								<StepNode step={s} byId={byId} selected={selected === i} onSelect={() => setSelected(selected === i ? null : i)} />
							</Fragment>
						))}
						<AddHere label="Add a step" onClick={() => insertAt(steps.length)} />
						{steps.length === 0 && <p className="mt-1 text-center text-sm text-muted">Add the combo's first step</p>}
					</section>

					<div className={`${card} py-0`}>
						<ListRow
							title="Quick notes"
							subtitle={noteNames.length ? noteNames.join(", ") : "None"}
							onClick={() => navigate({ to: "/regular-menu/$itemId/quick-notes", params: { itemId } })}
						/>
					</div>
				</div>

				<div className="flex flex-col gap-4 lg:sticky lg:top-4">
					<label className={`${card} flex cursor-pointer items-center gap-3`}>
						<span className="flex-1">
							<span className="block font-semibold">Available</span>
							<span className="block text-sm text-muted">Off marks it sold out in POS</span>
						</span>
						<input type="checkbox" role="switch" className="toggle toggle-primary" {...register("is_active")} />
					</label>
					<StockCheckCard />
					{desktop && editor && (
						<div className={card}>
							<p className="mb-3 font-semibold">Edit step</p>
							{editor}
						</div>
					)}
				</div>
			</fieldset>

			<ItemActions />

			{!desktop && (
				<Sheet open={Boolean(editor)} onOpenChange={(o) => !o && setSelected(null)} title="Edit step">
					{editor}
				</Sheet>
			)}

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

export default ComboPage;
