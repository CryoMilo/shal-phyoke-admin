import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { DatePicker } from "../components/ui/DatePicker";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Sheet } from "../components/ui/Sheet";
import { Field, MoneyInput } from "../components/ui/Field";
import { ErrorState } from "../components/ui/ErrorState";
import { useAddRefill, useCashDay, useUpdateCashRecord } from "../queries/cash";
import { cashDay } from "../utils/cashLogic";
import { formatBaht } from "../utils/money";
import { formatBangkokTime, toBangkokDateString } from "../utils/dateUtils";

const digits = (v) => v.replace(/[^\d.]/g, "");
const METHOD = { cash: "Cash", qr: "QR" };

const varianceTone = (v) => (v === 0 ? "success" : v < 0 ? "error" : "warning");

const Line = ({ label, value, sign = "", strong = false, sub }) => (
	<div className={`flex justify-between gap-3 py-1 ${strong ? "border-t border-base-200 pt-2 font-semibold" : "text-base-content/80"}`}>
		<span>
			{label}
			{sub && <span className="ml-1 text-xs text-muted">{sub}</span>}
		</span>
		<span className="tabular-nums">
			{sign}
			{formatBaht(value)}
		</span>
	</div>
);

const NoteSheet = ({ record, onClose }) => {
	const [v, setV] = useState({ note: record?.note ?? "", recount: record?.recount != null ? String(record.recount) : "" });
	const save = useUpdateCashRecord();
	return (
		<Sheet
			open={!!record}
			onOpenChange={(o) => !o && onClose()}
			title="Note on this count"
			footer={
				<Button block loading={save.isPending} onClick={() => save.mutate({ id: record.id, ...v }, { onSuccess: onClose })}>
					Save note
				</Button>
			}>
			{record && (
				<>
					<p className="mb-3 text-sm text-muted">
						{record.created_by_name ?? "Someone"} wrote {formatBaht(record.income)} rolled income on the paper.
					</p>
					<MoneyInput label="Your count of the rolled income" value={v.recount} onChange={(e) => setV((x) => ({ ...x, recount: digits(e.target.value) }))} />
					<Field label="Note" value={v.note} placeholder="What you found out" onChange={(e) => setV((x) => ({ ...x, note: e.target.value }))} />
				</>
			)}
		</Sheet>
	);
};

const Session = ({ s, onNote }) => {
	const [open, setOpen] = useState(false);
	const c = s.close;
	return (
		<section aria-label={s.name} className="rounded-box bg-base-100 p-4 shadow-card">
			<div className="mb-2 flex items-center justify-between gap-2">
				<h2 className="font-semibold">{s.name}</h2>
				{s.variance != null && <Badge tone={varianceTone(s.variance)}>{s.variance === 0 ? "Balanced" : formatBaht(s.variance)}</Badge>}
			</div>
			<div className="text-sm">
				{s.start != null ? <Line label={s.name === "Morning" ? "Opening count" : "Change bag from morning"} value={s.start} /> : <p className="py-1 text-error">No opening count</p>}
				{s.refills > 0 && <Line label="Refills" sign="+" value={s.refills} />}
				<Line label="Cash sales" sub={`${s.sales.length}`} sign="+" value={s.cashSales} />
				{s.refunds > 0 && <Line label="Cash refunds" sub={`${s.refunded.length}`} sign="−" value={s.refunds} />}
				{s.expenses > 0 && <Line label="Drawer expenses" sub={`${s.spent.length}`} sign="−" value={s.expenses} />}
				{s.expected != null && <Line label="Expected" value={s.expected} strong />}
				{c ? (
					<>
						<Line label="Counted" sub={`${c.created_by_name ?? ""} · ${formatBangkokTime(c.created_at)}`} value={s.counted} strong />
						<div className="text-xs text-muted">
							Rolled income {formatBaht(c.income)} · change bag {formatBaht(c.change_bag)}
							{c.recount != null && <> · your count {formatBaht(c.recount)}</>}
						</div>
						{c.note && <p className="mt-2 rounded-field bg-base-200 px-3 py-2">{c.note}</p>}
					</>
				) : (
					<p className="mt-2 text-muted">Not counted yet</p>
				)}
			</div>
			<div className="mt-3 flex flex-wrap gap-2">
				{(s.sales.length > 0 || s.refunded.length > 0 || s.spent.length > 0) && (
					<Button size="sm" variant="secondary" onClick={() => setOpen((x) => !x)}>
						{open ? "Hide details" : "Details"}
					</Button>
				)}
				{c && (
					<Button size="sm" variant="secondary" onClick={() => onNote(c)}>
						{c.note || c.recount != null ? "Edit note" : "Add a note"}
					</Button>
				)}
			</div>
			{open && (
				<ul className="mt-3 divide-y divide-base-200 text-sm">
					{s.sales.map((o) => (
						<li key={`s${o.id}`} className="flex justify-between py-1.5">
							<span>
								{o.order_number} <span className="text-muted">{formatBangkokTime(o.paid_at)}</span>
							</span>
							<span className="tabular-nums">{formatBaht(o.total_amount)}</span>
						</li>
					))}
					{s.refunded.map((o) => (
						<li key={`r${o.id}`} className="flex justify-between py-1.5 text-error">
							<span>
								Refund {o.order_number} {o.cancel_reason && <span className="text-muted">· {o.cancel_reason}</span>}
							</span>
							<span className="tabular-nums">−{formatBaht(o.total_amount)}</span>
						</li>
					))}
					{s.spent.map((e) => (
						<li key={`e${e.id}`} className="flex justify-between py-1.5">
							<span>
								{e.description} <span className="text-muted">· {e.recorded_by_name}</span>
							</span>
							<span className="tabular-nums">−{formatBaht(e.amount)}</span>
						</li>
					))}
				</ul>
			)}
		</section>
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
			footer={
				<Button block loading={add.isPending} disabled={!(Number(amount) > 0)} onClick={() => add.mutate(amount, { onSuccess: close })}>
					Save refill
				</Button>
			}>
			<p className="mb-3 text-sm text-muted">Money you put into the change bag now. It's added to the session's expected cash.</p>
			<MoneyInput label="Amount" autoFocus value={amount} onChange={(e) => setAmount(digits(e.target.value))} />
		</Sheet>
	);
};

