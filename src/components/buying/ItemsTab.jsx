import { useState } from "react";
import { GripVertical, Plus, Search, X } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { useAssignItems } from "../../queries/buying";
import { initials } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { Aside, BottomBar, GRID, Soft, THREE, panel } from "./adminParts";
import { amount, blankItem, leftText, matches, plural, shareEvenly } from "./buyingLogic";
import { ItemForm } from "./ItemForm";
import { Chip, Low, Tick } from "./parts";
import { PeopleTicks } from "./PeopleTicks";

const COLS = "@3xl:grid @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.35fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)] @3xl:items-center @3xl:gap-4";
const keepText = (i) => (i.kind === "words" ? `Buy ${amount(i.usual_qty, i.buy_unit ?? i.unit)}` : amount(i.target, i.unit));

// It replaces who counts everything shown, so it asks first. People who already count start ticked.
const ShareSheet = ({ items, people, onShare, onClose }) => {
	const counting = people.filter((p) => items.some((i) => i.employee_id === p.id));
	const [chosen, setChosen] = useState((counting.length ? counting : people).map((p) => p.id));
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Who counts?"
			description={`${plural(items.length)} will be shared out again`}
			footer={
				<>
					<Button variant="danger" onClick={onClose}>
						Cancel
					</Button>
					<Button disabled={!chosen.length || !items.length} onClick={() => onShare(shareEvenly(items, chosen))}>
						Share {plural(items.length)}
					</Button>
				</>
			}>
			<PeopleTicks people={people} chosen={chosen} onChange={setChosen} />
		</Sheet>
	);
};

