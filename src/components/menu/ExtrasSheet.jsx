import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronUp, Search } from "lucide-react";
import { useAddExtra, useMenuExtras, useMenuItems, useRemoveExtra, useUpdateExtra } from "../../queries/menu";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field, MoneyInput } from "../ui/Field";

const summary = (e) => [`+${formatBaht(e.additional_price)}`, `up to ${e.max_quantity || 1}`, e.is_default && "Included"].filter(Boolean).join(" · ");
const searchBox =
	"h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-primary/25";

// Price, limit and "included" for one extra; the add view picks the extra first.
const ExtraFields = ({ values, onChange }) => (
	<>
		<MoneyInput
			label="Extra price"
			value={values.price}
			onChange={(e) => onChange({ price: e.target.value })}
			hint="0 if it's already in the dish's price"
		/>
		<Field
			label="Most per order"
			type="number"
			inputMode="numeric"
			min={1}
			max={10}
			value={values.max}
			onChange={(e) => onChange({ max: e.target.value })}
		/>
		<label className="flex cursor-pointer items-start gap-3 py-2">
			<input
				type="checkbox"
				className="checkbox checkbox-primary mt-0.5"
				checked={values.included}
				onChange={(e) => onChange({ included: e.target.checked })}
			/>
			<span>
				<span className="block text-[15px]">Included by default</span>
				<span className="block text-xs text-muted">POS adds it unless staff take it off</span>
			</span>
		</label>
	</>
);

const toUpdates = (v) => ({
	additional_price: Number(v.price) || 0,
	max_quantity: Math.min(10, Math.max(1, parseInt(v.max, 10) || 1)),
	is_default: v.included,
});