// Admins: one day's cash, per session: expected against the staff's blind count.
const Cash = () => {
	const [date, setDate] = useState(() => new Date());
	const day = toBangkokDateString(date);
	const q = useCashDay(day);
	const report = useMemo(() => (q.data ? cashDay(q.data) : null), [q.data]);
	const [refilling, setRefilling] = useState(false);
	const [noting, setNoting] = useState(null);
	// The evening only starts once the morning is closed; until then it shows as not counted.
	const sessions = report ? [...report.sessions, null].slice(0, 2) : [];

	return (
		<div className="mx-auto max-w-3xl">
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<DatePicker value={date} maxDate={new Date()} onChange={setDate} className="w-full md:w-72" />
				<Button className="h-11 min-h-11" onClick={() => setRefilling(true)}>
					<Plus className="size-[18px]" aria-hidden />
					Refill change bag
				</Button>
			</div>

			{q.isError ? (
				<ErrorState title="Couldn't load the cash" onRetry={q.refetch} />
			) : q.isPending || !report ? (
				<div className="skeleton h-64 rounded-box" />
			) : (
				<div className="space-y-3">
					<div className="grid gap-3 md:grid-cols-2">
						{sessions.map((s, i) =>
							s?.name ? (
								<Session key={s.name} s={s} onNote={setNoting} />
							) : (
								<section key={i} aria-label="Evening" className="rounded-box bg-base-100 p-4 shadow-card">
									<h2 className="mb-2 font-semibold">Evening</h2>
									<p className="text-sm text-muted">Not counted yet</p>
								</section>
							)
						)}
					</div>

					{report.afterClose > 0 && (
						<p className="rounded-box bg-warning/20 p-3 text-sm">{formatBaht(report.afterClose)} in cash was taken after the evening close.</p>
					)}

					{(report.refills.length > 0 || q.data.changes.length > 0) && (
						<section className="rounded-box bg-base-100 p-4 text-sm shadow-card">
							{report.refills.length > 0 && (
								<>
									<h2 className="mb-1 font-semibold">Refills</h2>
									<ul className="mb-3">
										{report.refills.map((r) => (
											<li key={r.id} className="flex justify-between py-1">
												<span>
													{r.created_by_name} <span className="text-muted">{formatBangkokTime(r.created_at)}</span>
												</span>
												<span className="tabular-nums">{formatBaht(r.amount)}</span>
											</li>
										))}
									</ul>
								</>
							)}
							{q.data.changes.length > 0 && (
								<>
									<h2 className="mb-1 font-semibold">Payment switches</h2>
									<ul>
										{q.data.changes.map((c) => (
											<li key={c.id} className="flex justify-between gap-3 py-1">
												<span>
													{c.order?.order_number} <span className="text-muted">{formatBangkokTime(c.created_at)}</span>
													<span className="block text-xs text-muted">{`${METHOD[c.from_method]} → ${METHOD[c.to_method]} · ${c.changed_by_name ?? ""}`}</span>
												</span>
												<span className="tabular-nums">{formatBaht(c.order?.total_amount)}</span>
											</li>
										))}
									</ul>
								</>
							)}
						</section>
					)}
				</div>
			)}

			<RefillSheet open={refilling} onClose={() => setRefilling(false)} />
			<NoteSheet key={noting?.id ?? "none"} record={noting} onClose={() => setNoting(null)} />
		</div>
	);
};

export default Cash;
