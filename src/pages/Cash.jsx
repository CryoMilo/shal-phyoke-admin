import { useMemo, useState } from "react";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { Banknote, ChevronRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { TopBarAction } from "../components/shell/TopBarAction";
import { Segmented } from "../components/ui/Segmented";
import { DatePicker } from "../components/ui/DatePicker";
import { Button } from "../components/ui/Button";
import { Sheet } from "../components/ui/Sheet";
import { Field, MoneyInput } from "../components/ui/Field";
import { ErrorState } from "../components/ui/ErrorState";
import { useCashRange, useCashSettings, useFixCashCount, useRecordBagCheck, useReprintCashSlip, useSaveCashSettings, useUpdateCashRecord } from "../queries/cash";
import { bagCheckWindow, cashDay, dayStatus, splitByDay } from "../utils/cashLogic";
import { NOTES, emptyNotes, isCoinBuy, notesTotal } from "../utils/cashNotes";
import { NoteCounter, Note } from "../components/cash/NoteCounter";
import { formatBaht } from "../utils/money";
import { formatBangkokTime, toBangkokDateString } from "../utils/dateUtils";

const digits = (v) => v.replace(/[^\d.]/g, "");
const METHOD = { cash: "Cash", qr: "QR" };
const EMPTY = { records: [], orders: [], expenses: [], changes: [], undos: [] };
const DEFAULT_SETTINGS = { bagAmount: 2200, coinMargin: 100, smallNotesLevel: 1000 };

// One answer per session: how far off the count was, or why there's no answer yet.
const verdict = (s) => {
	if (!s.close) return { text: "Not counted yet", tone: "text-muted", sub: `${formatBaht(s.cashSales - s.refunds)} cash taken so far` };
	if (s.expected == null) return { text: "No opening count", tone: "text-muted", sub: `Counted ${formatBaht(s.counted)}` };
	const sub = `Counted ${formatBaht(s.counted)} · should be ${formatBaht(s.expected)}`;
	if (s.variance === 0) return { text: "Balanced", tone: "text-success", sub };
	if (s.variance < 0) return { text: `${formatBaht(-s.variance)} short`, tone: "text-error", sub };
	return { text: `${formatBaht(s.variance)} over`, tone: "text-base-content", sub };
};

// Counted by note: the drawer's answer, and the bag's line under it.
const drawerVerdict = (s) => {
	const d = s.drawer;
	if (!s.close) return { text: "Not counted yet", tone: "text-muted", sub: `${formatBaht(s.cashSales - s.refunds)} cash taken so far` };
	const sub = `Drawer counted ${formatBaht(d.counted)} · should be ${formatBaht(d.expected)}`;
	if (d.status === "balanced") return { text: "Balanced", tone: "text-success", sub };
	if (d.status === "margin")
		return {
			text: "Within coin margin",
			tone: "text-base-content",
			sub: `${formatBaht(Math.abs(d.variance))} ${d.variance < 0 ? "short" : "over"} · counted ${formatBaht(d.counted)} · should be ${formatBaht(d.expected)}`,
		};
	if (d.status === "short") return { text: `${formatBaht(-d.variance)} short`, tone: "text-error", sub };
	return { text: `${formatBaht(d.variance)} over`, tone: "text-base-content", sub };
};
const bagWord = (b) =>
	b.status === "balanced"
		? { text: "matches", tone: "text-success" }
		: b.status === "short"
			? { text: `${formatBaht(-b.variance)} short`, tone: "text-error" }
			: { text: `${formatBaht(b.variance)} over`, tone: "text-base-content" };
const mixText = (notes) =>
	NOTES.filter((n) => notes?.[n] > 0)
		.map((n) => `${n} × ${notes[n]}`)
		.join(" · ");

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
					className={`press flex min-h-12 flex-1 flex-col items-center justify-center gap-1.5 rounded-field text-xs transition-colors disabled:opacity-40 ${
						on ? "border border-base-300 bg-base-100 text-base-content" : "border border-transparent text-muted"
					}`}>
					<span>{format(date, "EEEEE")}</span>
					<span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden />
				</button>
			);
		})}
	</div>
);