// Who counts: click a person to give them the ticked items, or drop items on them.
const People = ({ items, people, ticked, desktop, onGive, onShare }) => {
	const [over, setOver] = useState(null);
	const onDrop = (e, person) => {
		e.preventDefault();
		setOver(null);
		let ids = [];
		try {
			ids = JSON.parse(e.dataTransfer.getData("text/plain"));
		} catch {
			// Something else was dropped here, like a file or a piece of text.
		}
		onGive(person, Array.isArray(ids) ? ids.filter((id) => items.some((i) => i.id === id)) : []);
	};
	return (
		<div>
			{desktop && (
				<>
					<div className="mb-3 flex items-center justify-between gap-3">
						<h3 className="text-lg font-semibold">{ticked.length ? `Give ${plural(ticked.length)} to` : "Who counts"}</h3>
						{!ticked.length && <Soft onClick={onShare}>Share evenly</Soft>}
					</div>
					<p className="mb-3 text-[15px] leading-relaxed text-muted">{ticked.length ? "Click a person, or drag the items onto them." : "Drag an item onto a person. Tick several to move them together."}</p>
				</>
			)}
			<ul className="space-y-1">
				{people.map((p) => (
					<li key={p.id}>
						<button
							type="button"
							data-person={p.id}
							onClick={() => onGive(p.id, ticked)}
							onDragOver={(e) => {
								e.preventDefault();
								setOver(p.id);
							}}
							onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null)}
							onDrop={(e) => onDrop(e, p.id)}
							className={`press flex min-h-14 w-full items-center gap-3 rounded-field px-3 text-left transition-colors ${over === p.id ? "bg-primary/30" : ticked.length ? "bg-primary/15 hover:bg-primary/30" : "hover:bg-base-200"}`}>
							<span aria-hidden className="grid size-9 flex-none place-items-center rounded-full bg-base-300/70 text-sm font-semibold">
								{initials(p.name)}
							</span>
							<b className="min-w-0 flex-1 text-base font-semibold">{p.name}</b>
							<span className="text-[15px] tabular-nums text-muted">{plural(items.filter((i) => i.employee_id === p.id).length)}</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
};

// Every item, and who counts it. low, counts: from the last count of each.
export const ItemsTab = ({ items, vendors, people, low, counts }) => {
	const desktop = useMediaQuery(DESKTOP);
	const three = useMediaQuery(THREE);
	const assign = useAssignItems();
	const [filter, setFilter] = useState("all");
	const [q, setQ] = useState("");
	const [picked, setPicked] = useState([]);
	const [editing, setEditing] = useState(null); // an item, or a new one without an id
	const [sheet, setSheet] = useState(null);

	const nameOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
	const lows = new Set(low.map((l) => l.item));
	const tests = { all: () => true, low: (i) => lows.has(i.id), nobody: (i) => !nameOf[i.employee_id] };
	const filters = [["all", "All"], ["low", "Low"], ["nobody", "Nobody counts"], ...vendors.map((v) => [v.id, v.name])].map(([id, name]) => ({ id, name, n: items.filter(tests[id] ?? ((i) => i.vendor_id === id)).length }));
	const shown = items.filter((i) => (tests[filter] ?? ((x) => x.vendor_id === filter))(i) && matches({ my: i.name_my, en: i.name_en, th: i.name_th }, q));
	const ticked = picked.filter((id) => shown.some((i) => i.id === id)); // never moves an item the filter hides
	const form = !ticked.length && editing;

	const give = (person, ids) => {
		setSheet(null);
		if (!ids.length) return;
		assign.mutate(Object.fromEntries(ids.map((id) => [id, person])));
		setPicked([]);
	};
	const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
	const open = (item) => {
		setPicked([]);
		setEditing(item);
	};
	const add = () => open(blankItem(tests[filter] ? null : filter, Math.max(0, ...items.map((i) => i.position)) + 1));
	const close = () => setEditing(null);

	const search = (
		<label className="mb-3 flex h-12 items-center gap-2 rounded-field bg-base-100 px-3 shadow-card focus-within:ring-2 focus-within:ring-primary lg:mb-4">
			<Search className="size-5 flex-none text-muted" aria-hidden />
			<input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find an item" placeholder="Find an item" className="w-full min-w-0 bg-transparent text-base outline-none" />
		</label>
	);
	const persons = <People items={items} people={people} ticked={ticked} desktop={three} onGive={give} onShare={() => setSheet("share")} />;
	const itemForm = form && <ItemForm key={form.id ?? "new"} item={form} places={[...new Set(items.map((i) => i.place).filter(Boolean))]} vendors={vendors} people={people} onClose={close} />;

	const row = (i) => {
		const on = ticked.includes(i.id);
		const last = counts[i.id] && leftText({ ...i, left_parts: counts[i.id] }).replace(" left", "");
		const person = nameOf[i.employee_id] ?? "Nobody";
		const alarm = nameOf[i.employee_id] ? "" : "font-semibold text-error";
		return (
			<li
				key={i.id}
				draggable={desktop}
				onDragStart={(e) => {
					e.dataTransfer.effectAllowed = "move";
					e.dataTransfer.setData("text/plain", JSON.stringify(on ? ticked : [i.id]));
				}}
				className={`flex items-center border-b border-base-200 pl-2 pr-4 last:border-0 @lg:pl-4 @lg:pr-7 ${on ? "bg-primary/15" : form?.id === i.id ? "bg-base-200" : ""}`}>
				<GripVertical className="hidden size-5 flex-none cursor-grab text-muted @3xl:block" aria-hidden />
				<button type="button" role="checkbox" aria-checked={on} aria-label={`Choose ${i.name_my}`} onClick={() => toggle(i.id)} className="press grid size-12 flex-none place-items-center">
					<Tick on={on} />
				</button>
				<button type="button" onClick={() => open(i)} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-2 pl-1 text-left">
					<span className={`min-w-0 flex-1 ${COLS}`}>
						<span className="block min-w-0">
							<b className="block text-[17px] font-semibold leading-[1.7]">{i.name_my}</b>
							<span className="block text-sm text-muted">{i.name_en}</span>
						</span>
						<span className="hidden text-[15px] @3xl:block">
							{last ? (
								<span className="flex flex-wrap items-center gap-x-2">
									{last}
									{lows.has(i.id) && <Low />}
								</span>
							) : (
								<span className="text-muted">Not counted</span>
							)}
						</span>
						<span className="hidden text-[15px] tabular-nums @3xl:block">{keepText(i)}</span>
						<span className="hidden text-[15px] text-muted @3xl:block">{i.place}</span>
						<span className={`hidden text-[15px] @3xl:block ${alarm}`}>{person}</span>
					</span>
					<span className="flex-none text-right text-sm leading-relaxed @3xl:hidden">
						<span className={`block ${alarm}`}>{person}</span>
						<span className="block text-muted">{lows.has(i.id) ? <Low /> : `${i.kind === "words" ? "" : "Keep "}${keepText(i)}`}</span>
					</span>
				</button>
			</li>
		);
	};

	return (
		<div className={GRID}>
			{desktop && (
				<nav aria-label="Show" className="sticky top-6 space-y-1">
					{search}
					{filters.map(({ id, name, n }, k) => (
						<button
							key={id}
							type="button"
							aria-pressed={filter === id}
							onClick={() => setFilter(id)}
							className={`press flex h-12 w-full items-center justify-between gap-3 rounded-box px-3 text-left text-base ${k === 3 ? "!mt-5" : ""} ${filter === id ? "bg-base-100 font-semibold shadow-card" : "hover:bg-base-300/50"}`}>
							<span className="truncate">{name}</span>
							<span className={`text-[15px] tabular-nums ${n && (id === "low" || id === "nobody") ? "font-semibold text-error" : "font-normal text-muted"}`}>{n}</span>
						</button>
					))}
				</nav>
			)}
			<div className="min-w-0">
				{!desktop && (
					<>
						{search}
						<div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
							{filters.map(({ id, name, n }) => (
								<Chip key={id} on={filter === id} onClick={() => setFilter(id)} className={`!h-11 flex-none whitespace-nowrap px-4 !text-[15px] ${filter === id ? "" : "!bg-base-100"}`}>
									{name} {n}
								</Chip>
							))}
						</div>
					</>
				)}
				<section className={`${panel} @container`}>
					<div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-5 @lg:px-7">
						<h2 className="mr-auto text-2xl font-semibold leading-tight">{filters.find((x) => x.id === filter)?.name}</h2>
						{!three && <Soft onClick={() => setSheet("share")}>Share evenly</Soft>}
						<Soft onClick={add}>
							<Plus className="size-5" aria-hidden />
							Add item
						</Soft>
					</div>
					<div className="hidden px-7 pb-2 text-sm text-muted @3xl:flex" aria-hidden>
						<span className="w-[60px]" />
						<div className={`flex-1 ${COLS}`}>
							{["Item", "Last count", "Keep", "Shelf", "Counted by"].map((x) => (
								<span key={x}>{x}</span>
							))}
						</div>
					</div>
					<ul className="border-t border-base-200">
						{shown.map(row)}
						{!shown.length && <li className="px-7 py-12 text-center text-base">{q.trim() ? "No item has this name" : "No items here"}</li>}
					</ul>
				</section>
			</div>
			{three && (
				<Aside aria-label={form ? "Item" : "Who counts"}>
					{form ? (
						<>
							<div className="mb-5 flex items-start justify-between gap-3">
								<h3 className="text-lg font-semibold leading-[1.7]">{form.name_my || "New item"}</h3>
								<button type="button" aria-label="Close" onClick={close} className="press -mr-2 -mt-1 grid size-11 flex-none place-items-center rounded-field hover:bg-base-200">
									<X className="size-5" aria-hidden />
								</button>
							</div>
							{itemForm}
						</>
					) : (
						persons
					)}
				</Aside>
			)}
			{!three && (
				<>
					{ticked.length > 0 && (
						<BottomBar>
							<Button onClick={() => setSheet("give")}>Give {plural(ticked.length)} to</Button>
						</BottomBar>
					)}
					<Sheet open={Boolean(form)} onOpenChange={(o) => !o && close()} title={form?.name_my || "New item"}>
						<div className="pb-5">{itemForm}</div>
					</Sheet>
					<Sheet open={sheet === "give" && ticked.length > 0} onOpenChange={(o) => !o && setSheet(null)} title={`Give ${plural(ticked.length)} to`}>
						<div className="pb-5">{persons}</div>
					</Sheet>
				</>
			)}
			{sheet === "share" && (
				<ShareSheet
					items={shown}
					people={people}
					onClose={() => setSheet(null)}
					onShare={(map) => {
						setSheet(null);
						setPicked([]);
						assign.mutate(map);
					}}
				/>
			)}
		</div>
	);
};
