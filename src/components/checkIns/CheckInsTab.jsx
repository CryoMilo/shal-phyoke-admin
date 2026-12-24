import { useId, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useCheckInDay, useMissingOut, useOffOn, useWaitingCheckIns } from "../../queries/checkIns";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Avatar } from "../employees/Avatar";
import { dayLabel, shiftText } from "../employees/employeeLogic";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";
import { AddTimeSheet, DecideSheet } from "./CheckInSheets";
import { groupDay, timeOf } from "./checkInLogic";

const NONE = [];
const stepDay = (date, n) => toBangkokDateString(new Date(new Date(`${date}T12:00:00+07:00`).getTime() + n * 864e5));

const Group = ({ title, items, render }) => {
	const id = useId();
	if (!items.length) return null;
	return (
		<section aria-labelledby={id} className="mb-3">
			<h3 id={id} className="mx-1 mb-1.5 text-[13.5px] font-semibold text-muted">
				{title} · {items.length}
			</h3>
			<div className="overflow-hidden rounded-box bg-base-100 shadow-card">{items.map(render)}</div>
		</section>
	);
};

const PersonRow = ({ person, url, sub, end, onClick }) => {
	const body = (
		<>
			<Avatar person={person} url={url} size="sm" />
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-semibold">{person.name}</span>
				{sub && <span className="block text-[13px] tabular-nums text-muted">{sub}</span>}
			</span>
			{end}
			{onClick && <ChevronRight size={18} className="shrink-0 text-base-content/30" aria-hidden />}
		</>
	);
	const look = "flex min-h-[52px] w-full items-center gap-3 border-t border-base-200 px-4 py-2 text-left first:border-0";
	return onClick ? (
		<button type="button" onClick={onClick} className={`press outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${look}`}>
			{body}
		</button>
	) : (
		<div className={look}>{body}</div>
	);
};

const added = (row) => row?.via === "admin" && row.wifi_ok === null && [`Added by ${row.decided_name ?? "an admin"}`, row.note].filter(Boolean).join(" · ");

// Employees › Check-ins (approved mockup 2026-12-24): what needs an admin first, then the day.
const CheckInsTab = () => {
	const today = toBangkokDateString();
	const [date, setDate] = useState(today);
	const [deciding, setDeciding] = useState(null);
	const [adding, setAdding] = useState(null);
	const employeesQ = useEmployees();
	const employees = employeesQ.data ?? NONE;
	const dayQ = useCheckInDay(date);
	const offQ = useOffOn(date);
	const waitingQ = useWaitingCheckIns();
	const missingQ = useMissingOut();
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const queries = [employeesQ, dayQ, offQ, waitingQ, missingQ];
	const failed = queries.filter((q) => q.isError && !q.data);
	const isToday = date === today;
	const url = (p) => photos[p.photo_path];

	const askText = (row) => {
		const when = `${row.work_date === date ? "" : `${dayLabel(row.work_date)} `}${timeOf(row.at)}`;
		if (!row.other_phone) return `Asked to check ${row.kind}, ${when}`;
		return `Asked on ${people[row.phone_owner] ? `${people[row.phone_owner].name}’s` : "another"} phone, ${when}`;
	};

	const list = () => {
		if (failed.length) return <ErrorState title="Couldn’t load check-ins" onRetry={() => failed.forEach((q) => q.refetch())} />;
		if (queries.some((q) => !q.data)) return <Skeleton lines={6} />;
		const g = groupDay({ date, today, employees, rows: dayQ.data, off: offQ.data, waiting: waitingQ.data, missing: missingQ.data });
		return (
			<>
				<Group
					title="Waiting for you"
					items={g.waiting}
					render={({ type, row, person }) => (
						<PersonRow
							key={row.id ?? `${row.employee_id}${row.work_date}`}
							person={person}
							url={url(person)}
							sub={type === "ask" ? askText(row) : `No check-out on ${dayLabel(row.work_date)}`}
							onClick={() => (type === "ask" ? setDeciding({ row, person }) : setAdding({ employeeId: row.employee_id, kind: "out", date: row.work_date }))}
						/>
					)}
				/>
				<Group
					title="In"
					items={g.in}
					render={({ person, in: row }) => (
						<PersonRow
							key={person.id}
							person={person}
							url={url(person)}
							sub={added(row) || shiftText(person)}
							end={
								<>
									{row.via === "location" && <Badge tone="warning">Location only</Badge>}
									{!isToday && <Badge tone="warning">No check-out</Badge>}
									<b className="text-[15px] tabular-nums">{timeOf(row.at)}</b>
								</>
							}
						/>
					)}
				/>
				<Group
					title="Out"
					items={g.out}
					render={({ person, in: a, out: b }) => (
						<PersonRow
							key={person.id}
							person={person}
							url={url(person)}
							sub={added(b) || added(a) || shiftText(person)}
							end={
								<>
									{[a, b].some((r) => r.via === "location") && <Badge tone="warning">Location only</Badge>}
									<b className="text-[15px] tabular-nums">
										{timeOf(a.at)}–{timeOf(b.at)}
									</b>
								</>
							}
						/>
					)}
				/>
				<Group title={isToday ? "Not in yet" : "Not in"} items={g.notIn} render={({ person }) => <PersonRow key={person.id} person={person} url={url(person)} sub={shiftText(person)} />} />
				<Group
					title={isToday ? "Off today" : "Off"}
					items={g.off}
					render={({ person, row }) => (
						<PersonRow
							key={person.id}
							person={person}
							url={url(person)}
							sub={row.kind === "absent" ? "Absent" : "Day-off"}
							end={row.kind === "day_off" && <Badge tone="success">Approved</Badge>}
						/>
					)}
				/>
			</>
		);
	};

	const square = "btn btn-square btn-sm size-10 border-base-300 bg-base-100 press";
	return (
		<div className="mx-auto max-w-xl">
			<div className="mb-3.5 flex items-center gap-2">
				<button type="button" aria-label="Previous day" className={square} onClick={() => setDate(stepDay(date, -1))}>
					<ChevronLeft size={18} />
				</button>
				<b className="flex-1 text-center text-[15px] tabular-nums">
					{isToday && "Today · "}
					{dayLabel(date)}
				</b>
				<button type="button" aria-label="Next day" disabled={isToday} className={square} onClick={() => setDate(stepDay(date, 1))}>
					<ChevronRight size={18} />
				</button>
				<Button size="sm" onClick={() => setAdding({ date })}>
					<Plus size={16} aria-hidden /> Add
				</Button>
			</div>
			{list()}
			{deciding && <DecideSheet {...deciding} people={people} onClose={() => setDeciding(null)} />}
			{adding && <AddTimeSheet start={adding} employees={employees.filter((e) => e.is_active || e.id === adding.employeeId)} onClose={() => setAdding(null)} />}
		</div>
	);
};

export default CheckInsTab;
