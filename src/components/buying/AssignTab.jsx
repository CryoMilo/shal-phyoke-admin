import { useState } from "react";
import { GripVertical } from "lucide-react";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { useAssignItems } from "../../queries/buying";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { plural, shareEvenly } from "./buyingLogic";
import { Bar, Tick, card, listRow } from "./parts";
import { VendorFilter } from "./VendorFilter";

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
			<ul>
				{people.map((p) => {
					const on = chosen.includes(p.id);
					return (
						<li key={p.id} className={listRow}>
							<button
								type="button"
								role="checkbox"
								aria-checked={on}
								onClick={() => setChosen((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]))}
								className="press flex min-h-14 w-full items-center gap-3 text-left text-base font-semibold">
								<Tick on={on} />
								{p.name}
							</button>
						</li>
					);
				})}
			</ul>
		</Sheet>
	);
};

// Computer: drag items onto a person, or tick them and click the person. Phone: tick, then choose the person.
export const AssignTab = ({ items, vendors, people }) => {
	const desktop = useMediaQuery(DESKTOP);
	const assign = useAssignItems();
	const [filter, setFilter] = useState("all");
	const [picked, setPicked] = useState([]);
	const [sheet, setSheet] = useState(null);
	const [over, setOver] = useState(null);
	const list = items.filter((i) => filter === "all" || i.vendor_id === filter);
	const ticked = picked.filter((id) => list.some((i) => i.id === id)); // never moves an item the filter hides
	const personOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
	const count = (p) => list.filter((i) => i.employee_id === p.id).length;
	const give = (person, ids) => {
		setOver(null);
		setSheet(null);
		if (!ids.length) return;
		assign.mutate(Object.fromEntries(ids.map((id) => [id, person])));
		setPicked([]);
	};
	const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
	const onDrop = (e, person) => {
		e.preventDefault();
		let ids = [];
		try {
			ids = JSON.parse(e.dataTransfer.getData("text/plain"));
		} catch {
			// Something else was dropped here, like a file or a piece of text.
		}
		give(person, Array.isArray(ids) ? ids.filter((id) => items.some((i) => i.id === id)) : []);
	};

	return (
		<div className="pb-24 lg:pb-0">
			<VendorFilter vendors={vendors} value={filter} onChange={setFilter} />
			<div className="mb-3 flex items-center justify-between gap-3">
				<p className="text-sm text-muted">{desktop ? "Drag items onto a person. Click several to move them together." : "Tick items, then choose who counts them."}</p>
				<button type="button" onClick={() => setSheet("share")} className="press h-11 flex-none rounded-field bg-base-200 px-3 text-[15px] font-semibold">
					Share evenly
				</button>
			</div>
			<div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
				<ul className={list.length ? card : ""}>
					{list.map((i) => {
						const on = ticked.includes(i.id);
						return (
							<li
								key={i.id}
								draggable={desktop}
								onDragStart={(e) => {
									e.dataTransfer.effectAllowed = "move";
									e.dataTransfer.setData("text/plain", JSON.stringify(on ? ticked : [i.id]));
								}}
								className={`lg:cursor-grab ${listRow} ${on ? "bg-primary/20" : ""}`}>
								<button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(i.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
									<GripVertical className="hidden size-5 flex-none text-muted lg:block" aria-hidden />
									<Tick on={on} />
									<span className="min-w-0 flex-1 text-base font-semibold leading-[1.7]">{i.name_my}</span>
									<span className="flex-none text-[15px] text-muted">{personOf[i.employee_id] ?? "Nobody"}</span>
								</button>
							</li>
						);
					})}
				</ul>
				{desktop && (
					<ul className="grid grid-cols-1 gap-3 lg:sticky lg:top-4">
						{people.map((p) => (
							<li key={p.id}>
								<button
									type="button"
									data-person={p.id}
									onClick={() => give(p.id, ticked)}
									onDragEnter={() => setOver(p.id)}
									onDragOver={(e) => {
										e.preventDefault();
										setOver(p.id);
									}}
									onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null)}
									onDrop={(e) => onDrop(e, p.id)}
									className={`w-full rounded-box border-2 border-dashed px-4 py-3 text-left transition-colors ${over === p.id ? "border-primary bg-primary/20" : "border-base-300 bg-base-100"}`}>
									<span className="flex items-baseline justify-between">
										<b className="text-base font-semibold">{p.name}</b>
										<span className="text-[15px] tabular-nums text-muted">{plural(count(p))}</span>
									</span>
									<span className="block truncate text-sm leading-[1.8] text-muted">
										{list
											.filter((i) => i.employee_id === p.id)
											.map((i) => i.name_my)
											.join(", ") || "Drop items here"}
									</span>
								</button>
							</li>
						))}
					</ul>
				)}
			</div>
			{!desktop && (
				<Bar>
					<Button disabled={!ticked.length} onClick={() => setSheet("give")}>
						{ticked.length ? `Give ${plural(ticked.length)} to` : "Tick items first"}
					</Button>
				</Bar>
			)}
			<Sheet open={sheet === "give"} onOpenChange={(o) => !o && setSheet(null)} title={`Give ${plural(ticked.length)} to`}>
				<ul>
					{people.map((p) => (
						<li key={p.id} className={listRow}>
							<button type="button" onClick={() => give(p.id, ticked)} className="press flex min-h-14 w-full items-center justify-between text-left text-base font-semibold">
								{p.name}
								<span className="text-[15px] font-normal text-muted">{plural(count(p))}</span>
							</button>
						</li>
					))}
				</ul>
			</Sheet>
			{sheet === "share" && (
				<ShareSheet
					items={list}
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