const SessionTile = ({ s, onOpen }) => {
	const v = s.drawer ? drawerVerdict(s) : verdict(s);
	const bw = s.drawer && s.close && s.bag.status !== "open" ? bagWord(s.bag) : null;
	const who = s.close ? ` · ${s.close.created_by_name ?? "Staff"} ${formatBangkokTime(s.close.created_at)}` : "";
	return (
		<button type="button" onClick={() => onOpen(s)} aria-label={`${s.name}: ${v.text}`} className="w-full bg-base-100 px-4 py-3.5 text-left transition-colors hover:bg-base-200/60">
			<div className="flex items-center justify-between gap-2 text-[13px] text-muted">
				<span>
					{s.name}
					{who}
				</span>
				<ChevronRight className="size-4" aria-hidden />
			</div>
			<div className={`mt-0.5 text-2xl font-medium tabular-nums ${v.tone}`}>{v.text}</div>
			<div className="mt-0.5 text-[13px] text-muted tabular-nums">{v.sub}</div>
			{bw && (
				<div className="mt-2 flex items-center gap-1.5 border-t border-dashed border-base-300 pt-2 text-[13px] tabular-nums">
					<span className="text-muted">Bag</span>
					<span className="font-semibold">{formatBaht(s.bag.counted)}</span>
					<span className={bw.tone}>{bw.text}</span>
				</div>
			)}
		</button>
	);
};

const Line = ({ label, value, strong }) => (
	<div className={`flex justify-between gap-3 py-1.5 ${strong ? "font-medium" : ""}`}>
		<span className={strong ? "" : "text-muted"}>{label}</span>
		<span className="tabular-nums">{formatBaht(value)}</span>
	</div>
);

// The sums behind a session, and the admin's note and own count of the rolled bag.
// "Fixed by Damian at 22:10. Su Su counted drawer ฿3,000, bag ฿2,200."
const FixedNote = ({ r }) =>
	r?.fixed_at ? (
		<p className="mt-1 border-t border-base-200 pt-2 text-[12.5px] text-muted">
			{`Fixed by ${r.fixed_by_name ?? "an admin"} at ${formatBangkokTime(r.fixed_at)}. ${r.created_by_name ?? "Staff"} counted ${
				r.kind === "close" ? `drawer ${formatBaht(r.first_income)}, ` : ""
			}bag ${formatBaht(r.first_change_bag)}.`}
		</p>
	) : null;

// An admin's fix of a staff count, any time, with the staff notes filled in. The day's check uses the fix.
const FixCountSheet = ({ record, onClose }) => {
	const isClose = record?.kind === "close";
	const [notes, setNotes] = useState(() => ({
		drawer: { ...emptyNotes(), ...(record?.drawer_notes ?? {}) },
		bag: { ...emptyNotes(), ...(record?.bag_notes ?? {}) },
	}));
	const [tab, setTab] = useState(isClose ? "drawer" : "bag");
	const [print, setPrint] = useState(true);
	const fix = useFixCashCount();
	const set = (v) => setNotes((n) => ({ ...n, [tab]: typeof v === "function" ? v(n[tab]) : v }));
	const name = isClose ? "count" : "opening count";
	const save = () =>
		fix.mutate(
			{ id: record.id, drawerNotes: isClose ? notes.drawer : null, bagNotes: notes.bag, print: isClose && print },
			{ onSuccess: onClose }
		);
	return (
		<Sheet
			open={!!record}
			onOpenChange={(o) => !o && onClose()}
			title={`Fix the ${name}`}
			description={record ? `Counted by ${record.created_by_name ?? "staff"} at ${formatBangkokTime(record.created_at)}. The day's check uses your numbers.` : ""}
			footer={
				<div className="flex flex-col gap-2">
					{isClose && (
						<label className="flex items-center gap-2 text-[13px]">
							<input type="checkbox" className="checkbox checkbox-sm" checked={print} onChange={(e) => setPrint(e.target.checked)} />
							Print a new slip
						</label>
					)}
					<Button block loading={fix.isPending} onClick={save}>
						Save fix
					</Button>
				</div>
			}>
			{isClose && (
				<Segmented
					className="mb-3"
					options={[
						{ value: "drawer", label: `Drawer ${formatBaht(notesTotal(notes.drawer))}` },
						{ value: "bag", label: `Change bag ${formatBaht(notesTotal(notes.bag))}` },
					]}
					value={tab}
					onChange={setTab}
				/>
			)}
			<NoteCounter value={notes[tab]} onChange={set} />
		</Sheet>
	);
};

