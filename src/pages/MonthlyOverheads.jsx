import { useMemo, useState } from "react";
import { addDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, Plus } from "lucide-react";
import { DatePicker } from "../components/ui/DatePicker";
import { Segmented } from "../components/ui/Segmented";
import { Button } from "../components/ui/Button";
import { Sheet } from "../components/ui/Sheet";
import { Field, MoneyInput } from "../components/ui/Field";
import { DateField } from "../components/ui/PickerFields";
import { ErrorState } from "../components/ui/ErrorState";
import { TopBarAction } from "../components/shell/TopBarAction";
import { useAddLine, useAddRecord, useDeleteRecord, useMarkPaid, useOverheadMonth, useSetEstimate, useUpdateRecord } from "../queries/overheads";
import { overheadMonth } from "../utils/overheadLogic";
import { formatBaht } from "../utils/money";
import { toBangkokDateString } from "../utils/dateUtils";

const SECTOR = { groceries: "Groceries", bills: "Bills" };
const digits = (v) => v.replace(/[^\d.]/g, "");
const n = (v) => Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const day = (key) => format(parseISO(key), "EEE d MMM");
const Dot = ({ label }) => <span className="mr-1.5 inline-block size-[7px] rounded-full bg-error align-[1px]" role="img" aria-label={label} />;

// A bar filled to what's been paid, with a tick at the estimate. Over the estimate: soft red.
const Bullet = ({ paid, estimate }) => {
	const scale = Math.max(paid, estimate) || 1;
	const over = paid > estimate;
	return (
		<div className="relative my-1.5 h-2 rounded-full bg-base-200" aria-hidden>
			<i className={`absolute inset-y-0 left-0 rounded-full ${over ? "bg-error" : "bg-base-content"}`} style={{ width: `${(paid / scale) * 100}%` }} />
			{estimate > 0 && <b className="absolute -inset-y-1 w-0.5 rounded-full bg-base-content" style={{ left: `calc(${(estimate / scale) * 100}% - 1px)` }} />}
		</div>
	);
};

const LineRow = ({ line, onOpen }) => (
	<button type="button" onClick={() => onOpen(line)} className="press block w-full py-1.5 text-left" aria-label={`${line.name}: ${n(line.paid)} paid of ${n(line.estimate)}`}>
		<div className="flex items-baseline justify-between gap-2">
			<span>
				{line.unpaid.length > 0 && <Dot label="Unpaid" />}
				{line.name}
				{line.over && <span className="ml-1.5 rounded-selector bg-error/15 px-1.5 py-0.5 text-xs text-error-content">over</span>}
			</span>
			<span className={`text-[13px] tabular-nums ${line.over ? "text-error-content" : "text-muted"}`}>
				{line.paid >= line.estimate && line.estimate > 0 && !line.over ? `${n(line.paid)} · paid` : `${n(line.paid)} / ${n(line.estimate)}`}
			</span>
		</div>
		<Bullet paid={line.paid} estimate={line.estimate} />
	</button>
);

const SectorCard = ({ s, onOpen, onAddLine }) => (
	<section aria-label={SECTOR[s.sector]} className="rounded-box bg-base-100 p-4 shadow-card">
		<div className="flex items-baseline justify-between">
			<h2 className="text-[15px] font-semibold">{SECTOR[s.sector]}</h2>
			<span className="tabular-nums">{formatBaht(s.counts)}</span>
		</div>
		<p className="mb-2 text-[13px] text-muted tabular-nums">
			{formatBaht(s.paid)} paid of {formatBaht(s.estimate)}
		</p>
		{s.lines.map((l) => (
			<LineRow key={l.id} line={l} onOpen={onOpen} />
		))}
		<Button size="sm" variant="secondary" className="mt-2" aria-label={`Add category to ${SECTOR[s.sector]}`} onClick={onAddLine}>
			<Plus className="size-4" aria-hidden />
			Add category
		</Button>
	</section>
);

