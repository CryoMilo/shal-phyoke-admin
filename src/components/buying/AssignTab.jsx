import { useState } from "react";
import { ChevronDown, UserRound, X } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { useAssignItems } from "../../queries/buying";
import { usePhotoUrls } from "../../queries/employees";
import { Avatar } from "../employees/Avatar";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { BottomBar, Soft, panel } from "./adminParts";
import { plural, shareEvenly } from "./buyingLogic";
import { PeopleTicks } from "./PeopleTicks";
import { useItemDrag } from "./useItemDrag";

const NOBODY = { id: "nobody", name: "Nobody yet" };

const Face = ({ person, url }) =>
	person === NOBODY ? (
		<span className="grid size-11 flex-none place-items-center rounded-full bg-base-300/70 text-base-content/70">
			<UserRound className="size-5" aria-hidden />
		</span>
	) : (
		<Avatar person={person} url={url} />
	);

const NameAndCount = ({ person, count, className }) => (
	<span className="min-w-0 flex-1">
		<b className={`block truncate font-semibold leading-snug ${className}`}>{person.name}</b>
		<span className="block text-[15px] tabular-nums text-muted">{count}</span>
	</span>
);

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

// Who counts what (approved mockup, 2026-12-30-buying-assign): a box per person with their items, and one for nobody's.
// Drag items between boxes, or choose them and move them. tabs: the page's tabs, so the filter shares their line.
export const AssignTab = ({ items, vendors, people, tabs }) => {
	const desktop = useMediaQuery(DESKTOP);
	const assign = useAssignItems();
	const photos = usePhotoUrls(people.map((p) => p.photo_path));
	const [vendor, setVendor] = useState("all");
	const [picked, setPicked] = useState([]);
	const [open, setOpen] = useState(null); // phone: whose items show
	const [sheet, setSheet] = useState(null);

	const here = new Set(people.map((p) => p.id));
	const ownerOf = (i) => (here.has(i.employee_id) ? i.employee_id : NOBODY.id); // someone who left counts nothing
	const shown = items.filter((i) => vendor === "all" || i.vendor_id === vendor);
	const chosen = picked.filter((id) => shown.some((i) => i.id === id)); // never moves an item the filter hides
	const of = (person, list = shown) => list.filter((i) => ownerOf(i) === person.id);
	const countText = (person) => {
		const n = of(person).length;
		const all = of(person, items).length;
		return n === all ? plural(all) : `${n} of ${all}`;
	};
	const elsewhere = (person, ids) => shown.filter((i) => ids.includes(i.id) && ownerOf(i) !== person).map((i) => i.id);

	const give = (person, ids) => {
		setSheet(null);
		setPicked([]);
		const moving = elsewhere(person, ids);
		if (moving.length) assign.mutate(Object.fromEntries(moving.map((id) => [id, person === NOBODY.id ? null : person])));
	};
	const { drag, start, moved } = useItemDrag({ onDrop: give, scroll: desktop });
	const toggle = (id) => !moved() && setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

	const chips = (list) => (
		<ul className="flex flex-wrap gap-2">
			{list.map((i) => {
				const on = chosen.includes(i.id);
				return (
					<li key={i.id}>
						<button
							type="button"
							aria-pressed={on}
							onPointerDown={(e) => start(e, on ? chosen : [i.id])}
							onContextMenu={(e) => e.preventDefault()}
							onClick={() => toggle(i.id)}
							className={`press min-h-11 select-none rounded-field px-3 py-1 text-[15px] font-medium leading-[1.7] transition-colors [-webkit-touch-callout:none] lg:cursor-grab ${on ? "bg-primary text-primary-content" : "bg-base-200 hover:bg-base-300"} ${drag?.ids.includes(i.id) ? "opacity-35" : ""}`}>
							{i.name_my}
						</button>
					</li>
				);
			})}
		</ul>
	);
	const known = new Set(vendors.map((v) => v.id));
	const byVendor = (list) =>
		vendor !== "all" ? (
			chips(list)
		) : (
			<div className="space-y-5">
				{[...vendors, { id: null, name: "No vendor" }].map((v) => {
					const theirs = list.filter((i) => (known.has(i.vendor_id) ? i.vendor_id : null) === v.id);
					return (
						theirs.length > 0 && (
							<section key={v.id ?? "none"}>
								<h3 className="mb-2 text-sm font-semibold text-muted">{v.name}</h3>
								{chips(theirs)}
							</section>
						)
					);
				})}
			</div>
		);
	const moveHere = (person) =>
		elsewhere(person.id, chosen).length > 0 && (
			<button type="button" onClick={() => give(person.id, chosen)} className="press h-11 flex-none rounded-field bg-primary/25 px-4 text-[15px] font-semibold hover:bg-primary/40">
				Move here
			</button>
		);
	const tint = (id) => (drag?.over === id ? "!bg-primary/25" : "");
	const everyone = [NOBODY, ...people];
	const nobodys = of(NOBODY);

	return (
		<>
			<div className="mb-5 flex flex-wrap items-center gap-3 lg:mb-6 lg:flex-nowrap">
				{tabs}
				<label className="relative flex min-w-0 flex-1 items-center lg:ml-auto lg:flex-none">
					<span className="sr-only">Vendor</span>
					<select
						value={vendor}
						onChange={(e) => setVendor(e.target.value)}
						className="h-12 w-full appearance-none rounded-field bg-base-100 pl-4 pr-11 text-base font-semibold shadow-card outline-none focus-visible:ring-2 focus-visible:ring-primary lg:w-44 xl:w-56">
						<option value="all">All vendors</option>
						{vendors.map((v) => (
							<option key={v.id} value={v.id}>
								{v.name}
							</option>
						))}
					</select>
					<ChevronDown className="pointer-events-none absolute right-3 size-5 text-muted" aria-hidden />
				</label>
				<Soft className="!h-12 !bg-base-100 shadow-card" onClick={() => setSheet("share")}>
					Share evenly
				</Soft>
			</div>

			{desktop ? (
				<div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-5 min-[90rem]:grid-cols-[340px_minmax(0,1fr)] min-[106rem]:grid-cols-[400px_minmax(0,1fr)] min-[106rem]:gap-6">
					<section data-drop={NOBODY.id} aria-label={NOBODY.name} className={`${panel} sticky top-4 flex max-h-[calc(100dvh-32px)] flex-col transition-colors ${tint(NOBODY.id)}`}>
						<header className="flex min-h-[76px] items-center gap-3 px-5 pb-3 pt-4">
							<Face person={NOBODY} />
							<NameAndCount person={NOBODY} count={countText(NOBODY)} className="text-lg" />
							{moveHere(NOBODY)}
						</header>
						<div className="overflow-y-auto px-5 pb-5">{nobodys.length ? byVendor(nobodys) : <p className="py-6 text-[15px] text-muted">Everything has someone.</p>}</div>
					</section>
					<ul className="grid grid-cols-1 gap-5 xl:grid-cols-2 min-[106rem]:grid-cols-3 min-[106rem]:gap-6">
						{people.map((p) => {
							const theirs = of(p);
							return (
								<li key={p.id} data-drop={p.id} className={`${panel} min-h-[164px] p-5 pt-4 transition-colors ${tint(p.id)}`}>
									<header className="mb-3 flex min-h-12 items-center gap-3">
										<Face person={p} url={photos[p.photo_path]} />
										<NameAndCount person={p} count={countText(p)} className="text-lg" />
										{moveHere(p)}
									</header>
									{theirs.length ? chips(theirs) : <p className="pt-1 text-[15px] text-muted">Drag items here</p>}
								</li>
							);
						})}
					</ul>
				</div>
			) : (
				<ul className={`${panel} overflow-hidden`}>
					{everyone.map((p) => {
						const theirs = of(p);
						const up = open === p.id;
						return (
							<li key={p.id} data-drop={p.id} className="border-b border-base-200 last:border-0">
								<button type="button" aria-expanded={up} onClick={() => setOpen(up ? null : p.id)} className="press flex min-h-[68px] w-full items-center gap-3 px-4 py-2 text-left">
									<Face person={p} url={photos[p.photo_path]} />
									<NameAndCount person={p} count={countText(p)} className="text-[17px]" />
									<ChevronDown className={`size-5 flex-none text-muted transition-transform ${up ? "rotate-180" : ""}`} aria-hidden />
								</button>
								{up && <div className="px-4 pb-4 pt-1">{theirs.length ? p === NOBODY ? byVendor(theirs) : chips(theirs) : <p className="pb-2 text-[15px] text-muted">No items yet</p>}</div>}
							</li>
						);
					})}
				</ul>
			)}

			{!desktop && chosen.length > 0 && !drag && (
				<BottomBar>
					<div className="flex gap-3">
						<button type="button" aria-label="Clear" onClick={() => setPicked([])} className="press grid size-12 flex-none place-items-center rounded-field bg-base-200">
							<X className="size-5" aria-hidden />
						</button>
						<Button className="flex-1" onClick={() => setSheet("move")}>
							Move {plural(chosen.length)}
						</Button>
					</div>
				</BottomBar>
			)}
			{/* Phone: everyone's face within reach of the thumb while an item is held. */}
			{!desktop && drag && (
				<div className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 gap-2 rounded-t-2xl bg-base-100 px-3 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3 shadow-overlay">
					{everyone.map((p) => (
						<div key={p.id} data-drop={p.id} className={`flex flex-col items-center gap-1 rounded-field py-2 ${drag.over === p.id ? "bg-primary/40" : "bg-base-200"}`}>
							<Face person={p} url={photos[p.photo_path]} />
							<b className="max-w-full truncate px-1 text-sm font-semibold">{p.name}</b>
						</div>
					))}
				</div>
			)}
			{drag && (
				<div
					aria-hidden
					className="pointer-events-none fixed left-0 top-0 z-50 rounded-field bg-primary px-3 py-2 text-[15px] font-semibold leading-[1.7] text-primary-content shadow-overlay"
					style={{ transform: `translate(${drag.x - 24}px, ${drag.y - (desktop ? 20 : 64)}px)` }}>
					{drag.ids.length > 1 ? plural(drag.ids.length) : items.find((i) => i.id === drag.ids[0])?.name_my}
				</div>
			)}

			<Sheet open={sheet === "move" && chosen.length > 0} onOpenChange={(o) => !o && setSheet(null)} title={`Move ${plural(chosen.length)} to`}>
				<ul className="pb-4">
					{[...people, NOBODY].map((p) => (
						<li key={p.id} className="border-b border-base-200 last:border-0">
							<button type="button" onClick={() => give(p.id, chosen)} className="press flex min-h-16 w-full items-center gap-3 text-left">
								<Face person={p} url={photos[p.photo_path]} />
								<b className="min-w-0 flex-1 text-[17px] font-semibold">{p.name}</b>
								<span className="text-[15px] tabular-nums text-muted">{plural(of(p, items).length)}</span>
							</button>
						</li>
					))}
				</ul>
			</Sheet>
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
		</>
	);
};