const SessionSheet = ({ s, opening, onFix, onClose }) => {
	const c = s?.close;
	const [v, setV] = useState({ note: c?.note ?? "", recount: c?.recount != null ? String(c.recount) : "" });
	const save = useUpdateCashRecord();
	const reprint = useReprintCashSlip();
	return (
		<Sheet
			open={!!s}
			onOpenChange={(o) => !o && onClose()}
			title={s?.name ?? ""}
			description={c ? `Counted by ${c.created_by_name ?? "staff"} at ${formatBangkokTime(c.created_at)}` : "Not counted yet"}
			footer={
				c && (
					<Button block loading={save.isPending} onClick={() => save.mutate({ id: c.id, ...v }, { onSuccess: onClose })}>
						Save
					</Button>
				)
			}>
			{s?.drawer && (
				<>
					<div className="text-[15px]">
						<h3 className="mb-1 text-xs font-semibold text-muted">Drawer</h3>
						<Line label={`+ Cash sales (${s.sales.length})`} value={s.cashSales} />
						{s.refunds > 0 && <Line label={`− Refunds (${s.refunded.length})`} value={s.refunds} />}
						{s.expenses > 0 && <Line label={`− Drawer expenses (${s.spent.length})`} value={s.expenses} />}
						{s.coinBuys > 0 && <p className="pl-3 text-[13px] text-muted">includes Coins bought {formatBaht(s.coinBuys)}</p>}
						<div className="mt-1 border-t border-base-200 pt-1">
							<Line label={c ? "Should be" : "Should be now"} value={s.drawer.expected} strong />
						</div>
						{c && (
							<>
								<Line label="Counted" value={s.drawer.counted} strong />
								<p className="text-[13px] text-muted">{mixText(c.drawer_notes)}</p>
								<h3 className="mb-1 mt-4 text-xs font-semibold text-muted">Change bag</h3>
								<Line label="Bag amount" value={s.bag.target} />
								<Line label="Counted" value={s.bag.counted} strong />
								<p className="text-[13px] text-muted">
									<span className={bagWord(s.bag).tone}>{bagWord(s.bag).text}</span> · {mixText(c.bag_notes)}
								</p>
								<FixedNote r={c} />
							</>
						)}
						{opening && (
							<>
								<h3 className="mb-1 mt-4 text-xs font-semibold text-muted">Opening count</h3>
								<Line label={`Bag · ${opening.created_by_name ?? "staff"} ${formatBangkokTime(opening.created_at)}`} value={opening.change_bag} />
								<p className="text-[13px] text-muted">{mixText(opening.bag_notes)}</p>
								<FixedNote r={opening} />
								<Button variant="outline" size="sm" className="mt-2" onClick={() => onFix(opening)}>
									Fix opening count
								</Button>
							</>
						)}
					</div>
					{c && (
						<div className="mt-4 border-t border-base-200 pt-4">
							<Field label="Note" value={v.note} placeholder="What you found out" onChange={(e) => setV((x) => ({ ...x, note: e.target.value }))} />
							<div className="flex gap-2">
								<Button variant="outline" size="sm" onClick={() => onFix(c)}>
									Fix count
								</Button>
								<Button variant="outline" size="sm" loading={reprint.isPending} onClick={() => reprint.mutate(c.id)}>
									Print slip again
								</Button>
							</div>
						</div>
					)}
				</>
			)}
			{s && !s.drawer && (
				<>
					<div className="text-[15px]">
						{s.start != null ? (
							<Line label={s.name === "Morning" ? "Opening count" : "Change bag from the morning"} value={s.start} />
						) : (
							<div className="py-1.5 text-error">No opening count</div>
						)}
						{s.refills > 0 && <Line label="+ Refill" value={s.refills} />}
						<Line label={`+ Cash sales (${s.sales.length})`} value={s.cashSales} />
						{s.refunds > 0 && <Line label={`− Refunds (${s.refunded.length})`} value={s.refunds} />}
						{s.expenses > 0 && <Line label={`− Drawer expenses (${s.spent.length})`} value={s.expenses} />}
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
							<Button variant="outline" size="sm" loading={reprint.isPending} onClick={() => reprint.mutate(c.id)}>
								Print slip again
							</Button>
						</div>
					)}
				</>
			)}
		</Sheet>
	);
};

