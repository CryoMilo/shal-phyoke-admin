import { useState } from "react";
import { Plus, Volume2 } from "lucide-react";
import { useDeleteVendor, useSaveItem, useSaveVendor, useSetCheckers } from "../../queries/buying";
import { Button } from "../ui/Button";
import { TimeField } from "../ui/PickerFields";
import { Sheet } from "../ui/Sheet";
import { SOUNDS, names, plural } from "./buyingLogic";
import { Line, Select } from "./fields";
import { Chip, H3, card } from "./parts";
import { PeopleTicks } from "./PeopleTicks";
import { TapRow } from "./TapRow";
import { usePlay } from "./usePlay";

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]];
const LANGS = [["my", "Burmese"], ["en", "English"], ["th", "Thai"]];
const BEFORE = [["0", "Same day"], ["1", "1 day before"], ["2", "2 days before"], ["3", "3 days before"]];
const HOW = [["msg", "Send a message"], ["app", "In their app or shop"]];
const blank = (position) => ({ name: "", days: [], order_at: "09:00", count_by: "22:00", days_before: 1, by_message: true, lang: "my", intro: "", sound: "any_delivery", position });
const hm = (t) => t.slice(0, 5);
const EDITED = ["id", "name", "days", "order_at", "count_by", "days_before", "by_message", "lang", "intro", "sound", "position"];

const VendorSheet = ({ vendor, onClose }) => {
	const [f, setF] = useState(() => Object.fromEntries(EDITED.map((k) => [k, vendor[k]])));
	const save = useSaveVendor();
	const [play, playing] = usePlay();
	const remove = useDeleteVendor();
	const set = (x) => setF((old) => ({ ...old, ...x }));
	const toggle = (d) => set({ days: (f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d]).sort((a, b) => a - b) });
	const onDelete = () => window.confirm(`Delete ${vendor.name}? Its items stay and need a new vendor.`) && remove.mutate(vendor.id, { onSuccess: onClose });
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Vendor"
			footer={
				<>
					{vendor.id && (
						<Button variant="danger" loading={remove.isPending} onClick={onDelete}>
							Delete
						</Button>
					)}
					<Button disabled={!f.name.trim()} loading={save.isPending} onClick={() => save.mutate({ ...f, name: f.name.trim() }, { onSuccess: onClose })}>
						Save
					</Button>
				</>
			}>
			<input
				value={f.name}
				onChange={(e) => set({ name: e.target.value })}
				aria-label="Vendor name"
				placeholder="Name"
				maxLength={40}
				className="mb-4 h-12 w-full rounded-field border border-base-300 px-3 text-base font-semibold outline-none focus:border-primary"
			/>
			<p className="mb-2 text-[15px] font-semibold">Order days</p>
			<div className="mb-2 grid grid-cols-7 gap-1.5">
				{DAYS.map(([name, d]) => (
					<Chip key={d} on={f.days.includes(d)} onClick={() => toggle(d)} className="!text-[13px]">
						{name}
					</Chip>
				))}
			</div>
			<div className="my-3 grid grid-cols-2 gap-3">
				<TimeField label="Order at" value={hm(f.order_at)} onChange={(v) => set({ order_at: v })} />
				<TimeField label="Finish counting by" value={hm(f.count_by)} onChange={(v) => set({ count_by: v })} />
			</div>
			<Select label="Counting is done" value={String(f.days_before)} onChange={(v) => set({ days_before: Number(v) })} options={BEFORE} />
			<Select label="How you order" value={f.by_message ? "msg" : "app"} onChange={(v) => set({ by_message: v === "msg" })} options={HOW} />
			<Select label="Sound when it's here" value={f.sound} onChange={(v) => set({ sound: v })} options={SOUNDS} />
			<Line label="Try the sound">
				<button type="button" aria-label="Play in shop" disabled={playing} onClick={() => play(f.sound, f.name)} className="press flex h-11 items-center gap-2 rounded-field bg-base-200 px-3 text-base font-semibold">
					<Volume2 className="size-5" aria-hidden />
					Play in shop
				</button>
			</Line>
			{f.by_message && (
				<>
					<Select label="Item names in" value={f.lang} onChange={(v) => set({ lang: v })} options={LANGS} />
					<label className="mt-3 block">
						<span className="mb-2 block text-[15px]">Text before the list</span>
						<textarea
							value={f.intro}
							onChange={(e) => set({ intro: e.target.value })}
							rows={2}
							maxLength={500}
							className="w-full rounded-field border border-base-300 px-3 py-2 text-base leading-[1.7] outline-none focus:border-primary"
						/>
					</label>
				</>
			)}
		</Sheet>
	);
};

