import { useState } from "react";
import { Plus } from "lucide-react";
import { useSaveItem } from "../../queries/buying";
import { UNITS, unitIn } from "../../../supabase/functions/telegram/units.ts";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { amount, cleanNumber } from "./buyingLogic";
import { Line, NumberLine, Select, TextLine } from "./fields";
import { LowLine, card } from "./parts";
import { TapRow } from "./TapRow";
import { VendorFilter } from "./VendorFilter";

const UNIT_OPTIONS = Object.keys(UNITS).map((u) => [u, unitIn(u, "en", 1)]);
const KINDS = [
	["steps", "Buttons: ကုန်, 1/2, 1, 2"],
	["num", "Type a number"],
	["words", "ကုန် / နည်း / ရှိ"],
];
const NAMES = [
	["name_my", "Burmese name"],
	["name_en", "English name"],
	["name_th", "Thai name"],
];
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// The units in the list, or one typed by hand. value null: the same unit as it is counted in.
const UnitSelect = ({ label, value, onChange, first = [] }) => {
	const [own, setOwn] = useState(value != null && !(value in UNITS));
	return (
		<>
			<Select
				label={label}
				value={own ? "other" : (value ?? "same")}
				onChange={(v) => {
					setOwn(v === "other");
					onChange(v === "same" ? null : v === "other" ? "" : v);
				}}
				options={[...first, ...UNIT_OPTIONS, ["other", "Other"]]}
			/>
			{own && <TextLine label={`${label} name`} value={value} onChange={onChange} maxLength={20} />}
		</>
	);
};

const blank = (vendor, position) => ({
	name_my: "", name_en: "", name_th: "", vendor_id: vendor, employee_id: null, place: "", unit: "pack", buy_unit: null, pack_size: 1, kind: "steps", target: 1, usual_qty: 1, parts: null, emergency: false, position,
});

const ItemSheet = ({ item, places, vendors, people, onClose }) => {
	const [f, setF] = useState(() => ({ ...item, pack_size: String(item.pack_size), target: String(item.target), usual_qty: String(item.usual_qty), parts: (item.parts ?? []).join(", ") }));
	const save = useSaveItem();
	const set = (x) => setF((old) => ({ ...old, ...x }));
	const words = f.kind === "words";
	const packed = f.buy_unit != null;
	const parts = f.parts.split(",").map((p) => p.trim()).filter(Boolean);
	const row = {
		...f,
		...Object.fromEntries([...NAMES.map(([k]) => k), "place", "unit"].map((k) => [k, f[k].trim()])),
		buy_unit: packed ? f.buy_unit.trim() : null,
		pack_size: packed && !words ? Number(f.pack_size) : 1,
		target: Number(f.target),
		usual_qty: Math.round(Number(f.usual_qty)),
		parts: f.kind === "num" && parts.length ? parts : null,
	};
	const packOk = !packed || (row.buy_unit && row.pack_size > 0);
	const ok = NAMES.every(([k]) => row[k]) && row.unit && row.vendor_id && row.employee_id && packOk && (words ? row.usual_qty > 0 : row.target > 0) && (!row.parts || (parts.length > 1 && parts.length < 5));
	const unit = unitIn(row.unit || "unit", "en");
	const remove = () => window.confirm(`Delete ${item.name_my}? Old orders keep it.`) && save.mutate({ id: item.id, removed_at: new Date().toISOString() }, { onSuccess: onClose });

	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={f.name_my || "New item"}
			footer={
				<>
					{item.id && (
						<Button variant="danger" onClick={remove}>
							Delete
						</Button>
					)}
					<Button disabled={!ok} loading={save.isPending} onClick={() => save.mutate(row, { onSuccess: onClose })}>
						Save
					</Button>
				</>
			}>
			{NAMES.map(([k, label]) => (
				<TextLine key={k} label={label} value={f[k]} onChange={(v) => set({ [k]: v })} maxLength={80} />
			))}
			<Select label="Vendor" value={f.vendor_id} onChange={(v) => set({ vendor_id: v })} options={vendors.map((v) => [v.id, v.name])} />
			<Select label="Counted by" value={f.employee_id} onChange={(v) => set({ employee_id: v })} options={people.map((p) => [p.id, p.name])} />
			<UnitSelect label="Unit" value={f.unit} onChange={(v) => set({ unit: v })} />
			<Select label="How it's counted" value={f.kind} onChange={(v) => set({ kind: v })} options={KINDS} />
			{words ? (
				<NumberLine label="Buy each time" value={f.usual_qty} onChange={(v) => set({ usual_qty: v.replace(/\D/g, "").slice(0, 3) })} unit={unitIn(row.buy_unit || row.unit, "en")} />
			) : (
				<NumberLine label="Always keep" value={f.target} onChange={(v) => set({ target: cleanNumber(v) ?? "" })} unit={unit} />
			)}
			<UnitSelect
				label="Bought by"
				value={f.buy_unit}
				first={[["same", "The same unit"]]}
				onChange={(v) => set({ buy_unit: v, pack_size: "" })}
			/>
			{packed && !words && (
				<NumberLine label={`${capital(unit)} in 1 ${unitIn(row.buy_unit || "unit", "en", 1)}`} value={f.pack_size} onChange={(v) => set({ pack_size: cleanNumber(v) ?? "" })} unit={unit} />
			)}
			<TextLine label="Shelf" value={f.place} onChange={(v) => set({ place: v })} maxLength={40} list="buy-places" />
			<datalist id="buy-places">
				{places.map((p) => (
					<option key={p} value={p} />
				))}
			</datalist>
			{f.kind === "num" && <TextLine label="Counted apart" sub="Like raw, cooked" value={f.parts} onChange={(v) => set({ parts: v })} />}
			<Line label="Can buy in an emergency" sub="From Lotus, Grab or any app">
				<input type="checkbox" checked={f.emergency} onChange={() => set({ emergency: !f.emergency })} className="toggle toggle-primary flex-none" />
			</Line>
		</Sheet>
	);
};

