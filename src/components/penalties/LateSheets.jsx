import { useState } from "react";
import { useExcuseLate, useLateTalk } from "../../queries/penalties";
import { timeOf } from "../checkIns/checkInLogic";
import { dayLabel } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Sheet } from "../ui/Sheet";
import { LEVELS, minutesText, nthText, resultText } from "./lateLogic";

// One late: excuse it, or count it again.
export const ExcuseSheet = ({ person, late, onClose }) => {
	const excuse = useExcuseLate();
	const [reason, setReason] = useState("");
	const go = async () => {
		try {
			await excuse.mutateAsync(late.excused ? { employeeId: person.id, date: late.work_date, on: false } : { employeeId: person.id, date: late.work_date, on: true, reason: reason.trim() });
			onClose();
		} catch {
			// the shared handler has shown the error
		}
	};
	const facts = [
		["Shift start", late.shift_start.slice(0, 5)],
		["Checked in", timeOf(late.in_at)],
		...(late.excused
			? [["Excused by", late.excused_by ?? "An admin"], ...(late.reason ? [["Reason", late.reason]] : [])]
			: [
					[LEVELS[late.level], `${nthText(late.nth)} time`],
					["Result", resultText(late)],
				]),
	];
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`${person.name}, ${minutesText(late.minutes)} late`}
			footer={
				<>
					<Button variant="danger" disabled={excuse.isPending} onClick={onClose}>
						Cancel
					</Button>
					<Button loading={excuse.isPending} onClick={go}>
						{late.excused ? "Undo" : "Excuse"}
					</Button>
				</>
			}>
			<dl className="mb-3 text-[15px]">
				{facts.map(([label, value]) => (
					<div key={label} className="flex justify-between gap-4 border-t border-base-300 py-2.5 first:border-0">
						<dt className="text-muted">{label}</dt>
						<dd className="text-right font-medium tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
			{!late.excused && <Field label="Reason, optional" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />}
		</Sheet>
	);
};

const Choice = ({ type, checked, onChange, name, children }) => (
	<label className="flex min-h-12 cursor-pointer items-center gap-3 text-[15px] font-semibold">
		<input type={type} name={name} checked={checked} onChange={onChange} className={type === "radio" ? "radio radio-primary radio-sm" : "checkbox checkbox-primary checkbox-sm"} />
		{children}
	</label>
);

// A talk to have. Saving sends the warning to their phone; the 4th time over 45 minutes also needs a cleaning.
export const TalkSheet = ({ person, late, onClose }) => {
	const talk = useLateTalk();
	const choose = late.level === "long" && late.nth === 4;
	const [cleaning, setCleaning] = useState("fridge");
	const [talked, setTalked] = useState(false);
	const go = async () => {
		try {
			await talk.mutateAsync({ employeeId: person.id, date: late.work_date, cleaning: choose ? cleaning : null });
			onClose();
		} catch {
			// the shared handler has shown the error
		}
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`${person.name}, ${nthText(late.nth)} time`}
			description={`${minutesText(late.minutes)} late on ${dayLabel(late.work_date)}`}
			footer={
				<>
					<Button variant="danger" disabled={talk.isPending} onClick={onClose}>
						Cancel
					</Button>
					<Button disabled={!talked} loading={talk.isPending} onClick={go}>
						Save
					</Button>
				</>
			}>
			{choose && (
				<fieldset className="mb-1">
					<legend className="mb-1 text-[13px] font-medium">Clean alone, with the grease filter</legend>
					<Choice type="radio" name="cleaning" checked={cleaning === "fridge"} onChange={() => setCleaning("fridge")}>
						Fridge
					</Choice>
					<Choice type="radio" name="cleaning" checked={cleaning === "ice_bucket"} onChange={() => setCleaning("ice_bucket")}>
						Ice bucket
					</Choice>
				</fieldset>
			)}
			<Choice type="checkbox" checked={talked} onChange={(e) => setTalked(e.target.checked)}>
				I have talked with {person.name}
			</Choice>
		</Sheet>
	);
};
