import { useMemo, useState } from "react";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { ArrowLeftRight, ChevronRight, MessageSquareText, Plus, Receipt, RotateCcw, Wallet } from "lucide-react";
import { DatePicker } from "../components/ui/DatePicker";
import { Button } from "../components/ui/Button";
import { Sheet } from "../components/ui/Sheet";
import { Field, MoneyInput } from "../components/ui/Field";
import { ErrorState } from "../components/ui/ErrorState";
import { useAddRefill, useCashRange, useUpdateCashRecord } from "../queries/cash";
import { cashDay, dayStatus, splitByDay } from "../utils/cashLogic";
import { formatBaht } from "../utils/money";
import { formatBangkokTime, toBangkokDateString } from "../utils/dateUtils";

const digits = (v) => v.replace(/[^\d.]/g, "");
const METHOD = { cash: "Cash", qr: "QR" };
const EMPTY = { records: [], orders: [], expenses: [], changes: [] };

// One answer per session: how far off the count was, or why there's no answer yet.
const verdict = (s) => {
	if (!s.close) return { text: "Not counted yet", tone: "text-muted", sub: `${formatBaht(s.cashSales - s.refunds)} cash taken so far` };
	if (s.expected == null) return { text: "No opening count", tone: "text-muted", sub: `Counted ${formatBaht(s.counted)}` };
	const sub = `Counted ${formatBaht(s.counted)} · should be ${formatBaht(s.expected)}`;
	if (s.variance === 0) return { text: "Balanced", tone: "text-success", sub };
	if (s.variance < 0) return { text: `${formatBaht(-s.variance)} short`, tone: "text-error", sub };
	return { text: `${formatBaht(s.variance)} over`, tone: "text-base-content", sub };
};

const DOT = {
	short: "bg-error",
	over: "bg-warning",
	balanced: "bg-success",
	open: "border border-base-content/40",
	none: "bg-base-300",
};
const STATUS_WORD = { short: "short", over: "over", balanced: "balanced", open: "not fully counted", none: "no counts" };

const WeekStrip = ({ days, reports, selected, today, onPick }) => (
	<div role="group" aria-label="This week" className="flex gap-1">
		{days.map((d) => {
			const status = dayStatus(reports[d]);
			const on = d === selected;
			const future = d > today;
			const date = parseISO(d);
			return (
				<button
					key={d}
					type="button"
					disabled={future}
					aria-pressed={on}
					aria-label={`${format(date, "EEE d MMM")}, ${STATUS_WORD[status]}`}
					onClick={() => onPick(date)}
					className={`press flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-field text-xs transition-colors disabled:opacity-40 ${
						on ? "bg-base-100 font-semibold text-base-content shadow-raised" : "text-muted"
					}`}>
					<span>{format(date, "EEEEE")}</span>
					<span className="tabular-nums">{format(date, "d")}</span>
					<span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden />
				</button>
			);
		})}
	</div>
);

const SessionTile = ({ s, onOpen }) => {
	const v = verdict(s);
	const who = s.close ? ` · ${s.close.created_by_name ?? "Staff"} ${formatBangkokTime(s.close.created_at)}` : "";
	return (
		<button type="button" onClick={() => onOpen(s)} aria-label={`${s.name}: ${v.text}`} className="press w-full rounded-box bg-base-100 p-4 text-left shadow-card">
			<div className="flex items-center justify-between gap-2 text-[13px] text-muted">
				<span>
					{s.name}
					{who}
				</span>
				<span className="flex items-center gap-1">
					{s.close?.note && <MessageSquareText className="size-4" aria-label="Has a note" />}
					<ChevronRight className="size-4" aria-hidden />
				</span>
			</div>
			<div className={`mt-1 text-2xl font-semibold tabular-nums ${v.tone}`}>{v.text}</div>
			<div className="mt-0.5 text-[13px] text-muted tabular-nums">{v.sub}</div>
		</button>
	);
};

const Line = ({ label, value, sign = "", strong }) => (
	<div className={`flex justify-between gap-3 py-1.5 ${strong ? "font-semibold" : ""}`}>
		<span className={strong ? "" : "text-muted"}>{label}</span>
		<span className="tabular-nums">
			{sign}
			{formatBaht(value)}
		</span>
	</div>
);

