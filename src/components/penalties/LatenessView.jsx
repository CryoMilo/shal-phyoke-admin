import { useState } from "react";
import { useLateDutyDone } from "../../queries/penalties";
import { toBangkokDateString } from "../../utils/dateUtils";
import { Group, PersonRow } from "../checkIns/dayParts";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";
import { DecideNote } from "./DecideNote";
import { TalkSheet } from "./LateSheets";
import PersonLates from "./PersonLates";
import { minutesText, owedText, toDecide, toDo } from "./lateLogic";

// Employees › Check-ins › Lateness (approved mockup 2026-12-24): what to do, and who owes time.
const LatenessView = ({ q, people, url }) => {
	const today = toBangkokDateString();
	const [talking, setTalking] = useState(null);
	const [openId, setOpenId] = useState(null);
	const done = useLateDutyDone();
	if (q.isError && !q.data) return <ErrorState title="Couldn’t load lateness" onRetry={q.refetch} />;
	if (!q.data) return <Skeleton lines={6} />;
	if (!q.data.from) return <p className="rounded-box bg-base-100 p-6 text-center text-sm text-muted shadow-card">Lateness is off. Switch it on in Settings › Staff check-in.</p>;

	const entries = q.data.people.filter((p) => people[p.employee_id]);
	const decide = toDecide(entries, today);
	const todo = toDo(entries, today);
	const owing = entries.filter((p) => p.owes > 0);
	const open = entries.find((p) => p.employee_id === openId);
	return (
		<>
			{decide.map((d) => (
				<DecideNote key={d.employeeId} name={people[d.employeeId].name} nth={d.late.nth} onClick={() => setOpenId(d.employeeId)} />
			))}
			<Group
				title="To do"
				items={todo}
				render={(t) => {
					const person = people[t.employeeId];
					return t.type === "talk" ? (
						<PersonRow key={t.employeeId + t.late.work_date} person={person} url={url(person)} sub={t.text} onClick={() => setTalking({ person, late: t.late })} />
					) : (
						<PersonRow
							key={t.employeeId + t.late.work_date}
							person={person}
							url={url(person)}
							sub={t.text}
							chevron={false}
							onClick={() => setOpenId(t.employeeId)}
							action={
								<Button
									size="sm"
									variant="secondary"
									aria-label={`Done: ${person.name}, ${t.text}`}
									loading={done.isPending && done.variables?.employeeId === t.employeeId && done.variables?.date === t.late.work_date}
									onClick={() => done.mutateAsync({ employeeId: t.employeeId, date: t.late.work_date }).catch(() => {})}>
									Done
								</Button>
							}
						/>
					);
				}}
			/>
			<Group
				title="Time owed"
				count={false}
				items={owing}
				render={(p) => (
					<PersonRow
						key={p.employee_id}
						person={people[p.employee_id]}
						url={url(people[p.employee_id])}
						sub={owedText(p, today)}
						chevron={false}
						onClick={() => setOpenId(p.employee_id)}
						end={<b className="text-[15px] tabular-nums">{minutesText(p.owes)}</b>}
					/>
				)}
			/>
			{!decide.length && !todo.length && !owing.length && <p className="rounded-box bg-base-100 p-6 text-center text-sm text-muted shadow-card">Nothing to do, and nobody owes time.</p>}
			{talking && <TalkSheet {...talking} onClose={() => setTalking(null)} />}
			{open && <PersonLates person={people[openId]} url={url(people[openId])} entry={open} onClose={() => setOpenId(null)} />}
		</>
	);
};

export default LatenessView;
