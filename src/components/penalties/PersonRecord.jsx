import { useState } from "react";
import { useLateness, usePersonMistakes } from "../../queries/penalties";
import { formatBaht } from "../../utils/money";
import { dayLabel, monthLabel, shortDate } from "../employees/employeeLogic";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import PersonLates from "./PersonLates";
import { minutesText } from "./lateLogic";

const Card = ({ title, action, children }) => (
	<section className="mb-3 rounded-box bg-base-100 p-4 shadow-card">
		<div className="mb-2 flex items-center justify-between gap-2">
			<h3 className="text-[15px] font-semibold">{title}</h3>
			{action}
		</div>
		{children}
	</section>
);

// An employee's page, Absences: their lates and the warnings they read, word for word.
export const LatenessRecord = ({ person, url }) => {
	const data = useLateness().data;
	const [open, setOpen] = useState(false);
	const entry = data?.people.find((p) => p.employee_id === person.id);
	if (!entry || (!data.from && !entry.warnings.length)) return null;
	const count = entry.lates.filter((l) => !l.excused).length;
	return (
		<Card
			title="Lateness"
			action={
				data.from && (
					<Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
						See all
					</Button>
				)
			}>
			{data.from && (
				<p className="text-sm tabular-nums text-muted">
					Late {count} {count === 1 ? "time" : "times"} in 12 months · {entry.owes ? `owes ${minutesText(entry.owes)}` : "owes no time"}
				</p>
			)}
			{entry.warnings.map((w) => (
				<details key={`${w.date}${w.level}${w.nth}`} className="border-t border-base-300 py-2.5 first:border-0">
					<summary className="cursor-pointer text-sm font-semibold">
						{w.level === "long" && w.nth === 5 ? "Last warning" : "Warning"} · {dayLabel(w.date)} {w.withdrawn && <Badge>Withdrawn</Badge>}
						<span className="block text-xs font-normal text-muted">Read {shortDate(toBangkokDateString(new Date(w.read_at)))}</span>
					</summary>
					<p className="mt-2 whitespace-pre-line rounded-field bg-base-200 p-3 text-sm">{w.body}</p>
				</details>
			))}
			{open && <PersonLates person={person} url={url} entry={entry} onClose={() => setOpen(false)} />}
		</Card>
	);
};

// An employee's page, Pay: their share of each mistake.
export const MistakesRecord = ({ employeeId }) => {
	const shares = usePersonMistakes(employeeId).data ?? [];
	if (!shares.length) return null;
	return (
		<Card title="Mistakes">
			{shares.map((s) => (
				<div key={s.mistake.id} className="flex items-center justify-between gap-2 border-b border-base-300 py-2.5 last:border-0">
					<div>
						<div className="font-semibold">{s.mistake.what}</div>
						<div className="text-xs text-muted">
							{shortDate(s.mistake.happened_on)} · {monthLabel(s.pay_month.slice(0, 7))} payslip
						</div>
					</div>
					<span className="tabular-nums">{formatBaht(s.amount)}</span>
				</div>
			))}
		</Card>
	);
};
