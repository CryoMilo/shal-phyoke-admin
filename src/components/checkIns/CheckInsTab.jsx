import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import { useCheckInDay, useCheckInPhotos, useMissingOut, useOffOn, useWaitingCheckIns } from "../../queries/checkIns";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { useLateness } from "../../queries/penalties";
import { toBangkokDateString } from "../../utils/dateUtils";
import { dayLabel, shiftText } from "../employees/employeeLogic";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Segmented } from "../ui/Segmented";
import { Skeleton } from "../ui/Skeleton";
import { ExcuseSheet } from "../penalties/LateSheets";
import LatenessView from "../penalties/LatenessView";
import { minutesText } from "../penalties/lateLogic";
import { AddTimeSheet, DecideSheet, EditTimesSheet, PhotoSheet } from "./CheckInSheets";
import { Group, PersonRow } from "./dayParts";
import { groupDay, helperName, timeOf } from "./checkInLogic";

const NONE = [];
const stepDay = (date, n) => toBangkokDateString(new Date(new Date(`${date}T12:00:00+07:00`).getTime() + n * 864e5));

const added = (row) => row?.added && [`Added by ${row.decided_name ?? "an admin"}`, row.note].filter(Boolean).join(" · ");
// A day an admin changed, with the times first recorded.
const edited = (a, b) => {
	const row = [b, a].find((r) => r?.was);
	if (!row) return null;
	const was = [a, b].filter(Boolean).map((r) => timeOf(r.was ?? r.at)).join("–");
	return [`Edited by ${row.decided_name ?? "an admin"}`, `was ${was}`, row.note].filter(Boolean).join(" · ");
};

const LateTag = ({ late }) =>
	late && (late.excused ? <Badge>Excused</Badge> : <Badge tone={late.level === "long" ? "error" : "warning"}>{minutesText(late.minutes)} late</Badge>);

// Employees › Check-ins (approved mockups 2026-12-24): what needs an admin first, then the day; and lateness.
const CheckInsTab = () => {
	const today = toBangkokDateString();
	const [view, setView] = useState("day");
	const [date, setDate] = useState(today);
	const [deciding, setDeciding] = useState(null);
	const [adding, setAdding] = useState(null);
	const [excusing, setExcusing] = useState(null);
	const [viewing, setViewing] = useState(null);
	const [editing, setEditing] = useState(null);
	const employeesQ = useEmployees();
	const employees = employeesQ.data ?? NONE;
	const dayQ = useCheckInDay(date);
	const offQ = useOffOn(date);
	const waitingQ = useWaitingCheckIns();
	const missingQ = useMissingOut();
	const latenessQ = useLateness(); // the day still shows without it
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const checkInPhotos = useCheckInPhotos([...(dayQ.data ?? NONE), ...(waitingQ.data ?? NONE)].map((r) => r.photo_path));
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const queries = [employeesQ, dayQ, offQ, waitingQ, missingQ];
	const failed = queries.filter((q) => q.isError && !q.data);
	const isToday = date === today;
	const url = (p) => photos[p.photo_path];

	const entries = Object.fromEntries((latenessQ.data?.people ?? NONE).map((p) => [p.employee_id, p]));
	const lateOn = (person) => entries[person.id]?.lates.find((l) => l.work_date === date);
	// A late person opens the excuse sheet.
	const lateTap = (person) => {
		const late = lateOn(person);
		return late && { onClick: () => setExcusing({ person, late }), chevron: false };
	};
	const autoText = (person) => {
		const auto = isToday && entries[person.id]?.auto;
		return auto && `${auto.date === stepDay(today, -1) ? "Yesterday" : dayLabel(auto.date)}: checked out by the app, ${timeOf(auto.at)}`;
	};

	const helped = (row) => (row?.photo_path || row?.helped_by) && `Photo from ${helperName(row, people)}`;
	// The day's rows open their photo; both of them when they were helped in and out.
	const photoOf = (person, ...rows) => {
		const withPhoto = rows.filter((r) => r?.photo_path);
		return withPhoto.length ? { url: checkInPhotos[withPhoto[0].photo_path], onOpen: () => setViewing({ person, rows: withPhoto }) } : undefined;
	};

	const editButton = (person, first, last) => (
		<button type="button" aria-label={`Edit ${person.name}’s times`} className="btn btn-square btn-ghost size-11 -mr-2 press" onClick={() => setEditing({ person, date, first, last })}>
			<Pencil size={16} className="text-muted" aria-hidden />
		</button>
	);

	const askText = (row) => {
		const when = `${row.work_date === date ? "" : `${dayLabel(row.work_date)} `}${timeOf(row.at)}`;
		if (helped(row)) return `${row.kind === "out" ? `Check-out photo from ${helperName(row, people)}` : helped(row)}, ${when}`;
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
							photo={row.photo_path ? { url: checkInPhotos[row.photo_path] } : undefined}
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
							photo={photoOf(person, row)}
							action={editButton(person, row)}
							sub={edited(row) || added(row) || helped(row) || shiftText(person)}
							{...lateTap(person)}
							end={
								<>
									<LateTag late={lateOn(person)} />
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
							photo={photoOf(person, a, b)}
							action={editButton(person, a, b)}
							sub={edited(a, b) || added(b) || added(a) || helped(b) || helped(a) || shiftText(person)}
							{...lateTap(person)}
							end={
								<>
									<LateTag late={lateOn(person)} />
									{b.via === "auto" && <Badge tone="warning">Auto</Badge>}
									<b className="text-[15px] tabular-nums">
										{timeOf(a.at)}–{timeOf(b.at)}
									</b>
								</>
							}
						/>
					)}
				/>
				<Group
					title={isToday ? "Not in yet" : "Not in"}
					items={g.notIn}
					render={({ person }) => (
						<PersonRow key={person.id} person={person} url={url(person)} sub={autoText(person) || shiftText(person)} end={autoText(person) && <Badge tone="warning">Auto</Badge>} />
					)}
				/>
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
	const dayView = () => (
		<>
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
		</>
	);
	return (
		<div className="mx-auto max-w-xl">
			<Segmented
				options={[
					{ value: "day", label: "Day" },
					{ value: "lateness", label: "Lateness" },
				]}
				value={view}
				onChange={setView}
				className="mb-3"
			/>
			{view === "lateness" ? <LatenessView q={latenessQ} people={people} url={url} /> : dayView()}
			{deciding && <DecideSheet {...deciding} people={people} photoUrl={checkInPhotos[deciding.row.photo_path]} onClose={() => setDeciding(null)} />}
			{viewing && <PhotoSheet {...viewing} people={people} urls={checkInPhotos} onClose={() => setViewing(null)} />}
			{adding && <AddTimeSheet start={adding} employees={employees.filter((e) => e.is_active || e.id === adding.employeeId)} onClose={() => setAdding(null)} />}
			{editing && <EditTimesSheet {...editing} onClose={() => setEditing(null)} />}
			{excusing && <ExcuseSheet {...excusing} onClose={() => setExcusing(null)} />}
		</div>
	);
};

export default CheckInsTab;
