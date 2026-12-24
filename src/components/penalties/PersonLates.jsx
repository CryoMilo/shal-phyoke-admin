import { useState } from "react";
import { useExcuseLate } from "../../queries/penalties";
import { Avatar } from "../employees/Avatar";
import { dayLabel, shiftText } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { FormPage } from "../ui/FormPage";
import { DecideNote } from "./DecideNote";
import { ExcuseSheet } from "./LateSheets";
import { LEVELS, historyText, minutesText } from "./lateLogic";

const List = ({ title, children }) => (
	<section className="mb-3">
		<h3 className="mx-1 mb-1.5 text-[13.5px] font-semibold tabular-nums text-muted">{title}</h3>
		<div className="overflow-hidden rounded-box border border-base-300 bg-base-100">{children}</div>
	</section>
);
const LateRow = ({ late, sub, action, busy, onClick }) => (
	<div className="flex min-h-[56px] items-center gap-3 border-t border-base-200 px-4 py-2.5 first:border-0">
		<span className="min-w-0 flex-1">
			<span className="block text-[15px] font-semibold tabular-nums">
				{dayLabel(late.work_date).replace(",", "")} · {minutesText(late.minutes)}
			</span>
			<span className="block text-[13px] text-muted">{sub}</span>
		</span>
		<Button size="sm" variant="secondary" loading={busy} onClick={onClick}>
			{action}
		</Button>
	</div>
);

// One person's lates over 12 months, with Excuse and Undo. entry: their row of lateness_overview.
const PersonLates = ({ person, url, entry, onClose }) => {
	const [excusing, setExcusing] = useState(null);
	const undo = useExcuseLate();
	const counted = (level) => entry.lates.filter((l) => l.level === level && !l.excused);
	const excused = entry.lates.filter((l) => l.excused);
	const sixth = counted("long").find((l) => l.nth >= 6);
	// One pop-up at a time: the sheet takes the page's place, then gives it back.
	if (excusing) return <ExcuseSheet person={person} late={excusing} onClose={() => setExcusing(null)} />;
	return (
		<FormPage open onOpenChange={(o) => !o && onClose()} title={person.name}>
			<div className="mb-3 flex items-center gap-3">
				<Avatar person={person} url={url} />
				<div>
					<b className="text-[17px]">{person.name}</b>
					<p className="text-[13px] tabular-nums text-muted">{[shiftText(person), entry.owes ? `owes ${minutesText(entry.owes)}` : "owes no time"].filter(Boolean).join(" · ")}</p>
				</div>
			</div>
			{sixth && <DecideNote name={person.name} nth={sixth.nth} />}
			{["long", "mid", "small"].map((level) => {
				const lates = counted(level);
				return (
					lates.length > 0 && (
						<List key={level} title={`${LEVELS[level]} · ${lates.length} in 12 months`}>
							{lates.map((l) => (
								<LateRow key={l.work_date} late={l} sub={historyText(l)} action="Excuse" onClick={() => setExcusing(l)} />
							))}
						</List>
					)
				);
			})}
			{excused.length > 0 && (
				<List title="Excused">
					{excused.map((l) => (
						<LateRow
							key={l.work_date}
							late={l}
							sub={[l.reason && `“${l.reason}”`, l.excused_by].filter(Boolean).join(" · ")}
							action="Undo"
							busy={undo.isPending && undo.variables?.date === l.work_date}
							onClick={() => undo.mutateAsync({ employeeId: person.id, date: l.work_date, on: false }).catch(() => {})}
						/>
					))}
				</List>
			)}
			{!entry.lates.length && <p className="py-4 text-center text-sm text-muted">Not late in the last 12 months.</p>}
		</FormPage>
	);
};

export default PersonLates;
