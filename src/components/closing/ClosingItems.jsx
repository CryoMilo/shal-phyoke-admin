import { useRef, useState } from "react";
import { Check, ChevronRight, Plus } from "lucide-react";
import { useClosingItems, useSaveClosingItems } from "../../queries/closing";
import { useMenu } from "../../queries/menu";
import { askFirst } from "../../utils/askFirst";
import { moveItem } from "../settings/appHome";
import { SortRows } from "../settings/SortRows";
import { TopBarAction } from "../shell/TopBarAction";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Field } from "../ui/Field";
import { PickerSheet } from "../ui/PickerSheet";
import { Sheet } from "../ui/Sheet";
import { SkeletonRows } from "../ui/Skeleton";
import { stockChoices } from "./closingLogic";

const NONE = { kind: null, id: null, name: "None" };
const same = (a, b) => (a.id ?? null) === (b.id ?? null) && (a.kind ?? null) === (b.kind ?? null);

const ItemSheet = ({ item, choices, saving, onSave, onRemove, onClose }) => {
	const [name, setName] = useState(item.name ?? "");
	const [unit, setUnit] = useState(item.unit ?? "");
	const [link, setLink] = useState({ kind: item.stock_kind ?? null, id: item.stock_id ?? null });
	const [picking, setPicking] = useState(false);
	const anchor = useRef(null);
	const options = [NONE, ...choices];
	const save = () => onSave({ name: name.trim(), unit: unit.trim(), stock_kind: link.kind, stock_id: link.id });
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={item.id ? "Edit item" : "Add item"}
			footer={
				<>
					<Button variant="danger" disabled={saving} onClick={item.id ? onRemove : onClose}>
						{item.id ? "Remove" : "Cancel"}
					</Button>
					<Button loading={saving} disabled={!name.trim()} onClick={save}>
						Save
					</Button>
				</>
			}>
			<Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" />
			<Field label="Unit (optional)" value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={12} placeholder="kg, pot, pack" autoComplete="off" />
			<Field label="App number from" hint="Only items counted in stock check can show a number.">
				<button
					ref={anchor}
					type="button"
					aria-haspopup="dialog"
					onClick={() => setPicking(true)}
					className="press flex h-12 w-full items-center justify-between rounded-field border border-base-300 px-3 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-primary">
					<span className={`truncate ${link.id ? "" : "text-muted"}`}>{options.find((o) => same(o, link))?.name ?? "No longer counted"}</span>
					<ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
				</button>
			</Field>
			<PickerSheet open={picking} onClose={() => setPicking(false)} title="App number from" anchorRef={anchor}>
				<div className="max-h-[50dvh] overflow-y-auto overscroll-contain">
					{options.map((o) => (
						<button
							key={`${o.kind}-${o.id}`}
							type="button"
							aria-pressed={same(o, link)}
							onClick={() => {
								setLink(o);
								setPicking(false);
							}}
							className="press flex min-h-12 w-full items-center justify-between gap-3 border-t border-base-200 text-left text-base first:border-0">
							{o.name}
							{same(o, link) && <Check className="size-5 shrink-0" aria-hidden />}
						</button>
					))}
				</div>
			</PickerSheet>
		</Sheet>
	);
};

// Admins: the lines staff fill in. Drag to reorder, tap to edit.
const ClosingItems = ({ tabs }) => {
	const { data, error, refetch } = useClosingItems();
	const choices = stockChoices(useMenu().data ?? {});
	const save = useSaveClosingItems();
	const [editing, setEditing] = useState(null); // an item, or {} for a new one
	const items = (data ?? []).filter((i) => !i.removed_at);
	const fromOf = (i) => i.stock_id && (choices.find((c) => same(c, { kind: i.stock_kind, id: i.stock_id }))?.name ?? "an item no longer counted");

	const put = (rows) => save.mutateAsync(rows).then(() => setEditing(null)).catch(() => {}); // the shared toast says what failed
	const onSave = (fields) => put([editing.id ? { ...editing, ...fields } : { ...fields, position: Math.max(0, ...(data ?? []).map((i) => i.position)) + 1 }]);
	const onRemove = async () => {
		if (await askFirst({ title: `Remove ${editing.name}?`, message: "Old reports keep it.", action: "Remove item" })) put([{ ...editing, removed_at: new Date().toISOString() }]);
	};
	const onMove = (from, to) => save.mutate(moveItem(items, from, to).map((i, n) => ({ ...i, position: n + 1 })));

	const add = (
		<button type="button" aria-label="Add item" disabled={!data} onClick={() => setEditing({})} className="press grid size-11 place-items-center rounded-field bg-primary text-primary-content outline-none focus-visible:ring-2 focus-visible:ring-base-content">
			<Plus className="size-6" aria-hidden />
		</button>
	);
	return (
		<>
			<div className="mb-4 flex items-center justify-between">
				<div className="w-full lg:w-64">{tabs}</div>
				<TopBarAction>{add}</TopBarAction>
			</div>
			{error && !data ? (
				<ErrorState title="Couldn't load the items" onRetry={refetch} />
			) : (
				<div className="mx-auto max-w-xl overflow-hidden rounded-box bg-base-100 shadow-card">
					{!data && <SkeletonRows count={8} className="px-4" />}
					{data && items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">No items yet. Add the first one with the plus button.</p>}
					<SortRows items={items} keyOf={(i) => i.id} label={(i) => i.name} onMove={onMove} rowClass="min-h-[58px] gap-1 pl-1 pr-3">
						{(i) => (
							<button type="button" onClick={() => setEditing(i)} className="flex min-w-0 flex-1 items-center self-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
								<span className="min-w-0 flex-1 py-1.5">
									<span className="block text-base font-semibold leading-[1.7]">{i.name}</span>
									{i.stock_id && <span className="block truncate text-[13px] text-muted">App number from {fromOf(i)}</span>}
								</span>
								{i.unit && <span className="px-2 text-sm text-muted">{i.unit}</span>}
								<ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
							</button>
						)}
					</SortRows>
				</div>
			)}
			{editing && <ItemSheet key={editing.id ?? "new"} item={editing} choices={choices} saving={save.isPending} onSave={onSave} onRemove={onRemove} onClose={() => setEditing(null)} />}
		</>
	);
};

export default ClosingItems;
