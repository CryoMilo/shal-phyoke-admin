import { useMemo, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEmployees, usePhotoUrls } from "../../queries/employees";
import { useMonthTrips, useDeleteTrip, useTransferTrip } from "../../queries/trips";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import { Avatar } from "./Avatar";
import { dayLabel, monthLabel } from "./employeeLogic";
import { formatBaht } from "../../utils/money";
import { toBangkokDateString } from "../../utils/dateUtils";

const dayOf = (t) => toBangkokDateString(new Date(t.created_at));
const timeOf = (t) => new Date(t.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const sum = (ts, f) => ts.reduce((n, t) => n + Number(f(t) ?? 0), 0);

// Move a trip to someone else, or delete it (its orders stay).
const TripAction = ({ trip, kind, people, onClose }) => {
	const [to, setTo] = useState("");
	const transfer = useTransferTrip();
	const remove = useDeleteTrip();
	const move = kind === "move";
	const go = async () => {
		if (move) await transfer.mutateAsync({ id: trip.id, employeeId: to });
		else await remove.mutateAsync(trip.id);
		onClose();
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={move ? "Move trip" : "Delete trip?"}
			description={`${people[trip.employee_id]?.name ?? "Unknown"} · ${dayLabel(dayOf(trip))} ${timeOf(trip)} · ${formatBaht(trip.trip_fee)}`}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button variant={move ? "primary" : "danger"} disabled={move && !to} loading={transfer.isPending || remove.isPending} onClick={go}>
						{move ? "Move" : "Delete trip"}
					</Button>
				</>
			}>
			{move ? (
				<div className="grid grid-cols-2 gap-2">
					{Object.values(people)
						.filter((e) => e.is_active && e.id !== trip.employee_id)
						.map((e) => (
							<button
								key={e.id}
								type="button"
								aria-pressed={to === e.id}
								onClick={() => setTo(e.id)}
								className={`rounded-field border px-3 py-2.5 text-left text-sm ${to === e.id ? "border-base-content font-semibold" : "border-base-300"}`}>
								{e.name}
							</button>
						))}
				</div>
			) : (
				<p className="text-sm">The orders stay; only the trip and its fee go.</p>
			)}
		</Sheet>
	);
};

