import { useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { useSavePrice } from "../../queries/buying";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Aside, GRID, GRID_TWO, Soft, THREE, panel } from "./adminParts";
import { unitIn } from "../../../supabase/functions/telegram/units.ts";
import { amount, blankItem, leftText, matches } from "./buyingLogic";
import { PriceInput } from "./fields";
import { ItemForm } from "./ItemForm";
import { Chip, Low } from "./parts";

const COLS = "@3xl:grid @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] @3xl:items-center @3xl:gap-4";
const keepText = (i) => (i.kind === "words" ? `Buy ${amount(i.usual_qty, i.buy_unit ?? i.unit)}` : amount(i.target, i.unit));

const priceText = (i) => (i.price ? `${formatBaht(i.price)} / ${unitIn(i.buy_unit ?? i.unit, "en", 1)}` : "No price");

// A price typed straight into the list. Saves when you leave the box; Enter goes to the next one.
const PriceRow = ({ item }) => {
	const saved = item.price == null ? "" : String(Number(item.price));
	const [typed, setTyped] = useState(saved);
	const save = useSavePrice();
	const done = typed !== "" && Number(typed) === Number(saved);
	const store = () => Number(typed) > 0 && !done && save.mutate({ id: item.id, price: Number(typed) });
	const next = (e) => {
		if (e.key !== "Enter") return;
		const boxes = [...e.currentTarget.closest("ul").querySelectorAll("input")];
		(boxes[boxes.indexOf(e.currentTarget) + 1] ?? { focus: () => e.currentTarget.blur() }).focus();
	};
	return (
		<li className="flex min-h-[72px] items-center gap-3 border-b border-base-200 px-4 py-2 last:border-0 @lg:px-7">
			<span className="min-w-0 flex-1">
				<b className="block text-[17px] font-semibold leading-[1.7]">{item.name_my}</b>
				<span className="block text-sm text-muted">{item.name_en}</span>
			</span>
			{done && <Check className="size-5 flex-none text-success-content" aria-label="Saved" />}
			<span className="flex-none text-sm text-muted">{amount(1, item.buy_unit ?? item.unit)}</span>
			<PriceInput label={`Price of ${item.name_en}`} value={typed} onChange={setTyped} onBlur={store} onKeyDown={next} />
		</li>
	);
};