const SalaryCard = ({ salaries, staff, payslips }) => (
	<section aria-label="Salaries" className="rounded-box bg-base-100 p-4 shadow-card">
		<div className="flex items-baseline justify-between">
			<h2 className="text-[15px] font-semibold">Salaries</h2>
			<span className="tabular-nums">{formatBaht(salaries.counts)}</span>
		</div>
		<p className="mb-2 text-[13px] text-muted">Estimate from base pay · paid on Employees</p>
		<table className="w-full text-[13px]">
			<thead>
				<tr className="text-xs text-muted">
					<th className="py-1.5 text-left font-medium">Staff</th>
					<th className="py-1.5 text-right font-medium">Base</th>
					<th className="py-1.5 text-right font-medium">Paid</th>
				</tr>
			</thead>
			<tbody>
				{staff
					.filter((e) => e.is_active)
					.map((e) => {
						const paid = payslips.find((p) => p.employee_id === e.id);
						return (
							<tr key={e.id} className="border-t border-base-200">
								<td className="py-2">{e.name}</td>
								<td className="py-2 text-right tabular-nums">{n(e.salary ?? Number(e.daily_rate || 0) * 26)}</td>
								<td className="py-2 text-right tabular-nums text-muted">{paid ? n(paid.net) : "—"}</td>
							</tr>
						);
					})}
			</tbody>
		</table>
	</section>
);

const MonthCard = ({ m }) => {
	const over = m.sectors.flatMap((s) => s.lines).reduce((t, l) => t + Math.max(l.paid - l.estimate, 0), 0);
	const total = m.total || 1;
	const first = m.unpaid[0];
	return (
		<section aria-label="This month" className="rounded-box bg-base-100 p-4 shadow-card">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<div className="text-[13px] text-muted">This month's overheads</div>
					<div className="text-3xl font-semibold tracking-tight tabular-nums">{formatBaht(m.total)}</div>
				</div>
				{first && (
					<p className="text-[13px]">
						<Dot />
						{m.unpaid.length} unpaid · {first.line.name} {formatBaht(first.amount)} due {day(first.due_date)}
					</p>
				)}
			</div>
			<div className="my-3 flex h-3.5 overflow-hidden rounded-full bg-base-200" aria-hidden>
				<i className="bg-base-content" style={{ width: `${((m.paid - over) / total) * 100}%` }} />
				<i className="bg-base-content/60" style={{ width: `${(over / total) * 100}%` }} />
			</div>
			<div className="flex flex-wrap justify-between gap-x-4 text-[13px] text-muted tabular-nums">
				<span>{formatBaht(m.paid)} paid</span>
				<span className="hidden lg:inline">
					Groceries {formatBaht(m.sectors[0].counts)} · Bills {formatBaht(m.sectors[1].counts)} · Salaries {formatBaht(m.salaries.counts)}
				</span>
				<span>{formatBaht(Math.max(m.total - m.paid, 0))} still to come</span>
			</div>
		</section>
	);
};

const recordDay = (r) => r.paid_date ?? r.due_date;