// The bag as last counted: its notes, and a warning when small notes run low.
const BagCard = ({ report, onCount, onSettings }) => {
	const last = [...report.sessions.map((x) => x.close), report.opening, ...report.bagChecks]
		.filter((r) => r?.bag_notes)
		.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
	return (
		<section aria-label="Change bag" className="flex flex-col gap-2.5 rounded-box bg-base-100 px-4 py-3 shadow-card">
			<div className="flex items-baseline justify-between">
				<h2 className="text-sm font-medium">Change bag</h2>
				{last && <span className="text-[13px] text-muted">Last count {formatBangkokTime(last.created_at)}</span>}
			</div>
			{report.bagMix && (
				<div className="flex flex-wrap gap-x-2.5 gap-y-1.5">
					{NOTES.map((n) => (
						<span key={n} className="inline-flex items-center gap-1.5 text-[12.5px] tabular-nums" aria-label={`${n} × ${report.bagMix[n] ?? 0}`}>
							<Note note={n} label={false} className="h-[15px] w-[26px] !px-0" />× {report.bagMix[n] ?? 0}
						</span>
					))}
				</div>
			)}
			{report.lowSmallNotes && (
				<p className="text-[13px] font-medium text-warning-content">Only {formatBaht(report.smallNotes)} in small notes. Time to change it.</p>
			)}
			<div className="flex gap-2">
				<Button size="sm" variant="outline" onClick={onCount}>
					Count the bag
				</Button>
				<Button size="sm" variant="outline" onClick={onSettings}>
					Bag settings
				</Button>
			</div>
		</section>
	);
};

const countName = (r, records) => {
	if (r.kind === "opening") return "opening";
	const closes = records.filter((x) => x.kind === "close" && x.day === r.day).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
	return closes[0]?.id === r.id ? "morning close" : "evening close";
};

// An admin's own count of the bag. A short bag lists the staff counts since the last admin count that said it was full.
const BagCheckSheet = ({ open, records, bagAmount, onClose }) => {
	const [notes, setNotes] = useState(emptyNotes);
	const [result, setResult] = useState(null);
	const save = useRecordBagCheck();
	const total = notesTotal(notes);
	const close = () => {
		setNotes(emptyNotes());
		setResult(null);
		onClose();
	};
	const submit = () =>
		save.mutate(notes, {
			onSuccess: () => {
				// shortcut: the list covers the loaded week only; an admin check from an earlier week isn't seen.
				const now = { kind: "bag_check", created_at: new Date().toISOString() };
				setResult({ variance: total - bagAmount, said: bagCheckWindow(records, now) });
			},
		});
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && close()}
			title="Count the bag"
			description={`Same notes as staff use. Bag amount ${formatBaht(bagAmount)}.`}
			footer={
				result ? (
					<Button block variant="secondary" onClick={close}>
						Done
					</Button>
				) : (
					<Button block loading={save.isPending} onClick={submit}>
						Save bag count
					</Button>
				)
			}>
			<NoteCounter value={notes} onChange={setNotes} />
			<div className="mt-3 flex items-baseline justify-between">
				<span className="text-[13px] text-muted">You counted</span>
				<span className="text-[22px] font-bold tabular-nums">{formatBaht(total)}</span>
			</div>
			{result && result.variance === 0 && <p className="mt-2 text-[13px] text-success">The bag matches.</p>}
			{result && result.variance !== 0 && (
				<div className="mt-2 text-[13px]">
					<p>
						<b className={result.variance < 0 ? "text-error" : ""}>
							{formatBaht(Math.abs(result.variance))} {result.variance < 0 ? "short." : "over."}
						</b>{" "}
						{result.said.length ? "These counts since your last check said the bag was full:" : "No staff count since your last check said it was full."}
					</p>
					<ul className="mt-1">
						{result.said.map((r) => (
							<li key={r.id} className="flex justify-between border-t border-base-200 py-2 text-sm">
								<span>{`${r.created_by_name ?? "Staff"} · ${countName(r, records)}`}</span>
								<span className="text-muted">
									{format(new Date(r.created_at), "EEE")} {formatBangkokTime(r.created_at)}
								</span>
							</li>
						))}
					</ul>
				</div>
			)}
		</Sheet>
	);
};