// The sums behind a session, and the admin's note and own count of the rolled bag.
const SessionSheet = ({ s, onClose }) => {
	const c = s?.close;
	const [v, setV] = useState({ note: c?.note ?? "", recount: c?.recount != null ? String(c.recount) : "" });
	const save = useUpdateCashRecord();
	return (
		<Sheet
			open={!!s}
			onOpenChange={(o) => !o && onClose()}
			title={s?.name ?? ""}
			description={c ? `Counted by ${c.created_by_name ?? "staff"} at ${formatBangkokTime(c.created_at)}` : "Not counted yet"}
			footer={
				c && (
					<Button block loading={save.isPending} onClick={() => save.mutate({ id: c.id, ...v }, { onSuccess: onClose })}>
						Save note
					</Button>
				)
			}>
			{s && (
				<>
					<div className="text-[15px]">
						{s.start != null ? (
							<Line label={s.name === "Morning" ? "Opening count" : "Change bag from the morning"} value={s.start} />
						) : (
							<div className="py-1.5 text-error">No opening count</div>
						)}
						{s.refills > 0 && <Line label="Refills" sign="+ " value={s.refills} />}
						<Line label={`Cash sales (${s.sales.length})`} sign="+ " value={s.cashSales} />
						{s.refunds > 0 && <Line label={`Refunds (${s.refunded.length})`} sign="− " value={s.refunds} />}
						{s.expenses > 0 && <Line label={`Drawer expenses (${s.spent.length})`} sign="− " value={s.expenses} />}
						{s.expected != null && (
							<div className="mt-1 border-t border-base-200 pt-1">
								<Line label={c ? "Should be" : "Should be now"} value={s.expected} strong />
							</div>
						)}
						{c && (
							<>
								<Line label="Counted" value={s.counted} strong />
								<p className="text-[13px] text-muted">
									Bag {formatBaht(c.income)} · change bag left {formatBaht(c.change_bag)}
								</p>
							</>
						)}
					</div>
					{c && (
						<div className="mt-4 border-t border-base-200 pt-4">
							<MoneyInput label="Your count of the bag" value={v.recount} onChange={(e) => setV((x) => ({ ...x, recount: digits(e.target.value) }))} />
							<Field label="Note" value={v.note} placeholder="What you found out" onChange={(e) => setV((x) => ({ ...x, note: e.target.value }))} />
						</div>
					)}
				</>
			)}
		</Sheet>
	);
};

const RefillSheet = ({ open, onClose }) => {
	const [amount, setAmount] = useState("");
	const add = useAddRefill();
	const close = () => {
		setAmount("");
		onClose();
	};
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && close()}
			title="Refill change bag"
			description="Added to this session's expected cash."
			footer={
				<Button block loading={add.isPending} disabled={!(Number(amount) > 0)} onClick={() => add.mutate(amount, { onSuccess: close })}>
					Save refill
				</Button>
			}>
			<MoneyInput label="Amount" autoFocus value={amount} onChange={(e) => setAmount(digits(e.target.value))} />
		</Sheet>
	);
};

// Everything that moved cash besides sales, in time order.
const events = (data, report) =>
	[
		...report.refills.map((r) => ({ id: `r${r.id}`, at: r.created_at, icon: Plus, title: `Refill +${formatBaht(r.amount)}`, sub: r.created_by_name })),
		...data.changes.map((c) => ({
			id: `c${c.id}`,
			at: c.created_at,
			icon: ArrowLeftRight,
			title: `${METHOD[c.from_method]} → ${METHOD[c.to_method]} · ${c.order?.order_number ?? ""}`,
			sub: [c.changed_by_name, formatBaht(c.order?.total_amount)].filter(Boolean).join(" · "),
		})),
		...report.sessions.flatMap((s) => [
			...s.refunded.map((o) => ({ id: `f${o.id}`, at: o.closed_at, icon: RotateCcw, title: `Refund ${o.order_number} −${formatBaht(o.total_amount)}`, sub: o.cancel_reason })),
			...s.spent.map((e) => ({ id: `e${e.id}`, at: e.created_at, icon: Receipt, title: `${e.description} −${formatBaht(e.amount)}`, sub: e.recorded_by_name })),
		]),
	].sort((a, b) => new Date(a.at) - new Date(b.at));

