import { useEffect, useState } from "react";
import { Copy, Plus, X } from "lucide-react";
import { FormPage } from "../ui/FormPage";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { useSavePayslip, useSetDeducted } from "../../queries/employees";
import { payslipRow, slipInputs } from "./usePayDrafts";
import { dayLabel, lengthLabel, monthLabel, payText, shortDate } from "./employeeLogic";
import { formatBaht } from "../../utils/money";
import { showToast } from "../../utils/toastUtils";
import { STATUS, copyAccount, statusOf } from "./payslipStatus";

const Line = ({ label, detail, amount, children }) => (
	<div className="flex items-center gap-2 border-b border-base-300 py-2 last:border-0">
		{children}
		<span className="min-w-0 flex-1">
			<span className="block text-sm">{label}</span>
			{detail && <span className="block text-xs text-muted">{detail}</span>}
		</span>
		<span className={`tabular-nums ${amount < 0 ? "text-error-content" : ""}`}>{amount < 0 ? `−${formatBaht(-amount)}` : formatBaht(amount)}</span>
	</div>
);

const Group = ({ title, children }) => (
	<section className="mb-4">
		<h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
		{children}
	</section>
);

// One person's payslip for the month: check, adjust, then Generate (or Save changes).
// row: from usePayDrafts. onDone: after a save (Check drafts moves to the next).
const PayslipEditor = ({ row, month, onOpenChange, onDone }) => {
	const [inputs, setInputs] = useState(() => slipInputs(row.payslip));
	const [confirm, setConfirm] = useState(false);
	const save = useSavePayslip();
	const setDeducted = useSetDeducted();
	const { employee, payslip } = row;
	useEffect(() => {
		setInputs(slipInputs(row.payslip));
		setConfirm(false);
	}, [row.employee.id, row.payslip]);

	const slip = row.recompute(inputs);
	const by = (k) => slip.lines.filter((l) => l.kind === k);
	const base = by("base")[0];
	const trips = by("trips")[0];
	const reward = by("reward")[0];
	const status = statusOf(row);
	const setManual = (i, patch) => setInputs((s) => ({ ...s, manualLines: s.manualLines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

	const go = async () => {
		if (!payslip && !confirm) return setConfirm(true);
		const clean = { ...inputs, manualLines: inputs.manualLines.filter((l) => l.label.trim() && Number(l.amount)).map((l) => ({ label: l.label.trim(), amount: Number(l.amount) })) };
		try {
			await save.mutateAsync(payslipRow({ employee, payslip, slip: row.recompute(clean) }, month, clean));
			onDone?.();
		} catch (e) {
			showToast.error(e.message);
		}
	};

	return (
		<FormPage
			open
			onOpenChange={onOpenChange}
			title={`${employee.name} · ${monthLabel(month)}`}
			footer={
				<>
					{payslip ? (
						<a className="btn btn-outline border-base-300" href={`/payslips/${payslip.id}`} target="_blank" rel="noreferrer">
							Preview
						</a>
					) : (
						<Button variant="secondary" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
					)}
					<Button loading={save.isPending} onClick={go}>
						{payslip ? "Save changes" : confirm ? `Yes, generate ${formatBaht(slip.net)}` : "Generate"}
					</Button>
				</>
			}>
			<div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
				<Badge tone={STATUS[status][0]}>{STATUS[status][1]}</Badge>
				{payslip?.number && <span className="text-muted">{payslip.number}</span>}
				{payslip?.edited_after_paid_at && <Badge tone="warning">Edited after payment</Badge>}
				<span className="ml-auto text-muted">{payText(employee)}</span>
			</div>

			<Group title="Pay">
				{slip.salaried ? (
					<Line label={base.label} detail={base.detail} amount={base.amount} />
				) : (
					<Line label="Working days" detail={`× ${formatBaht(employee.daily_rate)} · shop open ${slip.shopDays} days`} amount={base.amount}>
						<input
							type="number"
							min="0"
							max={slip.daysInMonth}
							aria-label="Working days"
							className="input input-sm w-16 tabular-nums"
							value={inputs.workingDays ?? base.days}
							onChange={(e) => setInputs((s) => ({ ...s, workingDays: e.target.value === "" ? null : Number(e.target.value) }))}
						/>
					</Line>
				)}
			</Group>

			<Group title="Absences">
				{!by("absence").length && <p className="py-2 text-sm text-muted">None this month.</p>}
				{by("absence").map((a) => (
					<Line
						key={a.id}
						label={`${dayLabel(a.date)} · ${a.absenceKind === "absent" ? "absent" : "day-off"}, ${lengthLabel(a.points).toLowerCase()}`}
						detail={[a.reason && `“${a.reason}”`, a.deducted ? null : "forgiven"].filter(Boolean).join(" · ") || null}
						amount={a.amount}>
						<input
							type="checkbox"
							className="checkbox checkbox-sm"
							aria-label="Take it off their pay"
							title="Take it off their pay"
							checked={a.deducted}
							onChange={(e) => setDeducted.mutate({ id: a.id, deducted: e.target.checked })}
						/>
					</Line>
				))}
				{by("absence").length > 0 && <p className="mt-1 text-xs text-muted">Untick to forgive. It's the same tick as when the day was approved.</p>}
			</Group>

			<Group title="Added">
				<Line label="Trip fees" detail={`${trips.trips} trips · ${trips.orders} orders${payslip?.status === "paid" ? " · as saved" : ""}`} amount={trips.amount} />
				<Line label="Perfect month reward" detail={reward.earned ? null : "Not earned: time off this month, or joined mid-month"} amount={reward.amount}>
					<input
						type="checkbox"
						className="checkbox checkbox-sm"
						aria-label="Perfect month reward"
						disabled={!reward.earned}
						checked={reward.on}
						onChange={(e) => setInputs((s) => ({ ...s, reward: e.target.checked }))}
					/>
				</Line>
				{inputs.manualLines.map((l, i) => (
					<div key={i} className="flex items-center gap-2 border-b border-base-300 py-2">
						<input className="input input-sm min-w-0 flex-1" placeholder="e.g. Overtime" aria-label="Line name" value={l.label} onChange={(e) => setManual(i, { label: e.target.value })} />
						<input
							className="input input-sm w-24 tabular-nums"
							inputMode="numeric"
							placeholder="฿ (− to take off)"
							aria-label="Amount"
							value={l.amount}
							onChange={(e) => setManual(i, { amount: e.target.value })}
						/>
						<button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Remove line" onClick={() => setInputs((s) => ({ ...s, manualLines: s.manualLines.filter((_, j) => j !== i) }))}>
							<X className="size-4" aria-hidden />
						</button>
					</div>
				))}
				<button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setInputs((s) => ({ ...s, manualLines: [...s.manualLines, { label: "", amount: "" }] }))}>
					<Plus className="size-4" aria-hidden /> Add a line
				</button>
			</Group>

			<Group title="Taken off">
				{!by("advance").length && !by("mistake").length && <p className="py-2 text-sm text-muted">No advances or mistakes this month.</p>}
				{by("advance").map((a) => (
					<Line key={a.id} label={`Advance · ${shortDate(a.date)}`} detail={a.note ? `“${a.note}”` : null} amount={a.amount} />
				))}
				{by("mistake").map((m) => (
					<Line key={m.id} label={`Mistake · ${shortDate(m.date)}`} detail={m.note} amount={m.amount} />
				))}
			</Group>

			<Group title="Paid by">
				{slip.payMethod === "bank" ? (
					<div className="flex items-center justify-between gap-2 text-sm">
						<span>
							{employee.bank_name} <span className="tabular-nums">{employee.bank_account}</span>
						</span>
						<Button size="sm" variant="secondary" onClick={() => copyAccount(employee)}>
							<Copy className="size-4" aria-hidden /> Copy
						</Button>
					</div>
				) : (
					<p className="text-sm">Cash</p>
				)}
			</Group>

			<div className="flex items-baseline justify-between rounded-box bg-base-200 p-4">
				<span className="font-semibold">Net pay</span>
				<b className="text-2xl tabular-nums">{formatBaht(slip.net)}</b>
			</div>
			{confirm && !payslip && <p className="mt-2 text-sm text-muted">Generating saves this payslip. You can still edit it until it's paid, and after.</p>}
		</FormPage>
	);
};

export default PayslipEditor;