const keepText = (i) => (i.kind === "words" ? `Buy ${amount(i.usual_qty, i.buy_unit ?? i.unit)}` : `Keep ${amount(i.target, i.unit)}`);

export const ItemsTab = ({ items, vendors, people, low = [] }) => {
	const [filter, setFilter] = useState("all");
	const [editing, setEditing] = useState(null);
	const vendorOf = Object.fromEntries(vendors.map((v) => [v.id, v.name]));
	const personOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
	// What the last count found below the amount to keep comes first.
	const leftOf = Object.fromEntries(low.map((l) => [l.item, l.left_parts]));
	const shown = items.filter((i) => filter === "all" || (filter === "low" ? leftOf[i.id] : i.vendor_id === filter)).sort((a, b) => Boolean(leftOf[b.id]) - Boolean(leftOf[a.id]));
	const lows = items.filter((i) => leftOf[i.id]).length;
	const last = Math.max(0, ...items.map((i) => i.position));
	return (
		<>
			<VendorFilter vendors={vendors} extra={lows || filter === "low" ? [{ id: "low", name: `Low, ${lows}` }] : []} value={filter} onChange={setFilter} />
			{shown.length > 0 && (
				<ul className={card}>
					{shown.map((i) => (
						<TapRow
							key={i.id}
							title={i.name_my}
							sub={leftOf[i.id] ? <LowLine line={{ ...i, left_parts: leftOf[i.id] }} /> : `${vendorOf[i.vendor_id] ?? "No vendor"}, ${personOf[i.employee_id] ?? "nobody yet"}`}
							right={leftOf[i.id] ? "" : keepText(i)}
							onClick={() => setEditing(i)}
						/>
					))}
				</ul>
			)}
			<Button variant="secondary" className="mt-4 w-full" onClick={() => setEditing(blank(["all", "low"].includes(filter) ? null : filter, last + 1))}>
				<Plus className="size-5" aria-hidden />
				Add item
			</Button>
			{editing && (
				<ItemSheet key={editing.id ?? "new"} item={editing} places={[...new Set(items.map((i) => i.place).filter(Boolean))]} vendors={vendors} people={people} onClose={() => setEditing(null)} />
			)}
		</>
	);
};