const Activity = ({ items, afterClose, onRefill }) => (
	<section aria-label="Activity" className="rounded-box bg-base-100 shadow-card">
		<div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
			<h2 className="font-semibold">Activity</h2>
			<Button size="sm" variant="secondary" onClick={onRefill}>
				<Plus className="size-4" aria-hidden />
				Refill
			</Button>
		</div>
		{afterClose > 0 && <p className="mx-4 mb-2 rounded-field bg-warning/20 px-3 py-2 text-[13px]">{formatBaht(afterClose)} cash taken after the evening close</p>}
		{items.length === 0 ? (
			<p className="px-4 pb-4 text-[13px] text-muted">No refills, refunds, switches or drawer expenses.</p>
		) : (
			<ul>
				{items.map((e) => (
					<li key={e.id} className="flex gap-3 border-t border-base-200 px-4 py-2.5 text-sm">
						<span className="w-11 shrink-0 pt-px text-[13px] text-muted tabular-nums">{formatBangkokTime(e.at)}</span>
						<e.icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
						<span className="min-w-0">
							<span className="block tabular-nums">{e.title}</span>
							{e.sub && <span className="block text-[13px] text-muted">{e.sub}</span>}
						</span>
					</li>
				))}
			</ul>
		)}
	</section>
);

// Admins: did the cash add up? One answer per session, the week at a glance, the rest a tap away.
const Cash = () => {
	const [date, setDate] = useState(() => new Date());
	const today = toBangkokDateString();
	const day = toBangkokDateString(date);
	const week = useMemo(() => {
		const mon = startOfWeek(parseISO(day), { weekStartsOn: 1 });
		return Array.from({ length: 7 }, (_, i) => format(addDays(mon, i), "yyyy-MM-dd"));
	}, [day]);
	const q = useCashRange(week[0], week[6]);
	const byDay = useMemo(() => (q.data ? splitByDay(q.data) : {}), [q.data]);
	const reports = useMemo(() => Object.fromEntries(Object.entries(byDay).map(([d, v]) => [d, v.records.length ? cashDay(v) : null])), [byDay]);
	const data = byDay[day] ?? EMPTY;
	const report = useMemo(() => cashDay(data), [data]);
	const [refilling, setRefilling] = useState(false);
	const [open, setOpen] = useState(null);
	// The evening exists once the morning closes; until then it's a quiet placeholder.
	const sessions = report.sessions.length === 2 ? report.sessions : [report.sessions[0], null];

	return (
		<div>
			<div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center">
				<DatePicker value={date} maxDate={new Date()} onChange={setDate} className="w-full md:w-72" />
				<div className="rounded-box bg-base-200 p-1 md:min-w-96">
					<WeekStrip days={week} reports={reports} selected={day} today={today} onPick={setDate} />
				</div>
			</div>

			{q.isError ? (
				<ErrorState title="Couldn't load the cash" onRetry={q.refetch} />
			) : q.isPending ? (
				<div className="grid gap-3 lg:grid-cols-3">
					<div className="skeleton h-28 rounded-box" />
					<div className="skeleton h-28 rounded-box" />
					<div className="skeleton h-40 rounded-box" />
				</div>
			) : (
				<div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(280px,380px)]">
					{sessions.map((s, i) =>
						s ? (
							<SessionTile key={s.name} s={s} onOpen={setOpen} />
						) : (
							<div key={i} className="rounded-box bg-base-100 p-4 shadow-card" aria-label="Evening: not started">
								<div className="text-[13px] text-muted">Evening</div>
								<div className="mt-1 text-2xl font-semibold text-muted">Not started</div>
								<div className="mt-0.5 text-[13px] text-muted">Starts when the morning is counted</div>
							</div>
						)
					)}
					<Activity items={events(data, report)} afterClose={report.afterClose} onRefill={() => setRefilling(true)} />
					{data.records.length === 0 && (
						<p className="flex items-center gap-2 text-[13px] text-muted lg:col-span-2">
							<Wallet className="size-4" aria-hidden />
							No counts yet for this day.
						</p>
					)}
				</div>
			)}

			<RefillSheet open={refilling} onClose={() => setRefilling(false)} />
			<SessionSheet key={open?.close?.id ?? open?.name ?? "none"} s={open} onClose={() => setOpen(null)} />
		</div>
	);
};

export default Cash;
