import { useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Plus, Volume2 } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { useDeleteVendor, useSaveItem, useSaveVendor, useSetCheckers } from "../../queries/buying";
import { askFirst } from "../../utils/askFirst";
import { Button } from "../ui/Button";
import { TimeField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { useShellHeader } from "../shell/useShellHeader";
import { GRID, NavRow, SectionHead, Soft, THREE, field, navList, panel } from "./adminParts";
import { SOUNDS, messageFor, names, plural } from "./buyingLogic";
import { Select } from "./fields";
import { Chip } from "./parts";
import { PeopleTicks } from "./PeopleTicks";
import { usePlay } from "./usePlay";
import { useTop } from "./useTop";

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]];
const LANGS = [["my", "Burmese"], ["en", "English"], ["th", "Thai"]];
const BEFORE = ["Same day", "1 day before", "2 days before", "3 days before"];
const HOW = [
	{ value: "msg", label: "Send a message" },
	{ value: "app", label: "In their app or shop" },
];
const NEW = "new"; // its id in the address
const blank = (position) => ({ name: "", days: [], order_at: "09:00", count_by: "22:00", days_before: 1, by_message: true, lang: "my", intro: "", sound: "any_delivery", position });
const hm = (t) => t.slice(0, 5);
const EDITED = ["id", "name", "days", "order_at", "count_by", "days_before", "by_message", "lang", "intro", "sound", "position"];
// The names of its days, from Monday. before: that many days earlier.
const dayNames = (days, before = 0) => DAYS.filter(([, d]) => days.includes(d)).map(([, d]) => DAYS.find(([, x]) => x === (d - before + 7) % 7)[0]);

const Field = ({ label, children }) => (
	<label className="block">
		<span className="mb-1.5 block text-[13px] font-medium">{label}</span>
		{children}
	</label>
);

const Schedule = ({ f }) => (
	<p className="mt-4 rounded-field bg-base-200 px-4 py-3 text-[15px] leading-relaxed">
		{f.days.length ? (
			<>
				Staff finish counting{" "}
				<b className="font-semibold">
					{names(dayNames(f.days, f.days_before))} {hm(f.count_by)}
				</b>
				, you order{" "}
				<b className="font-semibold">
					{names(dayNames(f.days))} {hm(f.order_at)}
				</b>
				.
			</>
		) : (
			"No order day yet, so staff are never asked to count. Pick at least one day."
		)}
	</p>
);

// What the vendor would read, with a few of its items.
const Example = ({ f, items }) => {
	const text = messageFor(
		f,
		items.slice(0, 4).map((i) => ({ my: i.name_my, en: i.name_en, th: i.name_th, buy_unit: i.buy_unit ?? i.unit, qty: i.kind === "words" ? i.usual_qty : Math.max(1, Math.ceil(i.target / i.pack_size)) })),
	);
	if (!f.by_message || !text) return null;
	return (
		<section>
			<h3 className="text-lg font-semibold">What {f.name || "the vendor"} gets</h3>
			<p className="mb-3 mt-1 text-[15px] text-muted">An example with a few items.</p>
			<pre className="whitespace-pre-wrap rounded-field bg-base-200 p-4 font-sans text-[15px] leading-[1.9]">{text}</pre>
		</section>
	);
};