// Calendar: grocery and bill records on their days (paid on the paid day, unpaid on the due day).
const CalendarView = ({ month, m, selected, onSelect, onOpenRecord, onAdd }) => {
	const all = m.sectors.flatMap((s) => s.lines.flatMap((l) => l.records.map((r) => ({ ...r, line: l }))));
	const byDay = Object.groupBy ? Object.groupBy(all, recordDay) : all.reduce((a, r) => ((a[recordDay(r)] ??= []).push(r), a), {});
	const start = startOfWeek(startOfMonth(parseISO(month)), { weekStartsOn: 1 });
	const end = endOfMonth(parseISO(month));
	const cells = [];
	for (let d = start; d <= end || cells.length % 7; d = addDays(d, 1)) cells.push(format(d, "yyyy-MM-dd"));
	const today = toBangkokDateString();
	const inMonth = (k) => k.slice(0, 7) === month.slice(0, 7);
	const list = byDay[selected] ?? [];
	const chip = (r) =>
		!r.paid_date ? "border border-dashed border-error text-error-content bg-base-100" : r.line.sector === "bills" ? "bg-primary/25" : "bg-base-200";

	return (
		<div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
			<section aria-label="Calendar" className="rounded-box bg-base-100 p-3 shadow-card">
				<div className="mb-2 hidden flex-wrap items-center gap-4 px-0.5 text-xs text-muted md:flex">
					<span className="flex items-center gap-1.5"><i className="h-2.5 w-3 rounded-sm bg-base-200" />Groceries</span>
					<span className="flex items-center gap-1.5"><i className="h-2.5 w-3 rounded-sm bg-primary/25" />Bills</span>
					<span className="flex items-center gap-1.5"><i className="h-2.5 w-3 rounded-sm border border-dashed border-error" />Unpaid, due</span>
					<span className="ml-auto">
						Paid so far <b className="text-base-content tabular-nums">{formatBaht(m.sectors[0].paid + m.sectors[1].paid)}</b>
					</span>
				</div>
				<div className="grid grid-cols-7 text-center text-xs text-muted md:border-l md:border-t md:border-base-200 md:text-left">
					{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
						<div key={w} className="py-1.5 md:border-b md:border-r md:border-base-200 md:bg-base-200/40 md:px-2">
							<span className="md:hidden">{w[0]}</span>
							<span className="hidden md:inline">{w}</span>
						</div>
					))}
					{cells.map((k) => {
						const recs = byDay[k] ?? [];
						const sunday = parseISO(k).getDay() === 0;
						const kinds = [...new Set(recs.map((r) => (!r.paid_date ? "unpaid" : r.line.sector)))];
						return (
							<button
								key={k}
								type="button"
								disabled={!inMonth(k)}
								aria-pressed={k === selected}
								aria-label={`${day(k)}, ${recs.length} records`}
								onClick={() => onSelect(k)}
								className={`relative rounded-field py-2 text-[13px] tabular-nums md:min-h-24 md:rounded-none md:border-b md:border-r md:border-base-200 md:p-1.5 md:text-left md:align-top ${
									!inMonth(k) ? "text-base-content/25 md:bg-base-200/40" : sunday ? "md:bg-base-200/40" : ""
								} ${k === today ? "font-bold md:bg-primary/10" : ""} ${
									k === selected ? "bg-primary font-bold text-primary-content md:bg-transparent md:text-base-content md:outline md:outline-2 md:-outline-offset-2 md:outline-primary" : ""
								}`}>
								<span className="md:mb-1 md:block md:text-xs md:text-muted">{format(parseISO(k), "d")}</span>
								<span className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-0.5 md:hidden" aria-hidden>
									{kinds.map((t) => (
										<i key={t} className={`size-1 rounded-full ${t === "unpaid" ? "bg-error" : t === "bills" ? "bg-warning" : "bg-base-content/40"}`} />
									))}
								</span>
								<span className="hidden md:block">
									{recs.slice(0, 2).map((r) => (
										<span key={r.id} className={`mb-0.5 block truncate rounded-selector px-1.5 py-0.5 text-xs font-normal tabular-nums ${chip(r)}`}>
											{r.line.name} {n(r.amount)}
										</span>
									))}
									{recs.length > 2 && <span className="block px-1.5 text-xs font-normal text-muted">+{recs.length - 2} more</span>}
								</span>
							</button>
						);
					})}
				</div>
				<p className="mt-2 text-xs text-muted md:hidden">Dots: grey groceries · yellow bills · red unpaid</p>
			</section>
			<section aria-label={day(selected)} className="rounded-box bg-base-100 p-4 shadow-card">
				<div className="flex items-baseline justify-between">
					<h2 className="text-[15px] font-semibold">{day(selected)}</h2>
					<span className="text-[13px] text-muted tabular-nums">{formatBaht(list.reduce((t, r) => t + Number(r.amount), 0))}</span>
				</div>
				{list.length === 0 ? (
					<p className="py-2 text-[13px] text-muted">No records on this day.</p>
				) : (
					list.map((r) => (
						<button key={r.id} type="button" onClick={() => onOpenRecord(r)} className="press flex w-full justify-between gap-3 border-t border-base-200 py-2.5 text-left text-sm first-of-type:border-t-0">
							<span>
								{!r.paid_date && <Dot label="Unpaid" />}
								{r.line.name}
								<span className="block text-[13px] text-muted">
									{SECTOR[r.line.sector]} · {r.created_by_name ?? "Admin"} · {r.paid_date ? "paid" : "unpaid"}
								</span>
							</span>
							<span className="tabular-nums">{formatBaht(r.amount)}</span>
						</button>
					))
				)}
				<Button size="sm" variant="secondary" className="mt-3" onClick={() => onAdd(selected)}>
					<Plus className="size-4" aria-hidden />
					Add record on this day
				</Button>
			</section>
		</div>
	);
};