const TripsTab = () => {
	const [mode, setMode] = useState("today");
	const [day, setDay] = useState(toBangkokDateString);
	const [month, setMonth] = useState(() => toBangkokDateString().slice(0, 7));
	const [who, setWho] = useState(null);
	const [action, setAction] = useState(null);
	const period = mode === "today" ? day.slice(0, 7) : month;
	const q = useMonthTrips(new Date(`${period}-15T12:00:00Z`));
	const employees = useEmployees().data ?? [];
	const people = Object.fromEntries(employees.map((e) => [e.id, e]));
	const photos = usePhotoUrls(employees.map((e) => e.photo_path));

	const trips = useMemo(() => (q.data?.trips ?? []).filter((t) => (mode === "today" ? dayOf(t) === day : true)), [q.data, mode, day]);
	const byPerson = useMemo(() => {
		const m = {};
		for (const t of trips) (m[t.employee_id] ??= []).push(t);
		return Object.entries(m).sort((a, b) => sum(b[1], (t) => t.trip_fee) - sum(a[1], (t) => t.trip_fee));
	}, [trips]);
	const shown = who ? trips.filter((t) => t.employee_id === who) : trips;
	const days = Object.entries(
		shown.reduce((m, t) => {
			(m[dayOf(t)] ??= []).push(t);
			return m;
		}, {})
	).sort((a, b) => b[0].localeCompare(a[0]));

	const step = (n) => (mode === "today" ? setDay((d) => addDays(d, n)) : setMonth((m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7)));
	const today = toBangkokDateString();
	const atEnd = mode === "today" ? day >= today : month >= today.slice(0, 7);

	return (
		<>
			<div className="mb-3 flex flex-col gap-2.5 rounded-box bg-base-100 p-2.5 shadow-card sm:flex-row sm:items-center sm:justify-between">
				<Segmented
					options={[
						{ value: "today", label: "Today" },
						{ value: "month", label: "Month" },
					]}
					value={mode}
					onChange={(m) => (setMode(m), setWho(null))}
					className="sm:w-56"
				/>
				<div className="flex items-center justify-between gap-2">
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Earlier" onClick={() => step(-1)}>
						<ChevronLeft className="size-4" aria-hidden />
					</button>
					<b className="min-w-36 text-center">{mode === "today" ? (day === today ? `Today · ${dayLabel(day)}` : dayLabel(day)) : monthLabel(month)}</b>
					<button type="button" className="btn btn-sm btn-square btn-outline border-base-300" aria-label="Later" disabled={atEnd} onClick={() => step(1)}>
						<ChevronRight className="size-4" aria-hidden />
					</button>
				</div>
			</div>

			{q.isError ? (
				<ErrorState title="Couldn't load trips" onRetry={q.refetch} />
			) : q.isPending ? (
				<div className="rounded-box bg-base-100 shadow-card">
					<SkeletonRows count={4} />
				</div>
			) : (
				<>
					<div className="mx-1 mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
						<b className="text-2xl tabular-nums">{formatBaht(sum(trips, (t) => t.trip_fee))}</b>
						<span className="text-muted">
							{trips.length} trips · {sum(trips, (t) => t.order_count)} orders · {byPerson.length} {byPerson.length === 1 ? "person" : "people"}
						</span>
					</div>

					{byPerson.length > 0 && (
						<div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
							{byPerson.map(([id, ts]) => (
								<button
									key={id}
									type="button"
									aria-pressed={who === id}
									onClick={() => setWho((w) => (w === id ? null : id))}
									className={`flex flex-wrap items-center gap-2.5 rounded-box border-2 bg-base-100 p-3 text-left shadow-card ${who === id ? "border-base-content" : "border-transparent"}`}>
									<Avatar person={people[id] ?? { id, name: "?" }} url={photos[people[id]?.photo_path]} size="sm" />
									<span className="min-w-0 flex-1">
										<b className="block truncate">{people[id]?.name ?? "Unknown"}</b>
										<small className="text-xs text-muted">
											{ts.length} trips · {sum(ts, (t) => t.order_count)} orders
										</small>
									</span>
									<span className="font-bold tabular-nums max-md:w-full">{formatBaht(sum(ts, (t) => t.trip_fee))}</span>
								</button>
							))}
						</div>
					)}

					{!days.length ? (
						<p className="rounded-box bg-base-100 p-6 text-center text-sm text-muted shadow-card">No trips {mode === "today" ? "on this day" : "this month"}. Trips are recorded on the POS.</p>
					) : (
						days.map(([d, ts]) => (
							<section key={d} className="mb-3 overflow-hidden rounded-box bg-base-100 shadow-card">
								<div className="flex justify-between border-b border-base-300 px-4 py-2.5 text-sm font-semibold">
									<span>{dayLabel(d)}</span>
									<span className="tabular-nums">
										{ts.length} trips · {formatBaht(sum(ts, (t) => t.trip_fee))}
									</span>
								</div>
								{ts.map((t) => {
									const p = people[t.employee_id];
									return (
										<div key={t.id} className="flex items-center gap-3 border-b border-base-300 px-4 py-2.5 last:border-0">
											<span className="w-11 shrink-0 text-xs tabular-nums text-muted">{timeOf(t)}</span>
											<Avatar person={p ?? { id: t.employee_id, name: "?" }} url={photos[p?.photo_path]} size="xs" />
											<span className="min-w-0 flex-1">
												<span className="block text-sm font-medium">{p?.name ?? "Unknown"}</span>
												<span className="block truncate text-xs text-muted">
													{(t.orders ?? []).map((o) => `#${o.order_number}${o.customer_name ? ` ${o.customer_name}` : ""}`).join(" · ") || `${t.order_count} orders`}
												</span>
											</span>
											<span className="tabular-nums">{formatBaht(t.trip_fee)}</span>
											<button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Move trip" onClick={() => setAction({ trip: t, kind: "move" })}>
												<ArrowLeftRight className="size-4" aria-hidden />
											</button>
											<button type="button" className="btn btn-ghost btn-sm btn-square text-error-content" aria-label="Delete trip" onClick={() => setAction({ trip: t, kind: "delete" })}>
												<X className="size-4" aria-hidden />
											</button>
										</div>
									);
								})}
							</section>
						))
					)}
				</>
			)}
			{action && <TripAction {...action} people={people} onClose={() => setAction(null)} />}
		</>
	);
};

export default TripsTab;
