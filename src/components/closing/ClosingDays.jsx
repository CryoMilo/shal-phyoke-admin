import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useClosingItems, useClosingReports, useClosingSheet } from "../../queries/closing";
import { useStaffAccess } from "../../queries/settings";
import { DEFAULT_OPENING_DAYS } from "../../constants";
import { DESKTOP, useMediaQuery } from "../../hooks/useMediaQuery";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { SkeletonRows } from "../ui/Skeleton";
import ClosingForm from "./ClosingForm";
import { STATES, columnLabel, dayLabel, rangeLabel, savedLine, shopDay, stepDay, weekAfter, weekBefore, weekDays, weekStart } from "./closingLogic";

const card = "overflow-hidden rounded-box bg-base-100 shadow-card";
const Loading = () => (
	<div className={`${card} px-4`}>
		<SkeletonRows count={8} />
	</div>
);

// "11 ကျန်", with the app's number small underneath. What is left stands out; what ran out is quiet.
const Result = ({ line, className = "" }) => (
	<>
		<span className={`block whitespace-nowrap leading-[1.7] ${className} ${line.state === "left" ? "font-semibold" : "text-muted"}`}>
			{line.amount && (
				<b className="font-semibold tabular-nums text-base-content">
					{line.amount}
					{line.unit && ` ${line.unit}`}{" "}
				</b>
			)}
			{STATES[line.state]}
		</span>
		{line.app != null && <span className="block text-xs tabular-nums text-muted">App {line.app}</span>}
	</>
);

// Phones: one day at a time, a row per item.
const DayRows = ({ day, setDay, today, openingDays, onEdit }) => {
	const { data: sheet, error, refetch } = useClosingSheet(day);
	const back = stepDay(day, -1, openingDays, today);
	const next = stepDay(day, 1, openingDays, today);
	const lines = Object.fromEntries((sheet?.report?.lines ?? []).map((l) => [l.id, l]));
	return (
		<div className="mx-auto max-w-xl">
			<div className="mb-3 flex items-center justify-between">
				<Button variant="ghost" className="!w-12 !px-0" aria-label="Day before" onClick={() => setDay(back)}>
					<ChevronLeft className="size-6 shrink-0" aria-hidden />
				</Button>
				<h2 className="text-lg font-semibold">{dayLabel(day)}</h2>
				<Button variant="ghost" className="!w-12 !px-0" aria-label="Next day" disabled={!next} onClick={() => setDay(next)}>
					<ChevronRight className="size-6 shrink-0" aria-hidden />
				</Button>
			</div>
			{error && !sheet ? (
				<ErrorState title="Couldn't load this day" onRetry={refetch} />
			) : !sheet ? (
				<Loading />
			) : !sheet.report ? (
				<div className={`${card} px-4 py-8 text-center`}>
					<p className="text-base font-semibold">Not filled in</p>
					<p className="mb-4 mt-1 text-sm text-muted">{day === today ? "Nobody has saved a report yet today." : "Nobody saved a report that day."}</p>
					<Button variant="secondary" onClick={() => onEdit(day)}>
						Fill it in
					</Button>
				</div>
			) : (
				<>
					<div className="mx-1 mb-2 flex items-center justify-between gap-3 text-sm text-muted">
						<span>{savedLine(sheet.report, day)}</span>
						<Button variant="secondary" size="sm" onClick={() => onEdit(day)}>
							Edit
						</Button>
					</div>
					<ul className={card}>
						{/* An item added today after the report was saved has no line yet. */}
						{sheet.items.filter((i) => lines[i.id]).map((i) => (
							<li key={i.id} className="flex min-h-[58px] items-center gap-3 border-b border-base-200 px-4 py-1.5 last:border-0">
								<span className="min-w-0 flex-1 text-base font-semibold leading-[1.7]">{i.name}</span>
								<span className="flex-none text-right">
									<Result line={lines[i.id]} className="text-base" />
								</span>
							</li>
						))}
					</ul>
				</>
			)}
		</div>
	);
};