const blank = (v = {}) => ({ sector: "groceries", lineId: null, amount: "", paid: true, date: toBangkokDateString(), note: "", ...v });

// Add or edit one record. Chips show what's left on each line, so the limiter shows before saving.
const RecordForm = ({ m, initial, editing, onDone }) => {
	const [v, setV] = useState(initial);
	const set = (k) => (x) => setV((s) => ({ ...s, [k]: x }));
	const add = useAddRecord();
	const update = useUpdateRecord();
	const lines = m.sectors.find((s) => s.sector === v.sector).lines;
	const line = lines.find((l) => l.id === v.lineId);
	const amount = Number(v.amount) || 0;
	const before = editing ? line?.records.find((r) => r.id === editing.id && r.paid_date)?.amount ?? 0 : 0;
	const overBy = line && v.paid ? line.paid - Number(before) + amount - line.estimate : 0;
	const ok = line && amount > 0 && v.date;
	const save = () => {
		const row = { lineId: v.lineId, amount: v.amount, note: v.note, paidDate: v.paid ? v.date : null, dueDate: v.paid ? null : v.date };
		if (editing) update.mutate({ id: editing.id, ...row }, { onSuccess: onDone });
		else add.mutate(row, { onSuccess: onDone });
	};
	const left = (l) => (l.over ? `${n(l.paid - l.estimate)} over` : l.paid >= l.estimate && l.estimate > 0 ? "paid" : l.paid > 0 ? `${n(l.left)} left` : `est ${n(l.estimate)}`);
	return (
		<>
			{!editing && (
				<div className="grid gap-x-3 md:grid-cols-2">
					<div className="mb-3">
						<div className="mb-1.5 text-[13px] font-medium">Sector</div>
						<Segmented options={[{ value: "groceries", label: "Groceries" }, { value: "bills", label: "Bills" }]} value={v.sector} onChange={(s) => setV((x) => ({ ...x, sector: s, lineId: null }))} />
					</div>
				</div>
			)}
			{!editing && (
				<div className="mb-3">
					<div className="mb-1.5 text-[13px] font-medium">For</div>
					<div role="radiogroup" className="flex flex-wrap gap-1.5">
						{lines.map((l) => {
							const on = l.id === v.lineId;
							return (
								<button
									key={l.id}
									type="button"
									role="radio"
									aria-checked={on}
									onClick={() => set("lineId")(l.id)}
									className={`press rounded-field px-3 py-2 text-left text-sm ${on ? "bg-primary font-semibold text-primary-content" : "ring-1 ring-inset ring-base-300"}`}>
									{l.name}
									<span className={`block text-xs font-normal tabular-nums ${on ? "" : l.over ? "text-error-content" : "text-muted"}`}>{left(l)}</span>
								</button>
							);
						})}
					</div>
				</div>
			)}
			<MoneyInput label="Amount" value={v.amount} hint={line ? `${line.over ? "over" : `฿${n(line.left)} left`}` : undefined} onChange={(e) => set("amount")(digits(e.target.value))} />
			{overBy > 0 && line && (
				<p className="-mt-2 mb-3 text-[13px] text-error-content">
					{formatBaht(overBy)} over the {line.name} estimate. It will count instead of the estimate.
				</p>
			)}
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Paid?</div>
				<Segmented options={[{ value: "yes", label: "Paid" }, { value: "no", label: "Not yet" }]} value={v.paid ? "yes" : "no"} onChange={(x) => set("paid")(x === "yes")} />
			</div>
			<DateField label={v.paid ? "Paid on" : "Due on"} value={v.date} onChange={set("date")} />
			{!v.paid && <p className="-mt-1 mb-3 text-[13px] text-muted"><Dot />Shows with a red dot until it's marked paid. It counts only once paid.</p>}
			<Field label="Note" value={v.note} placeholder="Weekly order" onChange={(e) => set("note")(e.target.value)} />
			<Button block loading={add.isPending || update.isPending} disabled={!ok} onClick={save}>
				{editing ? "Save changes" : "Save record"}
			</Button>
		</>
	);
};

const CategoryForm = ({ month, s, onDone }) => {
	const [name, setName] = useState("");
	const [estimate, setEstimate] = useState("");
	const add = useAddLine();
	const clean = name.trim();
	const taken = s.lines.find((l) => l.name.toLowerCase() === clean.toLowerCase());
	const position = Math.max(0, ...s.lines.map((l) => l.position)) + 1;
	return (
		<>
			<Field label="Name" value={name} maxLength={40} error={taken && `${taken.name} is already in ${SECTOR[s.sector]}`} onChange={(e) => setName(e.target.value)} />
			<MoneyInput label="Estimate" value={estimate} hint="For the whole month. You can change it later." onChange={(e) => setEstimate(digits(e.target.value))} />
			<Button block loading={add.isPending} disabled={!clean || !!taken} onClick={() => add.mutate({ month, sector: s.sector, name: clean, estimate, position }, { onSuccess: onDone })}>
				Save category
			</Button>
		</>
	);
};

const LineDetail = ({ line, onRecord, onAdd }) => {
	const [estimate, setEstimate] = useState(String(line.estimate));
	const setEst = useSetEstimate();
	const markPaid = useMarkPaid();
	const records = [...line.records].sort((a, b) => !!a.paid_date - !!b.paid_date || (recordDay(b) > recordDay(a) ? 1 : -1));
	const say = line.unpaid.length && !line.over ? `Counts ${formatBaht(line.estimate)} until the bill is paid, then ${formatBaht(line.paid + line.unpaid.reduce((t, r) => t + Number(r.amount), 0))}` : `${line.over ? `${formatBaht(line.paid - line.estimate)} over` : `${formatBaht(line.left)} left`} · counts ${formatBaht(line.counts)} this month`;
	return (
		<>
			<div className="flex items-baseline justify-between">
				<span className="text-[26px] font-semibold tabular-nums">{formatBaht(line.paid)}</span>
				<span className="text-[13px] text-muted tabular-nums">paid of {formatBaht(line.estimate)}</span>
			</div>
			<Bullet paid={line.paid} estimate={line.estimate} />
			<p className="mb-3 text-[13px] text-muted">{say}</p>
			<MoneyInput
				label="Estimate"
				value={estimate}
				hint="Carries to next month"
				onChange={(e) => setEstimate(digits(e.target.value))}
				onBlur={() => Number(estimate) !== line.estimate && setEst.mutate({ id: line.id, estimate })}
			/>
			<div className="mt-2 flex items-center justify-between">
				<h3 className="font-semibold">Records</h3>
				<Button size="sm" variant="secondary" onClick={onAdd}>
					<Plus className="size-4" aria-hidden />
					Add
				</Button>
			</div>
			{records.length === 0 && <p className="py-2 text-[13px] text-muted">Nothing recorded yet.</p>}
			{records.map((r) => (
				<div key={r.id} className="flex items-center justify-between gap-3 border-t border-base-200 py-2.5 first-of-type:mt-2">
					<button type="button" onClick={() => onRecord(r)} className="press min-w-0 flex-1 text-left text-sm">
						{!r.paid_date && <Dot label="Unpaid" />}
						{r.paid_date ? day(r.paid_date) : `Due ${day(r.due_date)}`}
						<span className="block truncate text-[13px] text-muted">{[r.note, r.created_by_name].filter(Boolean).join(" · ")}</span>
					</button>
					<span className="text-right">
						<span className="block tabular-nums">{formatBaht(r.amount)}</span>
						{!r.paid_date && (
							<Button size="sm" variant="secondary" className="mt-1" loading={markPaid.isPending} onClick={() => markPaid.mutate({ id: r.id, paidDate: toBangkokDateString() })}>
								Mark paid
							</Button>
						)}
					</span>
				</div>
			))}
		</>
	);
};

const RecordDetail = ({ m, record, onDone }) => {
	const markPaid = useMarkPaid();
	const del = useDeleteRecord();
	const [confirm, setConfirm] = useState(false);
	return (
		<>
			<div className="mb-3 text-center">
				<div className="text-[32px] font-semibold tabular-nums">{formatBaht(record.amount)}</div>
				<div className="text-[13px] text-muted">
					{!record.paid_date && <Dot />}
					{record.paid_date ? `Paid ${day(record.paid_date)}` : `Due ${day(record.due_date)}`} · added by {record.created_by_name ?? "an admin"}
				</div>
			</div>
			{!record.paid_date && (
				<Button block className="mb-3" loading={markPaid.isPending} onClick={() => markPaid.mutate({ id: record.id, paidDate: toBangkokDateString() }, { onSuccess: onDone })}>
					Mark paid today
				</Button>
			)}
			<RecordForm
				m={m}
				editing={record}
				initial={blank({ sector: record.line.sector, lineId: record.line_id, amount: String(record.amount), paid: !!record.paid_date, date: recordDay(record), note: record.note ?? "" })}
				onDone={onDone}
			/>
			<button type="button" className="press mt-3 w-full py-2 text-sm font-medium text-error-content" onClick={() => (confirm ? del.mutate(record.id, { onSuccess: onDone }) : setConfirm(true))}>
				{confirm ? `Delete this ${formatBaht(record.amount)} record?` : "Delete record"}
			</button>
		</>
	);
};

// Admins: the month's overheads as estimates against real paid records. One sheet at a time:
// a line, one of its records, or a new record; moving between them replaces the sheet's content.
const MonthlyOverheads = () => {
	const [date, setDate] = useState(() => new Date());
	const month = `${toBangkokDateString(date).slice(0, 7)}-01`;
	const [view, setView] = useState("lines");
	const [selected, setSelected] = useState(() => toBangkokDateString());
	const [sheet, setSheet] = useState(null); // { kind: "add"|"line"|"record"|"category", ... }
	const q = useOverheadMonth(month);
	const finished = month < `${toBangkokDateString().slice(0, 7)}-01`;
	const m = useMemo(() => (q.data ? overheadMonth({ ...q.data, finished }) : null), [q.data, finished]);
	const lineOf = (id) => m?.sectors.flatMap((s) => s.lines).find((l) => l.id === id);
	const close = () => setSheet(null);

	// Re-read the open line and record from fresh data so the sheet updates after each save.
	const line = sheet?.lineId ? lineOf(sheet.lineId) : null;
	const record = sheet?.kind === "record" ? line?.records.find((r) => r.id === sheet.recordId) : null;
	const add = (v = {}) => setSheet({ kind: "add", key: Date.now(), initial: blank(v) });
	const title = sheet?.kind === "add" ? "Add record" : sheet?.kind === "category" ? "Add category" : sheet?.kind === "line" ? line?.name : "Record";
	const sector = line?.sector ?? sheet?.sector;
	const description = sector ? `${SECTOR[sector]} · ${format(parseISO(month), "MMMM yyyy")}` : undefined;

	return (
		<div>
			<div className="mb-3 flex flex-wrap items-center gap-2">
				<DatePicker mode="month" value={date} maxDate={addDays(endOfMonth(new Date()), 31)} onChange={setDate} className="min-w-0 flex-1 md:w-64 md:flex-none" />
				<Segmented options={[{ value: "lines", label: "Lines" }, { value: "calendar", label: "Calendar" }]} value={view} onChange={setView} className="w-48" />
				<Button className="ml-auto hidden md:inline-flex" onClick={() => add()}>
					<Plus className="size-4" aria-hidden />
					Add record
				</Button>
				<TopBarAction>
					<Button size="sm" className="md:hidden" onClick={() => add()} aria-label="Add record">
						<Plus className="size-4" aria-hidden />
					</Button>
				</TopBarAction>
			</div>

			{q.isError ? (
				<ErrorState title="Couldn't load the overheads" onRetry={q.refetch} />
			) : !m ? (
				<div className="grid gap-3 lg:grid-cols-3">
					<div className="skeleton h-32 rounded-box lg:col-span-3" />
					<div className="skeleton h-72 rounded-box" />
					<div className="skeleton h-72 rounded-box" />
					<div className="skeleton h-72 rounded-box" />
				</div>
			) : view === "calendar" ? (
				<CalendarView
					month={month}
					m={m}
					selected={selected.slice(0, 7) === month.slice(0, 7) ? selected : month}
					onSelect={setSelected}
					onOpenRecord={(r) => setSheet({ kind: "record", lineId: r.line_id, recordId: r.id })}
					onAdd={(d) => add({ date: d })}
				/>
			) : (
				<div className="grid items-start gap-3">
					<MonthCard m={m} />
					<div className="grid items-start gap-3 lg:grid-cols-3">
						{m.sectors.map((s) => (
							<SectorCard key={s.sector} s={s} onOpen={(l) => setSheet({ kind: "line", lineId: l.id })} onAddLine={() => setSheet({ kind: "category", sector: s.sector })} />
						))}
						<SalaryCard salaries={m.salaries} staff={q.data.staff} payslips={q.data.payslips} />
					</div>
				</div>
			)}

			<Sheet
				open={!!sheet && (sheet.kind === "add" || sheet.kind === "category" || !!line)}
				onOpenChange={(o) => !o && close()}
				title={title ?? ""}
				description={sheet?.kind === "add" ? undefined : description}
				action={
					sheet?.kind === "record" && (
						<button type="button" className="press flex items-center text-[13px] text-muted" onClick={() => setSheet({ kind: "line", lineId: line.id })}>
							<ChevronLeft className="size-4" aria-hidden />
							{line?.name}
						</button>
					)
				}>
				{m && sheet?.kind === "add" && <RecordForm key={sheet.key} m={m} initial={sheet.initial} onDone={close} />}
				{m && sheet?.kind === "category" && <CategoryForm month={month} s={m.sectors.find((s) => s.sector === sheet.sector)} onDone={close} />}
				{m && sheet?.kind === "line" && line && (
					<LineDetail key={line.id} line={line} onRecord={(r) => setSheet({ kind: "record", lineId: line.id, recordId: r.id })} onAdd={() => add({ sector: line.sector, lineId: line.id })} />
				)}
				{m && sheet?.kind === "record" && record && <RecordDetail key={record.id} m={m} record={{ ...record, line }} onDone={() => setSheet({ kind: "line", lineId: line.id })} />}
			</Sheet>
		</div>
	);
};

export default MonthlyOverheads;