// A dish's extras and toppings in one sheet: the list, then Add or Edit in place (never a pop-up on a pop-up).
// Changes save at once, as before.
const ExtrasSheet = ({ open, onOpenChange, menuItemId }) => {
	const { items } = useMenuItems();
	const { data, isPending } = useMenuExtras(open ? menuItemId : null);
	const addExtra = useAddExtra();
	const updateExtra = useUpdateExtra();
	const removeExtra = useRemoveExtra();
	const [list, setList] = useState([]);
	const [view, setView] = useState(null); // null: list; { mode: "add" } or { mode: "edit", extra }
	const [values, setValues] = useState(null);
	const [pick, setPick] = useState(null);
	const [search, setSearch] = useState("");
	const [confirmRemove, setConfirmRemove] = useState(false);

	useEffect(() => setList(data ?? []), [data]);

	const choices = useMemo(() => {
		const q = search.trim().toLowerCase();
		return items.filter(
			(i) =>
				i.category === "Extra" &&
				i.id !== menuItemId &&
				!list.some((e) => e.extra_item_id === i.id) &&
				(!q || [i.name_burmese, i.name_english].some((n) => n?.toLowerCase().includes(q))),
		);
	}, [items, list, menuItemId, search]);

	const toList = () => {
		setView(null);
		setPick(null);
		setSearch("");
		setConfirmRemove(false);
	};
	const startAdd = () => {
		setValues({ price: "", max: "1", included: false });
		setView({ mode: "add" });
	};
	const startEdit = (extra) => {
		setValues({ price: String(extra.additional_price ?? 0), max: String(extra.max_quantity || 1), included: Boolean(extra.is_default) });
		setView({ mode: "edit", extra });
	};
	const choose = (item) => {
		setPick(item);
		setValues((v) => ({ ...v, price: String(Number(item.price) || 0) }));
	};
	const change = (patch) => setValues((v) => ({ ...v, ...patch }));

	const move = (index, by) => {
		const next = [...list];
		[next[index], next[index + by]] = [next[index + by], next[index]];
		setList(next);
		next.forEach((e, i) => e.sort_order !== i && updateExtra.mutate({ id: e.id, updates: { sort_order: i } }));
	};

	const run = async (write) => {
		try {
			await write();
		} catch {
			return; // the shared handler has shown the error; stay on the form
		}
		toList();
	};
	const add = () =>
		run(() => addExtra.mutateAsync({ menu_item_id: menuItemId, extra_item_id: pick.id, ...toUpdates(values), sort_order: list.length }));
	const save = () => run(() => updateExtra.mutateAsync({ id: view.extra.id, updates: toUpdates(values) }));
	const remove = () => run(() => removeExtra.mutateAsync(view.extra.id));

	const close = (o) => {
		if (!o) toList();
		onOpenChange(o);
	};

	const title = !view ? "Extras / toppings" : view.mode === "add" ? "Add extra" : view.extra.extra_item?.name_burmese;
	const footer = !view ? (
		<Button onClick={startAdd}>Add extra</Button>
	) : view.mode === "add" ? (
		<>
			<Button variant="secondary" onClick={toList}>
				Cancel
			</Button>
			<Button onClick={add} disabled={!pick} loading={addExtra.isPending}>
				Add
			</Button>
		</>
	) : (
		<Button onClick={save} loading={updateExtra.isPending}>
			Save
		</Button>
	);

	return (
		<Sheet open={open} onOpenChange={close} title={title} footer={footer}>
			{view && (
				<button type="button" onClick={toList} className="press -ml-1 mb-2 flex items-center text-[15px] text-muted">
					<ChevronLeft className="size-5" aria-hidden />
					Extras
				</button>
			)}

			{!view &&
				(isPending ? (
					<p className="py-6 text-center text-muted">Loading…</p>
				) : list.length === 0 ? (
					<p className="py-6 text-center text-muted">No extras yet. Add the toppings staff can pick for this dish.</p>
				) : (
					<ul className="pb-3">
						{list.map((e, i) => (
							<li key={e.id} className="flex items-center gap-2 border-b border-base-200 last:border-0">
								<span className="flex flex-col">
									<button
										type="button"
										aria-label={`Move ${e.extra_item?.name_burmese} up`}
										disabled={i === 0}
										onClick={() => move(i, -1)}
										className="press p-1 text-muted disabled:opacity-30"
									>
										<ChevronUp className="size-4" aria-hidden />
									</button>
									<button
										type="button"
										aria-label={`Move ${e.extra_item?.name_burmese} down`}
										disabled={i === list.length - 1}
										onClick={() => move(i, 1)}
										className="press p-1 text-muted disabled:opacity-30"
									>
										<ChevronDown className="size-4" aria-hidden />
									</button>
								</span>
								<button type="button" onClick={() => startEdit(e)} className="press min-w-0 flex-1 py-3 text-left">
									<span className="block truncate text-[15px] font-semibold">{e.extra_item?.name_burmese}</span>
									<span className="block truncate text-xs text-muted">{e.extra_item?.name_english}</span>
								</button>
								<span className="shrink-0 text-sm text-muted">{summary(e)}</span>
							</li>
						))}
					</ul>
				))}

			{view?.mode === "add" && (
				<div className="pb-3">
					<label className="relative mb-2 block">
						<span className="sr-only">Search extras</span>
						<Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
						<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search extras" className={searchBox} />
					</label>
					{choices.length === 0 ? (
						<p className="py-4 text-center text-sm text-muted">No Extra items left to add. Extras are menu items in the Extras category.</p>
					) : (
						<div className="mb-4 max-h-56 overflow-y-auto rounded-box ring-1 ring-inset ring-base-300">
							{choices.map((c) => (
								<button
									key={c.id}
									type="button"
									aria-pressed={pick?.id === c.id}
									onClick={() => choose(c)}
									className={`press flex w-full items-center justify-between gap-3 border-b border-base-200 px-3 py-2.5 text-left last:border-0 ${
										pick?.id === c.id ? "bg-primary/15" : ""
									}`}
								>
									<span className="min-w-0">
										<span className="block truncate text-[15px]">{c.name_burmese}</span>
										<span className="block truncate text-xs text-muted">{c.name_english}</span>
									</span>
									<span className="shrink-0 text-sm">{formatBaht(c.price)}</span>
								</button>
							))}
						</div>
					)}
					<ExtraFields values={values} onChange={change} />
				</div>
			)}

			{view?.mode === "edit" && (
				<div className="pb-3">
					<p className="mb-3 text-sm text-muted">{view.extra.extra_item?.name_english}</p>
					<ExtraFields values={values} onChange={change} />
					<div className="mt-2 flex items-center gap-2">
						{confirmRemove ? (
							<>
								<span className="text-sm text-muted">Take it off this dish?</span>
								<Button variant="danger" size="sm" onClick={remove} loading={removeExtra.isPending}>
									Confirm remove
								</Button>
								<Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>
									Keep
								</Button>
							</>
						) : (
							<Button variant="ghost" size="sm" className="text-error" onClick={() => setConfirmRemove(true)}>
								Remove
							</Button>
						)}
					</div>
				</div>
			)}
		</Sheet>
	);
};

export default ExtrasSheet;
