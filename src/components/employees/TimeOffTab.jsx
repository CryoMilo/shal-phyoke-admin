import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEmployees, useTimeOff, useWaitingTimeOff, usePhotoUrls } from "../../queries/employees";
import { useStaffAccess } from "../../queries/settings";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { ErrorState } from "../ui/ErrorState";
import { Avatar } from "./Avatar";
import TimeOffForm from "./TimeOffForm";
import DecideDialog from "./DecideDialog";
import { dayLabel, groupRequests, lengthLabel, monthLabel, requestDates, shiftMonth, thisMonth } from "./employeeLogic";
import { daysInMonth, isPerfectMonth } from "../../utils/payslip";
import { toBangkokDateString } from "../../utils/dateUtils";
import { DEFAULT_OPENING_DAYS } from "../../constants";

const NONE = [];
const ago = (ts) => (ts ? new Date(ts).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

// A face on the calendar: solid day-off, red ring absence, faded waiting, ½ half day.
const Face = ({ row, person, url }) => (
	<span className="relative" title={`${person?.name ?? ""} · ${row.kind === "absent" ? "absent" : "day-off"}${row.status === "waiting" ? " (waiting)" : ""}`}>
		<Avatar
			person={person}
			url={url}
			size="xs"
			className={`${row.status === "waiting" ? "opacity-45 outline-2 outline-dashed outline-warning" : ""} ${row.kind === "absent" ? "outline-2 outline-error outline-offset-1" : ""}`}
		/>
		{Number(row.points) === 0.5 && (
			<span className="absolute -right-1 -bottom-1 flex size-3 items-center justify-center rounded-full border border-base-300 bg-base-100 text-[8px] font-bold">½</span>
		)}
	</span>
);

const TimeOffTab = () => {
	const [month, setMonth] = useState(thisMonth);
	const [picked, setPicked] = useState(toBangkokDateString());
	const [adding, setAdding] = useState(false);
	const [deciding, setDeciding] = useState(null);
	const employees = useEmployees().data ?? NONE;
	const waitingQ = useWaitingTimeOff();
	const monthQ = useTimeOff(month);
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));
	const rows = (monthQ.data ?? []).filter((r) => r.status !== "declined");
	const waiting = groupRequests(waitingQ.data ?? []);

	const byDay = useMemo(() => {
		const m = {};
		for (const r of rows) (m[r.absence_date] ??= []).push(r);
		return m;
	}, [rows]);

	// Who's been off this month, and whether they're still on track for the reward.
	const perPerson = useMemo(() => {
		const m = {};
		for (const r of rows) if (r.status === "approved") (m[r.employee_id] ??= []).push(r);
		return employees
			.filter((e) => e.is_active)
			.map((e) => ({ e, rows: m[e.id] ?? [] }))
			.sort((a, b) => b.rows.length - a.rows.length || a.e.name.localeCompare(b.e.name));
	}, [rows, employees]);

	const [y, mo] = month.split("-").map(Number);
	const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7; // Monday first
	const days = Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
	const today = toBangkokDateString();
	const dayRows = byDay[picked] ?? [];

	return (
		<div className="grid items-start gap-4 lg:grid-cols-[380px_1fr]">
			<div>
				<h3 className="mx-1 mb-2 text-[15px] font-semibold">Waiting for you · {waiting.length}</h3>
				<div className="overflow-hidden rounded-box bg-base-100 shadow-card">
					{waitingQ.isError ? (
						<ErrorState title="Couldn't load requests" onRetry={waitingQ.refetch} />
					) : !waiting.length ? (
						<p className="p-5 text-center text-sm text-muted">No requests waiting.</p>
					) : (
						waiting.map((g) => {
							const p = people[g.first.employee_id];
							const clash = g.rows.flatMap((r) =>
								(byDay[r.absence_date] ?? []).filter((o) => o.employee_id !== r.employee_id && o.status === "approved").map((o) => people[o.employee_id]?.name)
							);
							return (
								<div key={g.key} className="border-b border-base-300 p-4 last:border-0">
									<div className="flex items-center gap-2.5">
										<Avatar person={p} url={photos[p?.photo_path]} size="sm" />
										<div className="min-w-0">
											<div className="font-semibold">{p?.name}</div>
											<div className="text-xs text-muted">Asked {ago(g.first.requested_at ?? g.first.created_at)}</div>
										</div>
									</div>
									<div className="mt-2.5 font-bold">{requestDates(g)}</div>
									{g.first.reason && <div className="mb-2 text-[13px] text-muted">“{g.first.reason}”</div>}
									{clash.length > 0 && (
										<div className="mb-2.5 inline-block rounded-lg bg-warning/25 px-2 py-1 text-xs text-warning-content">
											{[...new Set(clash)].join(", ")} {new Set(clash).size === 1 ? "is" : "are"} also off
										</div>
									)}
									<div className="flex gap-2 [&>*]:flex-1">
										<Button size="sm" variant="secondary" onClick={() => setDeciding({ g, d: "declined" })}>
											Decline
										</Button>
										<Button size="sm" onClick={() => setDeciding({ g, d: "approved" })}>
											Approve
										</Button>
									</div>
								</div>
							);
						})
					)}
				</div>

				<h3 className="mx-1 mt-5 mb-2 text-[15px] font-semibold">{monthLabel(month)} · per person</h3>
				<div className="rounded-box bg-base-100 px-4 py-1 shadow-card">
					{perPerson.map(({ e, rows: rs }) => {
						const off = rs.filter((r) => r.kind === "day_off").reduce((n, r) => n + Number(r.points), 0);
						const absent = rs.filter((r) => r.kind === "absent").reduce((n, r) => n + Number(r.points), 0);
						const deducted = rs.filter((r) => r.deducted).reduce((n, r) => n + Number(r.points), 0);
						const joined = e.hire_date?.startsWith(month) && e.hire_date.slice(8) !== "01";
						return (
							<div key={e.id} className="flex items-center gap-2.5 border-b border-base-300 py-2 last:border-0">
								<Avatar person={e} url={photos[e.photo_path]} size="xs" />
								<div className="min-w-0 flex-1">
									<div className="text-sm">{e.name}</div>
									<div className="text-xs text-muted">
										{rs.length ? [off && `${off} off`, absent && `${absent} absent`, `${deducted} deducted`].filter(Boolean).join(" · ") : "Nothing yet"}
									</div>
								</div>
								{!joined && isPerfectMonth(rs) ? <Badge tone="success">On track · ฿1,000</Badge> : <Badge>No reward</Badge>}
							</div>
						);
					})}
				</div>
			</div>

			<div className="rounded-box bg-base-100 shadow-card">
				<div className="flex items-center gap-2 p-3">
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
						<ChevronLeft className="size-4" aria-hidden />
					</button>
					<b className="flex-1 text-center">{monthLabel(month)}</b>
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
						<ChevronRight className="size-4" aria-hidden />
					</button>
					<Button size="sm" onClick={() => setAdding(true)}>
						<Plus className="size-4" aria-hidden /> Add
					</Button>
				</div>
				{monthQ.isError ? (
					<ErrorState title="Couldn't load the month" onRetry={monthQ.refetch} />
				) : (
					<div className="grid grid-cols-7 gap-1 px-2 pb-3 sm:gap-1.5 sm:px-4">
						{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
							<div key={d} className="text-center text-xs font-semibold text-muted">
								{d}
							</div>
						))}
						{Array.from({ length: lead }, (_, i) => (
							<div key={`b${i}`} />
						))}
						{days.map((d) => {
							const closed = !openingDays.includes(new Date(`${d}T12:00:00Z`).getUTCDay());
							const rs = byDay[d] ?? [];
							const free = rs.some((r) => r.status === "approved" && !r.deducted);
							return (
								<button
									key={d}
									type="button"
									onClick={() => setPicked(d)}
									aria-label={`${dayLabel(d)}: ${rs.length} off`}
									className={`flex aspect-square min-w-0 flex-col gap-0.5 overflow-hidden rounded-lg border p-1 text-left sm:p-1.5 ${
										picked === d ? "border-base-content" : "border-base-300"
									} ${closed ? "bg-base-200 text-muted" : "bg-base-100"}`}>
									<span className={`flex size-5 items-center justify-center rounded-full text-xs font-bold ${d === today ? "bg-base-content text-base-100" : ""}`}>
										{Number(d.slice(8))}
									</span>
									<span className="flex flex-wrap gap-0.5 max-sm:[&_img]:hidden">
										{rs.slice(0, 4).map((r) => (
											<Face key={r.id} row={r} person={people[r.employee_id]} url={photos[people[r.employee_id]?.photo_path]} />
										))}
									</span>
									{free && <span className="text-[9px] font-bold text-success-content max-sm:hidden">FREE</span>}
								</button>
							);
						})}
					</div>
				)}
				<div className="flex flex-wrap gap-3.5 px-4 pb-3 text-xs text-muted">
					<span>Photo: day-off</span>
					<span className="text-error-content">Red ring: absent</span>
					<span>Faded: waiting</span>
					<span className="font-bold text-success-content">FREE: not taken off pay</span>
					<span>Grey day: shop closed</span>
				</div>
				<div className="border-t border-base-300 px-4 pt-3 pb-4">
					<h4 className="mb-1.5 text-sm font-semibold">{dayLabel(picked)}</h4>
					{!dayRows.length ? (
						<p className="text-[13px] text-muted">Everyone is in.</p>
					) : (
						dayRows.map((r) => {
							const p = people[r.employee_id];
							return (
								<div key={r.id} className="flex items-center gap-2.5 py-1.5">
									<Avatar person={p} url={photos[p?.photo_path]} size="xs" />
									<div className="min-w-0 flex-1 text-sm">
										{p?.name}
										<div className="text-xs text-muted">
											{r.kind === "absent" ? "Absent" : "Day-off"} · {lengthLabel(r.points).toLowerCase()}
											{r.reason ? ` · “${r.reason}”` : ""}
											{r.status === "approved" ? (r.deducted ? " · taken off pay" : " · not taken off pay") : ""}
										</div>
									</div>
									{r.status === "waiting" ? <Badge tone="warning">Waiting</Badge> : r.kind === "absent" ? <Badge>Absent</Badge> : <Badge tone="success">Approved</Badge>}
								</div>
							);
						})
					)}
				</div>
			</div>

			<TimeOffForm open={adding} onOpenChange={setAdding} employees={employees.filter((e) => e.is_active)} defaultDate={picked} />
			{deciding && <DecideDialog group={deciding.g} decision={deciding.d} name={people[deciding.g.first.employee_id]?.name ?? ""} onClose={() => setDeciding(null)} />}
		</div>
	);
};

export default TimeOffTab;
