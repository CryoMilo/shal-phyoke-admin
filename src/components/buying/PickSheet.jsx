import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { matches, plural } from "./buyingLogic";
import { Tick, listRow } from "./parts";

// Search in any of the three languages, tick, add. choices: [{ item, my, en, th, who }]
export const PickSheet = ({ choices, open, onOpenChange, onPick, busy, title, description }) => {
	const [q, setQ] = useState("");
	const [picked, setPicked] = useState([]);
	const close = (o) => {
		onOpenChange(o);
		if (!o) {
			setPicked([]);
			setQ("");
		}
	};
	const hits = choices.filter((c) => matches(c, q));
	const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
	return (
		<Sheet
			open={open}
			onOpenChange={close}
			title={title}
			description={description}
			footer={
				<Button disabled={!picked.length} loading={busy} onClick={() => onPick(picked, () => close(false))}>
					{picked.length ? `Add ${plural(picked.length)}` : "Add"}
				</Button>
			}>
			<label className="mb-2 flex h-12 items-center gap-2 rounded-field border border-base-300 px-3 focus-within:border-primary">
				<Search className="size-5 flex-none text-muted" aria-hidden />
				<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search items" className="w-full min-w-0 bg-transparent text-base outline-none" />
			</label>
			<ul className="h-[40dvh] overflow-y-auto">
				{hits.map((c) => (
					<li key={c.item} className={listRow}>
						<button type="button" role="checkbox" aria-checked={picked.includes(c.item)} onClick={() => toggle(c.item)} className="press flex min-h-14 w-full items-center gap-3 text-left">
							<Tick on={picked.includes(c.item)} />
							<span className="min-w-0 flex-1 text-base font-semibold leading-[1.7]">{c.my}</span>
							<span className="text-sm text-muted">{c.who}</span>
						</button>
					</li>
				))}
				{!hits.length && <li className="py-6 text-center text-[15px] text-muted">No emergency item found</li>}
			</ul>
		</Sheet>
	);
};
