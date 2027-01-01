import { useState } from "react";
import { useBuyItems, useSaveUnit, useUnits } from "../../queries/buying";
import { askFirst } from "../../utils/askFirst";
import { Group, SettingsPage } from "../../components/settings/parts";
import { Line, TextLine } from "../../components/buying/fields";
import { plural } from "../../components/buying/buyingLogic";
import { unitId } from "../../components/buying/units";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { SkeletonRows } from "../../components/ui/Skeleton";

// One unit, or a new one without an id. used: how many items have it.
const UnitForm = ({ unit, units, used, onClose }) => {
	const [f, setF] = useState(unit);
	const save = useSaveUnit();
	const set = (k) => (v) => setF({ ...f, [k]: v });
	const names = { my: f.my.trim(), en: f.en.trim(), th: f.th.trim() };
	const twice = units.some((u) => !u.removed_at && u.id !== unit.id && u.en.toLowerCase() === names.en.toLowerCase());
	const onSave = () =>
		save.mutate(unit.id ? { id: unit.id, ...names } : { add: true, id: unitId(names.en, units.map((u) => u.id)), ...names, collection: unit.collection }, { onSuccess: onClose });
	const onDelete = async () => {
		if (await askFirst({ title: `Delete ${unit.en}?`, message: "No item uses it.", action: "Delete" })) save.mutate({ id: unit.id, removed_at: new Date().toISOString() }, { onSuccess: onClose });
	};
	return (
		<div className="border-t border-base-200 p-4 first:border-0">
			<TextLine label="Burmese" value={f.my} onChange={set("my")} maxLength={20} />
			<TextLine label="English" value={f.en} onChange={set("en")} maxLength={20} />
			<TextLine label="Thai" sub="For messages to vendors" value={f.th} onChange={set("th")} maxLength={20} />
			{twice && <p className="mt-3 text-sm text-error-content">{names.en} is already on the list.</p>}
			{unit.id && used > 0 && (
				<p className="mt-3 rounded-field bg-base-200 px-3.5 py-3 text-sm">
					{plural(used)} {used === 1 ? "uses" : "use"} it, so it can&apos;t be deleted. A new name shows on {used === 1 ? "it" : "all of them"}.
				</p>
			)}
			{unit.id && !used && (
				<button type="button" onClick={onDelete} className="press mt-1 min-h-11 text-error-content underline underline-offset-4">
					Delete {unit.en}
				</button>
			)}
			<div className="mt-4 flex gap-2 [&>*]:flex-1">
				<Button variant="danger" onClick={onClose}>
					Cancel
				</Button>
				<Button disabled={!names.my || !names.en || twice} loading={save.isPending} onClick={onSave}>
					Save
				</Button>
			</div>
		</div>
	);
};

// Settings > Units (approved mockup, 2027-01-01-units): the words for what is counted and bought.
const UnitsPage = () => {
	const [open, setOpen] = useState(null); // a unit's id, or "unit" / "collection" for a new one
	const queries = [useUnits(), useBuyItems()];
	const [units, items] = queries.map((q) => q.data);
	const close = () => setOpen(null);
	const usedBy = (id) => items.filter((i) => i.unit === id || i.buy_unit === id).length;
	const list = (collection, title, sub) => {
		const adding = collection ? " collection" : " unit"; // never an id: those are trimmed
		const shown = units.filter((u) => u.collection === collection && !u.removed_at);
		return (
			<Group
				title={title}
				sub={sub}
				action={
					<Button variant="secondary" className="!h-11 flex-none !bg-base-100 px-4 shadow-card" onClick={() => setOpen(adding)}>
						Add{adding}
					</Button>
				}>
				{shown.map((u) =>
					open === u.id ? (
						<UnitForm key={u.id} unit={u} units={units} used={usedBy(u.id)} onClose={close} />
					) : (
						<button key={u.id} type="button" onClick={() => setOpen(u.id)} className="press flex min-h-[68px] w-full items-center gap-4 border-t border-base-200 px-4 py-2 text-left first:border-0">
							<b className="min-w-[84px] text-[17px] font-semibold leading-[1.8]">{u.my}</b>
							<span className="min-w-0 flex-1 text-[15px] text-muted">{u.en}</span>
							<span className="flex-none text-sm tabular-nums text-muted">{usedBy(u.id) ? plural(usedBy(u.id)) : "Not used"}</span>
						</button>
					),
				)}
				{open === adding && <UnitForm key={adding} unit={{ my: "", en: "", th: "", collection }} units={units} used={0} onClose={close} />}
				{!shown.length && open !== adding && <p className="px-4 py-5 text-[15px] text-muted">None yet</p>}
			</Group>
		);
	};
	return (
		<SettingsPage title="Units">
			{units && items ? (
				<div data-grey className="space-y-7 pt-4">
					{list(false, "Units")}
					{list(true, "Collections", "Many of one unit, bought together. Each item has its own number.")}
				</div>
			) : queries.some((q) => q.error) ? (
				<ErrorState title="Couldn't load this page" onRetry={() => queries.forEach((q) => q.refetch())} />
			) : (
				<SkeletonRows count={6} className="rounded-xl bg-base-100 px-4 shadow-card" />
			)}
		</SettingsPage>
	);
};

export default UnitsPage;