const SettingsSheet = ({ open, settings, onClose }) => {
	const [v, setV] = useState(null);
	const save = useSaveCashSettings();
	const form = v ?? { bagAmount: String(settings.bagAmount), coinMargin: String(settings.coinMargin), smallNotesLevel: String(settings.smallNotesLevel) };
	const set = (k) => (e) => setV({ ...form, [k]: digits(e.target.value) });
	const close = () => {
		setV(null);
		onClose();
	};
	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && close()}
			title="Bag settings"
			description="A new bag amount applies from the next count."
			footer={
				<Button block loading={save.isPending} disabled={!(Number(form.bagAmount) > 0)} onClick={() => save.mutate(form, { onSuccess: close })}>
					Save
				</Button>
			}>
			<MoneyInput label="Bag amount" value={form.bagAmount} onChange={set("bagAmount")} />
			<MoneyInput label="Coin margin" hint="Drawer differences under this show as within coin margin." value={form.coinMargin} onChange={set("coinMargin")} />
			<MoneyInput label="Warn when small notes fall under" value={form.smallNotesLevel} onChange={set("smallNotesLevel")} />
		</Sheet>
	);
};

// Everything that moved cash besides sales, in time order.
const events = (data, report) =>
	[
		...report.refills.map((r) => ({ id: `r${r.id}`, at: r.created_at, title: `Refill +${formatBaht(r.amount)}`, sub: r.created_by_name })),
		...(data.undos ?? []).map((u) => ({
			id: `u${u.id}`,
			at: u.undone_at,
			title: `${u.kind === "opening" ? "Opening" : "Close"} count undone`,
			sub: `${u.record.created_by_name ?? "Staff"} counted ${u.kind === "close" ? `drawer ${formatBaht(u.record.income)}, ` : ""}bag ${formatBaht(
				u.record.change_bag
			)} at ${formatBangkokTime(u.record.created_at)} · undone by ${u.undone_by_name ?? "staff"}`,
		})),
		...data.changes.map((c) => ({
			id: `c${c.id}`,
			at: c.created_at,
			title: `${METHOD[c.from_method]} → ${METHOD[c.to_method]} · ${c.order?.order_number ?? ""}`,
			sub: [c.changed_by_name, formatBaht(c.order?.total_amount)].filter(Boolean).join(" · "),
		})),
		...report.sessions.flatMap((s) => [
			...s.refunded.map((o) => ({ id: `f${o.id}`, at: o.closed_at, title: `Refund ${o.order_number} −${formatBaht(o.total_amount)}`, sub: o.cancel_reason })),
			...s.spent.map((e) =>
				isCoinBuy(e)
					? { id: `e${e.id}`, at: e.created_at, title: `Coins bought −${formatBaht(e.amount)}`, sub: ["Still in the shop as coins", e.recorded_by_name].filter(Boolean).join(" · ") }
					: { id: `e${e.id}`, at: e.created_at, title: `${e.description} −${formatBaht(e.amount)}`, sub: e.recorded_by_name }
			),
		]),
	].sort((a, b) => new Date(a.at) - new Date(b.at));

