import { useState } from "react";
import { useMyLateness, useReadWarning } from "../../queries/penalties";
import { toBangkokDateString } from "../../utils/dateUtils";
import { timeOf } from "../checkIns/checkInLogic";
import { dayLabel } from "../employees/employeeLogic";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";
import { minutesText } from "./lateLogic";

const Card = ({ title, end, children }) => (
	<section className="mb-3 rounded-box bg-base-100 p-4 shadow-card">
		<div className="mb-1 flex items-center justify-between gap-2">
			<h3 className="text-[15px] font-semibold">{title}</h3>
			{end}
		</div>
		{children}
	</section>
);
const Line = ({ label, value }) => (
	<div className="flex justify-between gap-3 border-b border-base-300 py-2.5 text-[15px] last:border-0">
		<span>{label}</span>
		<b className="tabular-nums">{value}</b>
	</div>
);
const Todo = ({ title, sub, end }) => (
	<div className="flex items-center gap-3 border-b border-base-300 py-2.5 last:border-0">
		<span className="min-w-0 flex-1">
			<span className="block text-[15px] font-semibold">{title}</span>
			<span className="block text-[13px] tabular-nums text-muted">{sub}</span>
		</span>
		{end}
	</div>
);
const day = (ymd) => dayLabel(ymd).replace(",", "");
const CLEAN = { alley: "Clean the back alley, alone", fans: "Clean the wall mounted fans, alone", fridge: "Clean the fridge and the grease filter, alone" };

// What they see is kept word for word once they say they have read it.
const WarningSheet = ({ warning, onClose }) => {
	const read = useReadWarning();
	const go = async () => {
		await read.mutateAsync({ date: warning.date, nth: warning.nth }).catch(() => {}); // the shared handler has shown the error
		onClose();
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={warning.last ? "Last warning" : "Written warning"}
			description={new Date(`${warning.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(",", "")}
			footer={
				<Button loading={read.isPending} onClick={go}>
					I have read this
				</Button>
			}>
			<div className="space-y-3 rounded-box bg-base-200 p-4 text-[15px] leading-relaxed">
				{warning.text.split("\n\n").map((p) => (
					<p key={p} className="whitespace-pre-line">
						{p}
					</p>
				))}
			</div>
		</Sheet>
	);
};

// My Profile, under Today (approved mockup 2026-12-24): only their own. Nothing while lateness is off.
const MyLateness = () => {
	const me = useMyLateness().data;
	const [reading, setReading] = useState(null);
	if (!me) return null;
	const today = toBangkokDateString();
	const yesterday = toBangkokDateString(new Date(new Date(`${today}T12:00:00+07:00`).getTime() - 864e5));

	const todo = (me.warnings.length > 0 || me.duties.length > 0) && (
		<Card key="todo" title="For you to do">
			{me.warnings.map((w) => (
				<Todo
					key={w.date}
					title="Read your warning"
					sub={`Late ${minutesText(w.minutes)} on ${day(w.date)}`}
					end={
						<Button size="sm" onClick={() => setReading(w)}>
							Read
						</Button>
					}
				/>
			))}
			{me.duties.map((d) =>
				d.duty === "cleanup" ? (
					<Todo key={d.date} title="Closing cleanup" sub={`Every shift until ${day(d.until)}`} />
				) : (
					<Todo key={d.date} title={CLEAN[d.duty]} sub="During your shift. An admin ticks it off." />
				),
			)}
		</Card>
	);
	const counts = (
		<Card key="counts" title="Lateness">
			<Line label={`Up to 10 min · ${new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}`} value={me.small} />
			<Line label="Over 45 min · 12 months" value={me.long} />
			<Line label="Time you owe" value={minutesText(me.owes)} />
			{me.small === 3 && <p className="mt-1 text-[13px] text-muted">Late 3 times this month. Next time is closing cleanup for 3 days.</p>}
		</Card>
	);
	return (
		<>
			{me.auto && (
				<Card title={me.auto.date === yesterday ? "Yesterday" : day(me.auto.date)} end={<Badge tone="warning">Auto</Badge>}>
					<Line label="Checked out for you" value={timeOf(me.auto.at)} />
					<p className="mt-1 text-[13px] text-muted">You didn’t check out, so you owe 30 minutes. If you worked later, tell an admin.</p>
				</Card>
			)}
			{me.warnings.length ? [todo, counts] : [counts, todo]}
			{reading && <WarningSheet warning={reading} onClose={() => setReading(null)} />}
		</>
	);
};

export default MyLateness;
