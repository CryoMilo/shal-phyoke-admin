import { useState } from "react";
import { useSaveItem } from "../../queries/buying";
import { askFirst } from "../../utils/askFirst";
import { UNITS, unitIn } from "../../../supabase/functions/telegram/units.ts";
import { Button } from "../ui/Button";
import { SectionHead } from "./adminParts";
import { amount, cleanNumber } from "./buyingLogic";
import { Line, NumberLine, PriceInput, Select, TextLine } from "./fields";

const UNIT_OPTIONS = Object.keys(UNITS).map((u) => [u, unitIn(u, "en", 1)]);
const KINDS = [
	["steps", "Buttons: ကုန်, 1/2, 1, 2"],
	["num", "Type a number"],
	["words", "ကုန် / နည်း / ရှိ"],
];
const NAMES = [
	["name_my", "Burmese"],
	["name_en", "English"],
	["name_th", "Thai"],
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

// One item: what it is called, how it is counted and how it is bought. A price is for one unit, so a new unit needs a new price.
export const ItemForm = ({ item, places, vendors, people, onClose }) => {
	const [f, setF] = useState(() => ({ ...item, pack_size: String(item.pack_size), target: String(item.target), usual_qty: String(item.usual_qty), price: item.price == null ? "" : String(item.price), parts: (item.parts ?? []).join(", ") }));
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
		price: f.price === "" ? null : Number(f.price),
		parts: f.kind === "num" && parts.length ? parts : null,
	};
	const packOk = !packed || (row.buy_unit && row.pack_size > 0);
	const ok = NAMES.every(([k]) => row[k]) && row.unit && row.vendor_id && row.employee_id && packOk && (row.price == null || row.price > 0) && (words ? row.usual_qty > 0 : row.target > 0) && (!row.parts || (parts.length > 1 && parts.length < 5));
	const unit = unitIn(row.unit || "unit", "en");
	const remove = async () => {
		if (await askFirst({ title: `Delete ${item.name_my}?`, message: "Old orders keep it.", action: "Delete item" })) save.mutate({ id: item.id, removed_at: new Date().toISOString() }, { onSuccess: onClose });
	};

	return (
		<div className="space-y-6">
			<section>
				<SectionHead>Names</SectionHead>
				{NAMES.map(([k, label]) => (
					<TextLine key={k} label={label} value={f[k]} onChange={(v) => set({ [k]: v })} maxLength={80} />
				))}
			</section>
			<section>
				<SectionHead>Counting</SectionHead>
				<Select label="Counted by" value={f.employee_id} onChange={(v) => set({ employee_id: v })} options={people.map((p) => [p.id, p.name])} />
				<TextLine label="Shelf" value={f.place} onChange={(v) => set({ place: v })} maxLength={40} list="buy-places" />
				<datalist id="buy-places">
					{places.map((p) => (
						<option key={p} value={p} />
					))}
				</datalist>
				<UnitSelect label="Unit" value={f.unit} onChange={(v) => set({ unit: v, ...(!packed && { price: "" }) })} />
				<Select label="How it's counted" value={f.kind} onChange={(v) => set({ kind: v })} options={KINDS} />
				{f.kind === "num" && <TextLine label="Counted apart" sub="Like raw, cooked" value={f.parts} onChange={(v) => set({ parts: v })} />}
				{!words && <NumberLine label="Always keep" value={f.target} onChange={(v) => set({ target: cleanNumber(v) ?? "" })} unit={unit} />}
			</section>
			<section>
				<SectionHead>Buying</SectionHead>
				<Select label="Vendor" value={f.vendor_id} onChange={(v) => set({ vendor_id: v })} options={vendors.map((v) => [v.id, v.name])} />
				<UnitSelect label="Bought by" value={f.buy_unit} first={[["same", "The same unit"]]} onChange={(v) => set({ buy_unit: v, pack_size: "", price: "" })} />
				{packed && !words && (
					<NumberLine label={`${capital(unit)} in 1 ${unitIn(row.buy_unit || "unit", "en", 1)}`} value={f.pack_size} onChange={(v) => set({ pack_size: cleanNumber(v) ?? "" })} unit={unit} />
				)}
				{words && <NumberLine label="Buy each time" value={f.usual_qty} onChange={(v) => set({ usual_qty: v.replace(/\D/g, "").slice(0, 3) })} unit={unitIn(row.buy_unit || row.unit, "en")} />}
				<Line label={`Price for ${amount(1, row.buy_unit || row.unit || "unit")}`}>
					<PriceInput label="Price" value={f.price} onChange={(v) => set({ price: v })} />
				</Line>
				<Line label="Can buy in an emergency">
					<input type="checkbox" checked={f.emergency} onChange={() => set({ emergency: !f.emergency })} className="toggle toggle-primary flex-none" />
				</Line>
			</section>
			<div className="flex gap-2 [&>*]:flex-1">
				{item.id && (
					<Button variant="danger" onClick={remove}>
						Delete
					</Button>
				)}
				<Button disabled={!ok} loading={save.isPending} onClick={() => save.mutate(row, { onSuccess: onClose })}>
					Save
				</Button>
			</div>
		</div>
	);
};