// Computers: a week, like the spreadsheet it replaces. Tap a date to correct it.
const WeekTable = ({ end, openingDays, onEdit }) => {
	const items = useClosingItems();
	const reports = useClosingReports(weekStart(end), end);
	if (items.error || reports.error) return <ErrorState title="Couldn't load the reports" onRetry={() => (items.refetch(), reports.refetch())} />;
	if (!items.data || !reports.data) return <Loading />;
	const byDay = Object.fromEntries(reports.data.map((r) => [r.day, { ...r, line: Object.fromEntries(r.lines.map((l) => [l.id, l])) }]));
	const days = weekDays(end, openingDays, Object.keys(byDay));
	const rows = items.data.filter((i) => !i.removed_at || days.some((d) => byDay[d]?.line[i.id]));
	return (
		<div className="overflow-x-auto rounded-box bg-base-100 shadow-card">
			<table className="w-full min-w-[900px] table-fixed border-collapse text-[15px]">
				<colgroup>
					<col className="w-[220px]" />
					{days.map((d) => (
						<col key={d} />
					))}
				</colgroup>
				<thead>
					<tr className="border-b border-base-300">
						<th scope="col" className="px-4 text-left text-[13px] font-semibold text-muted">
							Item
						</th>
						{days.map((d) => (
							<th key={d} scope="col" className="border-l border-base-200 p-0 text-left align-top font-normal">
								<button
									type="button"
									aria-label={`${byDay[d] ? "Correct" : "Fill in"} ${dayLabel(d)}`}
									onClick={() => onEdit(d)}
									className="w-full px-3 py-2 text-left outline-none hover:bg-base-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
									<span className="block text-sm font-semibold">{columnLabel(d)}</span>
									<span className={`block truncate text-xs ${byDay[d] ? "text-muted" : "font-semibold text-error-content"}`}>{byDay[d] ? byDay[d].saved_name : "Not filled in"}</span>
								</button>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((i) => (
						<tr key={i.id} className="border-b border-base-200 last:border-0">
							<th scope="row" className="h-[52px] px-4 text-left font-semibold leading-[1.6]">
								{i.name}
							</th>
							{days.map((d) => (
								<td key={d} className={`border-l border-base-200 px-3 py-1 align-middle ${byDay[d] ? "" : "bg-base-200/60"}`}>
									{byDay[d]?.line[i.id] && <Result line={byDay[d].line[i.id]} />}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
};

const EditDay = ({ day, onDone }) => {
	const { data: sheet, error, refetch } = useClosingSheet(day);
	if (error && !sheet) return <ErrorState title="Couldn't load this day" onRetry={refetch} />;
	return sheet ? <ClosingForm key={day} sheet={sheet} queryDay={day} refetch={refetch} onDone={onDone} /> : <Loading />;
};

// Admins: every day's report. tabs: the Days / Items switch, which shares the top line with the week on computers.
const ClosingDays = ({ tabs }) => {
	const desktop = useMediaQuery(DESKTOP);
	const openingDays = useStaffAccess().data?.openingDays ?? DEFAULT_OPENING_DAYS;
	const today = shopDay();
	const [day, setDay] = useState(today);
	const [end, setEnd] = useState(today);
	const [editing, setEditing] = useState(null);

	if (editing) return <EditDay day={editing} onDone={() => setEditing(null)} />;
	if (!desktop)
		return (
			<>
				<div className="mb-3">{tabs}</div>
				<DayRows {...{ day, setDay, today, openingDays }} onEdit={setEditing} />
			</>
		);
	return (
		<>
			<div className="mb-4 flex items-center justify-between">
				<div className="w-64">{tabs}</div>
				<div className="flex items-center gap-1">
					<Button variant="ghost" size="sm" aria-label="Week before" onClick={() => setEnd(weekBefore(end))}>
						<ChevronLeft className="size-5 shrink-0" aria-hidden />
					</Button>
					<span className="min-w-32 text-center text-sm font-semibold">{rangeLabel(end)}</span>
					<Button variant="ghost" size="sm" aria-label="Week after" disabled={end >= today} onClick={() => setEnd(weekAfter(end))}>
						<ChevronRight className="size-5 shrink-0" aria-hidden />
					</Button>
				</div>
			</div>
			<WeekTable end={end} openingDays={openingDays} onEdit={setEditing} />
		</>
	);
};

export default ClosingDays;