// One of them checks each delivery, in turn.
const CheckersSheet = ({ people, checkers, onClose }) => {
	const [chosen, setChosen] = useState(checkers.map((c) => c.id));
	const save = useSetCheckers();
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Who checks arrivals?"
			description="They take turns, one person for each delivery. Someone off is next when they are back."
			footer={
				<>
					<Button variant="danger" onClick={onClose}>
						Cancel
					</Button>
					<Button loading={save.isPending} onClick={() => save.mutate(chosen, { onSuccess: onClose })}>
						Save
					</Button>
				</>
			}>
			<PeopleTicks people={people} chosen={chosen} onChange={setChosen} />
		</Sheet>
	);
};

// checkers: [{ id, name }], whose turn is next first. vendors: without Emergency, which is built in and only listed.
export const VendorsTab = ({ items, vendors, people, checkers }) => {
	const [editing, setEditing] = useState(null);
	const [choosing, setChoosing] = useState(false);
	const [fixing, setFixing] = useState(false);
	const saveItem = useSaveItem();
	const lost = items.filter((i) => !vendors.some((v) => v.id === i.vendor_id));
	const daysOf = (v) => (v.days.length ? `Order ${DAYS.filter(([, d]) => v.days.includes(d)).map(([n]) => n).join(", ")} at ${hm(v.order_at)}` : "No order day");
	return (
		<>
			{lost.length > 0 && (
				<button type="button" onClick={() => setFixing(true)} className="press mb-4 flex w-full items-center gap-3 rounded-box bg-error/10 px-4 py-3 text-left">
					<span className="min-w-0 flex-1">
						<b className="block text-base font-semibold text-error">{plural(lost.length)} without a vendor</b>
						<span className="block text-sm">Nobody will be asked to count {lost.length === 1 ? "it" : "them"}</span>
					</span>
					<span className="flex-none text-[15px] font-semibold">Choose</span>
				</button>
			)}
			<ul className={card}>
				{vendors.map((v) => (
					<TapRow key={v.id} title={v.name} sub={daysOf(v)} right={plural(items.filter((i) => i.vendor_id === v.id).length)} onClick={() => setEditing(v)} />
				))}
				<li className="flex min-h-16 items-center px-4 py-3">
					<span>
						<b className="block text-base font-semibold">Emergency</b>
						<span className="block text-sm text-muted">Lotus, Grab or any app. {plural(items.filter((i) => i.emergency).length)} can be bought this way</span>
					</span>
				</li>
			</ul>
			<Button variant="secondary" className="mt-4 w-full" onClick={() => setEditing(blank(Math.max(0, ...vendors.map((v) => v.position)) + 1))}>
				<Plus className="size-5" aria-hidden />
				Add vendor
			</Button>
			<section className="mt-6">
				<H3>Arrivals</H3>
				<ul className={card}>
					<TapRow
						title="Who checks arrivals"
						sub={checkers.length ? `Next: ${checkers[0].name}${checkers.length > 1 ? `, then ${names(checkers.slice(1).map((c) => c.name))}` : ""}` : "Nobody yet, so you check them yourself"}
						right={checkers.length ? "" : "Choose"}
						onClick={() => setChoosing(true)}
					/>
				</ul>
			</section>
			{choosing && <CheckersSheet people={people} checkers={checkers} onClose={() => setChoosing(false)} />}
			{editing && <VendorSheet key={editing.id ?? "new"} vendor={editing} onClose={() => setEditing(null)} />}
			<Sheet open={fixing && lost.length > 0} onOpenChange={setFixing} title="Choose a vendor" description="Pick one for each item">
				{lost.map((i) => (
					<Select key={i.id} strong label={i.name_my} onChange={(v) => saveItem.mutate({ id: i.id, vendor_id: v })} options={vendors.map((v) => [v.id, v.name])} />
				))}
			</Sheet>
		</>
	);
};