// The middle and right columns for one vendor. rota: who checks arrivals, under the example.
const Vendor = ({ vendor, items, rota, onDone }) => {
	const three = useMediaQuery(THREE);
	const [f, setF] = useState(() => Object.fromEntries(EDITED.map((k) => [k, vendor[k]])));
	const save = useSaveVendor();
	const remove = useDeleteVendor();
	const [play, playing] = usePlay();
	const set = (x) => setF((old) => ({ ...old, ...x }));
	const toggle = (d) => set({ days: (f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d]).sort((a, b) => a - b) });
	const onDelete = async () => {
		if (await askFirst({ title: `Delete ${vendor.name}?`, message: "Its items stay and need a new vendor.", action: "Delete vendor" })) remove.mutate(vendor.id, { onSuccess: () => onDone(true) });
	};
	const example = <Example f={f} items={items} />;
	const shows = f.by_message && (f.intro.trim() || items.length > 0);
	return (
		<>
			<article className={`${panel} @container min-w-0`}>
				<header className="px-4 pt-5 @lg:px-7 @lg:pt-7">
					<input
						aria-label="Vendor name"
						value={f.name}
						onChange={(e) => set({ name: e.target.value })}
						placeholder="Name"
						maxLength={40}
						className={`-ml-2 h-12 w-full rounded-field px-2 text-2xl font-semibold outline-none hover:bg-base-200 focus:bg-base-200 ${f.name ? "" : "bg-base-200"}`}
					/>
				</header>
				<div className="space-y-9 px-4 py-6 @lg:px-7">
					<section>
						<SectionHead>When</SectionHead>
						<div className="mt-3 grid grid-cols-7 gap-1.5 @lg:gap-2">
							{DAYS.map(([name, d]) => (
								<Chip key={d} on={f.days.includes(d)} onClick={() => toggle(d)} className="!text-[13px] @lg:!text-[15px]">
									{name}
								</Chip>
							))}
						</div>
						<div className="mt-5 grid gap-x-4 @lg:grid-cols-3">
							<TimeField label="Order at" value={hm(f.order_at)} onChange={(v) => set({ order_at: v })} />
							<TimeField label="Finish counting by" value={hm(f.count_by)} onChange={(v) => set({ count_by: v })} />
							<Field label="Counting is done">
								<select value={f.days_before} onChange={(e) => set({ days_before: Number(e.target.value) })} className={field}>
									{BEFORE.map((text, n) => (
										<option key={n} value={n}>
											{text}
										</option>
									))}
								</select>
							</Field>
						</div>
						<Schedule f={f} />
					</section>
					<section>
						<SectionHead>How you order</SectionHead>
						<Segmented className="mt-3" value={f.by_message ? "msg" : "app"} onChange={(v) => set({ by_message: v === "msg" })} options={HOW} />
						{f.by_message && (
							<div className="mt-4 grid gap-4 @lg:grid-cols-[1fr_auto]">
								<Field label="Text before the list">
									<textarea value={f.intro} onChange={(e) => set({ intro: e.target.value })} rows={2} maxLength={500} className="block w-full rounded-field border border-base-300 px-3 py-2 text-base leading-[1.7] outline-none focus:border-primary" />
								</Field>
								<Field label="Item names in">
									<select value={f.lang} onChange={(e) => set({ lang: e.target.value })} className={field}>
										{LANGS.map(([k, name]) => (
											<option key={k} value={k}>
												{name}
											</option>
										))}
									</select>
								</Field>
							</div>
						)}
					</section>
					<section>
						<SectionHead>When it&apos;s here</SectionHead>
						<div className="mt-3 flex items-center gap-3">
							<select aria-label="Sound when it's here" value={f.sound} onChange={(e) => set({ sound: e.target.value })} className={`${field} flex-1`}>
								{SOUNDS.map(([k, name]) => (
									<option key={k} value={k}>
										{name} sound
									</option>
								))}
							</select>
							<Soft className="!h-12" disabled={playing} onClick={() => play(f.sound, f.name)}>
								<Volume2 className="size-5" aria-hidden />
								Play in shop
							</Soft>
						</div>
					</section>
					{!three && shows && example}
					<div className="flex gap-2 max-sm:[&>*]:flex-1 sm:justify-end">
						{vendor.id && (
							<Button variant="danger" loading={remove.isPending} onClick={onDelete}>
								Delete
							</Button>
						)}
						<Button className="sm:min-w-40" disabled={!f.name.trim()} loading={save.isPending} onClick={() => save.mutate({ ...f, name: f.name.trim() }, { onSuccess: () => onDone(!vendor.id) })}>
							Save
						</Button>
					</div>
				</div>
			</article>
			{three && (
				<div className="sticky top-6 max-h-[calc(100dvh-48px)] space-y-6 overflow-y-auto">
					{shows && <div className={`${panel} p-6`}>{example}</div>}
					<div className={`${panel} p-6`}>{rota}</div>
				</div>
			)}
		</>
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

const Rota = ({ checkers, onChange }) => (
	<section>
		<div className="mb-1 flex items-center justify-between gap-3">
			<h3 className="text-lg font-semibold">Who checks arrivals</h3>
			<Soft onClick={onChange}>{checkers.length ? "Change" : "Choose"}</Soft>
		</div>
		<p className="mb-3 text-[15px] text-muted">{checkers.length ? "They take turns, for every vendor." : "Nobody yet, so you check them yourself."}</p>
		<ol>
			{checkers.map((c, i) => (
				<li key={c.id} className="flex min-h-12 items-center justify-between border-b border-base-200 text-base last:border-0">
					<b className="font-semibold">{c.name}</b>
					{i === 0 && <span className="text-[15px] text-muted">Next</span>}
				</li>
			))}
		</ol>
	</section>
);

// /buying/vendors, and /buying/vendors/$vendorId for one. On computers both are open side by side.
// checkers: [{ id, name }], whose turn is next first. vendors: without Emergency, which is built in.
export const VendorsTab = ({ items, vendors, people, checkers }) => {
	const { vendorId } = useParams({ strict: false });
	const go = useNavigate();
	const desktop = useMediaQuery(DESKTOP);
	const three = useMediaQuery(THREE);
	const [choosing, setChoosing] = useState(false);
	const [fixing, setFixing] = useState(false);
	const saveItem = useSaveItem();
	useTop(vendorId);
	useShellHeader(vendorId ? { backTo: "/buying/vendors", backLabel: "Vendors", title: "" } : null);

	const open = (id) => go({ to: "/buying/vendors/$vendorId", params: { vendorId: id } });
	const vendor = vendorId === NEW ? blank(Math.max(0, ...vendors.map((v) => v.position)) + 1) : (vendors.find((v) => v.id === vendorId) ?? (desktop ? vendors[0] : null));
	const itemsOf = (v) => items.filter((i) => i.vendor_id === v.id);
	const lost = items.filter((i) => !vendors.some((v) => v.id === i.vendor_id));
	const rota = <Rota checkers={checkers} onChange={() => setChoosing(true)} />;
	return (
		<div className={GRID}>
			{(desktop || !vendor) && (
				<nav aria-label="Vendors" className="lg:sticky lg:top-6">
					{lost.length > 0 && (
						<button type="button" onClick={() => setFixing(true)} className="press mb-4 flex w-full items-center gap-3 rounded-box bg-error/10 px-4 py-3 text-left lg:px-3">
							<span className="min-w-0 flex-1">
								<b className="block text-base font-semibold text-error">{plural(lost.length)} without a vendor</b>
								<span className="block text-sm">Nobody will be asked to count {lost.length === 1 ? "it" : "them"}</span>
							</span>
							<span className="flex-none text-[15px] font-semibold">Choose</span>
						</button>
					)}
					<ul className={navList}>
						{vendors.map((v) => (
							<NavRow
								key={v.id}
								on={vendor?.id === v.id}
								title={v.name}
								sub={v.days.length ? dayNames(v.days).join(", ") : "No order day"}
								right={<span className="flex-none text-sm tabular-nums text-muted">{plural(itemsOf(v).length)}</span>}
								onClick={() => open(v.id)}
							/>
						))}
					</ul>
					<Soft className="mt-3 w-full !bg-base-300/70 hover:!bg-base-300" onClick={() => open(NEW)}>
						<Plus className="size-5" aria-hidden />
						Add vendor
					</Soft>
					{!three && <div className={`${panel} mt-8 p-4`}>{rota}</div>}
				</nav>
			)}
			{vendor && <Vendor key={vendor.id ?? NEW} vendor={vendor} items={vendor.id ? itemsOf(vendor) : []} rota={rota} onDone={(gone) => (gone || !desktop) && go({ to: "/buying/vendors" })} />}
			{choosing && <CheckersSheet people={people} checkers={checkers} onClose={() => setChoosing(false)} />}
			<Sheet open={fixing && lost.length > 0} onOpenChange={setFixing} title="Choose a vendor" description="Pick one for each item">
				{lost.map((i) => (
					<Select key={i.id} strong label={i.name_my} onChange={(v) => saveItem.mutate({ id: i.id, vendor_id: v })} options={vendors.map((v) => [v.id, v.name])} />
				))}
			</Sheet>
		</div>
	);
};
