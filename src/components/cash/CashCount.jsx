import { useState } from "react";
import { Banknote, CheckCircle2 } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { MoneyInput } from "../ui/Field";
import { Button } from "../ui/Button";
import { useCashNextStep, useRecordCashCount } from "../../queries/cash";
import { reminderDue } from "../../utils/cashLogic";
import { showToast } from "../../utils/toastUtils";

const STEPS = {
	opening: {
		title: "Opening count",
		hint: "Count before the first order.",
		fields: [
			["changeBag", "Change bag"],
			["income", "Income drawer"],
		],
	},
	close0: {
		title: "Close the morning",
		hint: "Roll the income with the paper as usual, then type the same amounts.",
		fields: [
			["income", "Rolled income"],
			["changeBag", "Change bag left"],
		],
	},
	close1: {
		title: "Close the evening",
		hint: "Roll the income with the paper as usual, then type the same amounts.",
		fields: [
			["income", "Rolled income"],
			["changeBag", "Change bag left"],
		],
	},
};

const digits = (v) => v.replace(/[^\d.]/g, "");

// The count is blind: staff type what they counted and see only "Saved". Admins see the variance.
const CountSheet = ({ open, step, onClose }) => {
	const [v, setV] = useState({ changeBag: "", income: "" });
	const [saved, setSaved] = useState(false);
	const record = useRecordCashCount();
	const key = step?.next === "close" ? `close${Math.min(step.closes, 1)}` : step?.next;
	const s = STEPS[key];
	const close = () => {
		setV({ changeBag: "", income: "" });
		setSaved(false);
		onClose();
	};
	const save = () =>
		record.mutate(
			{ kind: step.next, changeBag: v.changeBag, income: v.income },
			{ onSuccess: () => setSaved(true), onError: (e) => showToast.error(e?.message || "Couldn't save the count") }
		);

	return (
		<Sheet
			open={open}
			onOpenChange={(o) => !o && close()}
			title={saved ? "Cash count" : s?.title ?? "Cash count"}
			footer={
				saved || !s ? (
					<Button block variant="secondary" onClick={close}>
						Done
					</Button>
				) : (
					<Button block loading={record.isPending} disabled={v.changeBag === "" || v.income === ""} onClick={save}>
						Save count
					</Button>
				)
			}>
			{saved ? (
				<div className="flex flex-col items-center gap-2 py-6 text-center">
					<CheckCircle2 className="size-10 text-success" aria-hidden />
					<div className="text-lg font-semibold">Saved</div>
				</div>
			) : !s ? (
				<p className="py-6 text-center text-muted">Both sessions are counted today.</p>
			) : (
				<>
					<p className="mb-3 text-sm text-muted">{s.hint}</p>
					{s.fields.map(([k, label], i) => (
						<MoneyInput key={k} label={label} autoFocus={i === 0} value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: digits(e.target.value) }))} />
					))}
				</>
			)}
		</Sheet>
	);
};

// POS top bar: opens the count; a dot when the opening is missing or a close is late.
export const CashButton = () => {
	const [open, setOpen] = useState(false);
	const { data: step } = useCashNextStep();
	const due = reminderDue(step);
	return (
		<>
			<button
				type="button"
				aria-label={due ? "Cash count (due)" : "Cash count"}
				onClick={() => setOpen(true)}
				className="press relative flex size-12 flex-none items-center justify-center rounded-field">
				<Banknote className="size-5" aria-hidden />
				{due && <span className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-error" aria-hidden />}
			</button>
			<CountSheet open={open} step={step} onClose={() => setOpen(false)} />
		</>
	);
};
