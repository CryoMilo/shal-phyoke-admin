import { useState } from "react";
import { Search } from "lucide-react";
import { useT } from "../../i18n/language";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { matches } from "./buyingLogic";
import { Quiet, Tick, listRow } from "./parts";

// My own items first; everyone's are one tap further, with a search in any of the three languages.
// choices: [{ item, my, en, th, who }]. mine: my item ids.
export const PickSheet = ({ choices, mine = [], open, onOpenChange, onPick, busy, title }) => {
	const t = useT();
	const [q, setQ] = useState("");
	const [picked, setPicked] = useState([]);
	const [everyone, setEveryone] = useState(false);
	const close = (o) => {
		onOpenChange(o);
		if (!o) {
			setPicked([]);
			setQ("");
			setEveryone(false);
		}
	};
	const own = choices.filter((c) => mine.includes(c.item));
	const all = everyone || !own.length;
	const hits = all ? choices.filter((c) => matches(c, q)) : own;
	const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
	return (
		<Sheet
			open={open}
			onOpenChange={close}
			title={title}
			footer={
				<>
					<Button variant="danger" onClick={() => close(false)}>
						{t("cancel")}
					</Button>
					<Button disabled={!picked.length} loading={busy} onClick={() => onPick(picked, () => close(false))}>
						{picked.length ? t("sendItems", { n: picked.length }) : t("tickItems")}
					</Button>
				</>
			}>
			{all && (
				<label className="mb-2 flex h-12 items-center gap-2 rounded-field border border-base-300 px-3 focus-within:border-primary">
					<Search className="size-5 flex-none text-muted" aria-hidden />
					<input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="w-full min-w-0 bg-transparent text-base outline-none" />
				</label>
			)}
			<ul className={all ? "h-[40dvh] overflow-y-auto" : ""}>
				{hits.map((c) => (
					<li key={c.item} className={listRow}>
						<button type="button" role="checkbox" aria-checked={picked.includes(c.item)} onClick={() => toggle(c.item)} className="press flex min-h-14 w-full items-center gap-3 text-left">
							<Tick on={picked.includes(c.item)} />
							<span className="min-w-0 flex-1 text-base font-semibold leading-[1.7]">{c.my}</span>
							{all && <span className="text-sm text-muted">{c.who}</span>}
						</button>
					</li>
				))}
				{!hits.length && <li className="py-6 text-center text-[15px] text-muted">{t("noneFound")}</li>}
			</ul>
			{!all && <Quiet onClick={() => setEveryone(true)}>{t("everyonesItems")}</Quiet>}
		</Sheet>
	);
};