const Activity = ({ title, items, afterClose }) => (
	<section aria-label="Activity" className="rounded-box bg-base-100 shadow-card">
		<div className="px-4 pb-2 pt-3">
			<h2 className="text-sm font-medium">{title}</h2>
		</div>
		{afterClose > 0 && <p className="mx-4 mb-2 rounded-field bg-warning/20 px-3 py-2 text-[13px]">{formatBaht(afterClose)} cash taken after the evening close</p>}
		{items.length === 0 ? (
			<p className="px-4 pb-4 text-[13px] text-muted">No refills, refunds, switches or drawer expenses.</p>
		) : (
			<ul>
				{items.map((e) => (
					<li key={e.id} className="flex gap-2.5 border-t border-base-200 px-4 py-2.5 text-[13px]">
						<span className="w-10 shrink-0 pt-px text-[13px] text-muted tabular-nums">{formatBangkokTime(e.at)}</span>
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
	const settingsQ = useCashSettings();
	const settings = useMemo(() => settingsQ.data ?? DEFAULT_SETTINGS, [settingsQ.data]);
	const byDay = useMemo(() => (q.data ? splitByDay(q.data) : {}), [q.data]);
	const reports = useMemo(() => Object.fromEntries(Object.entries(byDay).map(([d, v]) => [d, v.records.length ? cashDay({ ...v, settings }) : null])), [byDay, settings]);
	const data = byDay[day] ?? EMPTY;
	const report = useMemo(() => cashDay({ ...data, settings }), [data, settings]);
	const [sheet, setSheet] = useState(null); // "bag" | "settings"
	const [open, setOpen] = useState(null);
	const [fixing, setFixing] = useState(null);
	// The evening exists once the morning closes; until then it's a quiet placeholder.
	const sessions = report.sessions.length === 2 ? report.sessions : [report.sessions[0], null];

	return (
		<div>
			<div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center">
				<DatePicker value={date} maxDate={new Date()} onChange={setDate} className="w-full md:w-72" />
				{/* Admins count rarely: a top-bar button on phones, beside the date on wide screens. No reminder dot. */}
				<TopBarAction>
					<Link to="/count-cash" aria-label="Count cash" className="press flex size-12 flex-none items-center justify-center gap-2 rounded-field lg:order-last lg:ml-auto lg:w-auto lg:border lg:border-base-300 lg:bg-base-100 lg:px-4 lg:text-sm lg:font-semibold">
						<Banknote className="size-5" aria-hidden />
						<span className="hidden lg:inline">Count cash</span>
					</Link>
				</TopBarAction>
				<div className="rounded-box bg-base-200 p-1 md:min-w-96">
					<WeekStrip days={week} reports={reports} selected={day} today={today} onPick={setDate} />
				</div>
			</div>

			{q.isError ? (
				<ErrorState title="Couldn't load the cash" onRetry={q.refetch} />
			) : q.isPending ? (
				<div className="grid gap-3 lg:grid-cols-3">
					<div className="skeleton h-28 rounded-box lg:col-span-2" />
					<div className="skeleton h-40 rounded-box" />
				</div>
			) : (
				<div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
					<div className="grid divide-y divide-base-200 overflow-hidden rounded-box bg-base-100 shadow-card md:grid-cols-2 md:divide-x md:divide-y-0">
						{sessions.map((s, i) =>
							s ? (
								<SessionTile key={s.name} s={s} onOpen={setOpen} />
							) : (
								<div key={i} className="px-4 py-3.5" aria-label="Evening: not counted yet">
									<div className="text-[13px] text-muted">Evening</div>
									<div className="mt-0.5 text-2xl font-medium text-muted">Not counted yet</div>
									<div className="mt-0.5 text-[13px] text-muted">Starts after the morning count</div>
								</div>
							)
						)}
					</div>
					<div className="grid gap-3">
						<BagCard report={report} onCount={() => setSheet("bag")} onSettings={() => setSheet("settings")} />
						<Activity title={day === today ? "Today" : format(parseISO(day), "EEE d MMM")} items={events(data, report)} afterClose={report.afterClose} />
					</div>
				</div>
			)}

			<BagCheckSheet open={sheet === "bag"} records={q.data?.records ?? []} bagAmount={Number(settings.bagAmount)} onClose={() => setSheet(null)} />
			<SettingsSheet open={sheet === "settings"} settings={settings} onClose={() => setSheet(null)} />
			<SessionSheet
				key={open?.close?.id ?? open?.name ?? "none"}
				s={open}
				opening={open?.drawer && open.name === report.sessions[0]?.name ? report.opening : null}
				onFix={(r) => {
					setOpen(null);
					setFixing(r);
				}}
				onClose={() => setOpen(null)}
			/>
			<FixCountSheet key={fixing?.id ?? "none"} record={fixing} onClose={() => setFixing(null)} />
		</div>
	);
};

export default Cash;