// Every item, and who counts it. low, counts: from the last count of each.
export const ItemsTab = ({ items, vendors, people, low, counts }) => {
	const desktop = useMediaQuery(DESKTOP);
	const three = useMediaQuery(THREE);
	const [filter, setFilter] = useState("all");
	const [q, setQ] = useState("");
	const [editing, setEditing] = useState(null); // an item, or a new one without an id
	const [pricing, setPricing] = useState([]); // the items that had no price when its list was opened, so a row stays once it has one

	const nameOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
	const lows = new Set(low.map((l) => l.item));
	const tests = { all: () => true, low: (i) => lows.has(i.id), nobody: (i) => !nameOf[i.employee_id], price: (i) => !i.price };
	const filters = [["all", "All"], ["low", "Low"], ["nobody", "Nobody counts"], ["price", "No price"], ...vendors.map((v) => [v.id, v.name])].map(([id, name]) => ({ id, name, n: items.filter(tests[id] ?? ((i) => i.vendor_id === id)).length }));
	const shown = items.filter((i) => (filter === "price" ? pricing.includes(i.id) : (tests[filter] ?? ((x) => x.vendor_id === filter))(i)) && matches({ my: i.name_my, en: i.name_en, th: i.name_th }, q));
	const add = () => setEditing(blankItem(tests[filter] ? null : filter, Math.max(0, ...items.map((i) => i.position)) + 1));
	const close = () => setEditing(null);
	const choose = (id) => {
		setFilter(id);
		if (id !== "price") return;
		setPricing(items.filter(tests.price).map((i) => i.id));
		close();
	};

	const search = (
		<label className="mb-3 flex h-12 items-center gap-2 rounded-field bg-base-100 px-3 shadow-card focus-within:ring-2 focus-within:ring-primary lg:mb-4">
			<Search className="size-5 flex-none text-muted" aria-hidden />
			<input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find an item" placeholder="Find an item" className="w-full min-w-0 bg-transparent text-base outline-none" />
		</label>
	);
	const itemForm = editing && <ItemForm key={editing.id ?? "new"} item={editing} places={[...new Set(items.map((i) => i.place).filter(Boolean))]} vendors={vendors} people={people} onClose={close} />;

	const row = (i) => {
		const last = counts[i.id] && leftText({ ...i, left_parts: counts[i.id] }).replace(" left", "");
		const person = nameOf[i.employee_id] ?? "Nobody";
		const alarm = nameOf[i.employee_id] ? "" : "font-semibold text-error";
		return (
			<li
				key={i.id}
				className={`flex items-center border-b border-base-200 px-4 last:border-0 @lg:px-7 ${editing?.id === i.id ? "bg-base-200" : ""}`}>
				<button type="button" onClick={() => setEditing(i)} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-2 text-left">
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
						<span className={`hidden text-[15px] tabular-nums @3xl:block ${i.price ? "" : "text-muted"}`}>{priceText(i)}</span>
						<span className="hidden text-[15px] text-muted @3xl:block">{i.place}</span>
						<span className={`hidden text-[15px] @3xl:block ${alarm}`}>{person}</span>
					</span>
					<span className="flex-none text-right text-sm leading-relaxed @3xl:hidden">
						<span className={`block ${alarm}`}>{person}</span>
						<span className="block tabular-nums text-muted">{priceText(i)}</span>
						<span className="block text-muted">{lows.has(i.id) ? <Low /> : `${i.kind === "words" ? "" : "Keep "}${keepText(i)}`}</span>
					</span>
				</button>
			</li>
		);
	};

	return (
		<div className={editing ? GRID : GRID_TWO}>
			{desktop && (
				<nav aria-label="Show" className="sticky top-6 space-y-1">
					{search}
					{filters.map(({ id, name, n }, k) => (
						<button
							key={id}
							type="button"
							aria-pressed={filter === id}
							onClick={() => choose(id)}
							className={`press flex h-12 w-full items-center justify-between gap-3 rounded-box px-3 text-left text-base ${k === 4 ? "!mt-5" : ""} ${filter === id ? "bg-base-100 font-semibold shadow-card" : "hover:bg-base-300/50"}`}>
							<span className="truncate">{name}</span>
							<span className={`text-[15px] tabular-nums ${n && ["low", "nobody", "price"].includes(id) ? "font-semibold text-error" : "font-normal text-muted"}`}>{n}</span>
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
								<Chip key={id} on={filter === id} onClick={() => choose(id)} className={`!h-11 flex-none whitespace-nowrap px-4 !text-[15px] ${filter === id ? "" : "!bg-base-100"}`}>
									{name} {n}
								</Chip>
							))}
						</div>
					</>
				)}
				<section className={`${panel} @container`}>
					<div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-5 @lg:px-7">
						<h2 className="mr-auto text-2xl font-semibold leading-tight">{filters.find((x) => x.id === filter)?.name}</h2>
						<Soft onClick={add}>
							<Plus className="size-5" aria-hidden />
							Add item
						</Soft>
					</div>
					{filter === "price" && <p className="px-4 pb-4 text-[15px] text-muted @lg:px-7">Type one and press Enter for the next. Each price saves by itself.</p>}
					<div className={`hidden px-7 pb-2 text-sm text-muted ${filter === "price" ? "" : "@3xl:flex"}`} aria-hidden>
						<div className={`flex-1 ${COLS}`}>
							{["Item", "Last count", "Keep", "Price", "Shelf", "Counted by"].map((x) => (
								<span key={x}>{x}</span>
							))}
						</div>
					</div>
					<ul aria-label="Items" className="border-t border-base-200">
						{filter === "price" ? shown.map((i) => <PriceRow key={i.id} item={i} />) : shown.map(row)}
						{!shown.length && <li className="px-7 py-12 text-center text-base">{q.trim() ? "No item has this name" : "No items here"}</li>}
					</ul>
				</section>
			</div>
			{three && editing && (
				<Aside aria-label="Item">
					<div className="mb-5 flex items-start justify-between gap-3">
						<h3 className="text-lg font-semibold leading-[1.7]">{editing.name_my || "New item"}</h3>
						<button type="button" aria-label="Close" onClick={close} className="press -mr-2 -mt-1 grid size-11 flex-none place-items-center rounded-field hover:bg-base-200">
							<X className="size-5" aria-hidden />
						</button>
					</div>
					{itemForm}
				</Aside>
			)}
			{!three && (
				<Sheet open={Boolean(editing)} onOpenChange={(o) => !o && close()} title={editing?.name_my || "New item"}>
					<div className="pb-5">{itemForm}</div>
				</Sheet>
			)}
		</div>
	);
};
