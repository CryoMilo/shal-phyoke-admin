import { useMemo, useState } from "react";
import { Link2, Minus, Plus, Search, Trash2, X } from "lucide-react";
import { useDeleteShared, useMenuItems, useSaveShared } from "../../queries/menu";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Switch } from "../settings/parts";

const searchBox =
	"h-11 w-full rounded-field border border-base-300 bg-base-100 pl-10 pr-3 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-primary/25";
const step = "press grid size-11 flex-none place-items-center rounded-field bg-base-300 disabled:opacity-45";
const dishName = (d) => [d.name_burmese, d.name_english].filter(Boolean).join(" · ");

const SwitchRow = ({ title, sub, on, onChange }) => (
	<div className="flex min-h-[60px] items-center gap-3 border-t border-base-300 py-2">
		<span className="flex-1">
			<span className="block text-[15px]">{title}</span>
			<span className="block text-[13px] text-muted">{sub}</span>
		</span>
		<Switch on={on} label={title} onChange={onChange} />
	</div>
);

// One shared item: its names, the In stock switch, how it is counted, and the dishes that use it. item null: a new one.
const SharedItemSheet = ({ item, onClose }) => {
	const { items } = useMenuItems();
	const save = useSaveShared();
	const remove = useDeleteShared();
	const [burmese, setBurmese] = useState(item?.name_burmese ?? "");
	const [english, setEnglish] = useState(item?.name_english ?? "");
	const [inStock, setInStock] = useState(item?.in_stock ?? true);
	const [dishIds, setDishIds] = useState(item?.dish_ids ?? []);
	const [uses, setUses] = useState(item?.uses ?? {});
	const [counted, setCounted] = useState(!!item?.counted);
	const [refill, setRefill] = useState(!!item?.refill);
	// While it cooks nothing is left to show: blank, and only a typed number is sent.
	const startLeft = item?.left == null || item.state === "cooking" ? "" : String(item.left);
	const [left, setLeft] = useState(startLeft);
	const [adding, setAdding] = useState(false);
	const [search, setSearch] = useState("");
	const [confirmDelete, setConfirmDelete] = useState(false);

	const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
	const choices = useMemo(() => {
		const q = search.trim().toLowerCase();
		return items.filter(
			(i) => !i.is_combo && !dishIds.includes(i.id) && (!q || [i.name_burmese, i.name_english].some((n) => n?.toLowerCase().includes(q)))
		);
	}, [items, dishIds, search]);

	const run = async (write) => {
		try {
			await write();
		} catch {
			return; // the shared handler has shown the error; keep the sheet open
		}
		onClose();
	};
	const onSave = () =>
		run(() =>
			save.mutateAsync({
				id: item?.id,
				name_burmese: burmese,
				name_english: english,
				in_stock: inStock,
				counted,
				refill: counted && refill,
				dish_ids: dishIds,
				uses: Object.fromEntries(dishIds.map((d) => [d, uses[d] ?? 1])),
				...(counted && left !== startLeft && { stock_count: left === "" ? null : Number(left) }),
			})
		);
	const pick = (id) => {
		setDishIds((ids) => [...ids, id]);
		setAdding(false);
		setSearch("");
	};

	const footer = confirmDelete ? (
		<div className="flex w-full items-center gap-2">
			<span className="flex-1 text-sm text-muted">Delete it? Its dishes keep their own switch.</span>
			<Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
				Keep
			</Button>
			<Button variant="danger" size="sm" onClick={() => run(() => remove.mutateAsync(item.id))} loading={remove.isPending}>
				Confirm delete
			</Button>
		</div>
	) : (
		<div className="flex w-full items-center gap-3">
			{item && (
				<button type="button" onClick={() => setConfirmDelete(true)} className="press flex items-center gap-1.5 px-1 text-[15px] font-semibold text-error">
					<Trash2 className="size-4" aria-hidden />
					Delete
				</button>
			)}
			<Button className="flex-1" onClick={onSave} disabled={!burmese.trim()} loading={save.isPending}>
				Save
			</Button>
		</div>
	);

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={
				<span className="flex items-center gap-2">
					<Link2 className="size-5 text-muted" aria-hidden />
					{item?.name_burmese || "New shared item"}
				</span>
			}
			description={item ? `Shared item${item.in_stock ? "" : " · out"}` : "Something several dishes use"}
			footer={footer}>
			<Field label="Burmese name" value={burmese} onChange={(e) => setBurmese(e.target.value)} />
			<Field label="English name" value={english} onChange={(e) => setEnglish(e.target.value)} />

			<SwitchRow
				title="In stock"
				sub={inStock ? "Off takes the dishes below out" : `Off: the ${dishIds.length} ${dishIds.length === 1 ? "dish" : "dishes"} below are out`}
				on={inStock}
				onChange={setInStock}
			/>
			<SwitchRow title="Count this item" sub="Staff are asked how many are left" on={counted} onChange={setCounted} />
			{counted && (
				<>
					<SwitchRow title="Cooked again when it runs out" sub="At 0, asks “Cooking more?”. Off: sold out for the day" on={refill} onChange={setRefill} />
					<div className="flex min-h-[60px] items-center gap-3 border-t border-base-300 py-2">
						<div className="min-w-0 flex-1">
							<label htmlFor="left-today" className="block text-[15px]">
								Left today
							</label>
							<p id="left-today-hint" className="text-[13px] text-muted">
								Goes down with each sale. Clears at 7:00.
							</p>
						</div>
						<div className="flex items-center gap-2">
							<button type="button" aria-label="One less" disabled={!Number(left)} onClick={() => setLeft(String(Number(left) - 1))} className={step}>
								<Minus className="size-4" aria-hidden />
							</button>
							<input
								id="left-today"
								aria-describedby="left-today-hint"
								inputMode="numeric"
								placeholder="–"
								value={left}
								onChange={(e) => setLeft(e.target.value.replace(/\D/g, "").slice(0, 3))}
								className="h-11 w-[60px] rounded-field border-[1.5px] border-base-300 bg-base-100 text-center text-lg font-bold tabular-nums outline-none focus:border-primary"
							/>
							<button type="button" aria-label="One more" onClick={() => setLeft(String(Math.min(999, Number(left) + 1)))} className={step}>
								<Plus className="size-4" aria-hidden />
							</button>
						</div>
					</div>
				</>
			)}

			<div className="mt-4 mb-1.5 flex justify-between text-[13px]">
				<span className="font-medium">Used by</span>
				<span className="text-muted">
					{dishIds.length} {dishIds.length === 1 ? "dish" : "dishes"}
				</span>
			</div>
			{dishIds.length > 0 && (
				<ul className="rounded-xl bg-base-200/60 px-3">
					{dishIds.map((id) => {
						const d = byId[id];
						const name = d?.name_burmese ?? "Removed dish";
						return (
							<li key={id} className="flex min-h-11 items-center gap-2 border-t border-base-300/70 first:border-0">
								<span className="min-w-0 flex-1 truncate text-[14.5px]">{d ? dishName(d) : name}</span>
								<label className="flex items-center gap-1.5 text-[13px] text-muted">
									Uses
									<select
										aria-label={`Uses: ${name}`}
										value={uses[id] ?? 1}
										onChange={(e) => setUses((u) => ({ ...u, [id]: Number(e.target.value) }))}
										className="h-9 rounded-field border border-base-300 bg-base-100 px-2 text-[14.5px] text-base-content">
										{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
											<option key={n}>{n}</option>
										))}
									</select>
								</label>
								<button
									type="button"
									aria-label={`Remove ${name}`}
									onClick={() => setDishIds((ids) => ids.filter((x) => x !== id))}
									className="press grid size-9 place-items-center text-muted">
									<X className="size-4" aria-hidden />
								</button>
							</li>
						);
					})}
				</ul>
			)}

			{adding ? (
				<div className="mt-2">
					<div className="relative">
						<Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
						<input autoFocus className={searchBox} placeholder="Search dishes" value={search} onChange={(e) => setSearch(e.target.value)} />
					</div>
					<ul className="mt-1 max-h-64 overflow-y-auto">
						{choices.map((d) => (
							<li key={d.id}>
								<button type="button" onClick={() => pick(d.id)} className="press flex min-h-11 w-full items-center text-left text-[14.5px]">
									{dishName(d)}
								</button>
							</li>
						))}
						{choices.length === 0 && <li className="py-3 text-sm text-muted">No dishes match</li>}
					</ul>
				</div>
			) : (
				<button
					type="button"
					onClick={() => setAdding(true)}
					className="press mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-base-300 text-[14.5px] text-muted">
					<Plus className="size-4" aria-hidden />
					Add a dish
				</button>
			)}
		</Sheet>
	);
};

export default SharedItemSheet;
