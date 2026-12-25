import { useState } from "react";
import { useAddCheckIn, useDecideCheckIn, useEditCheckIns } from "../../queries/checkIns";
import { toBangkokDateString } from "../../utils/dateUtils";
import { dayLabel } from "../employees/employeeLogic";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { DateField, TimeField } from "../ui/PickerFields";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { factsOf, helperName, timeOf } from "./checkInLogic";

// Check-in photos at full size. rows: that day's check-ins of one person that have a photo.
export const PhotoSheet = ({ rows, person, people, urls, onClose }) => (
	<Sheet open onOpenChange={(o) => !o && onClose()} title={person.name} footer={<Button onClick={onClose}>Done</Button>}>
		{rows.map((row) => (
			<figure key={row.id} className="mb-4 last:mb-0">
				<div className="min-h-40 overflow-hidden rounded-[14px] bg-base-300">
					{urls[row.photo_path] && <img src={urls[row.photo_path]} alt={`Photo of ${person.name}`} className="w-full" />}
				</div>
				<figcaption className="mt-2 text-center text-sm tabular-nums text-muted">
					Check {row.kind} {timeOf(row.at)} · photo from {helperName(row, people)}
				</figcaption>
			</figure>
		))}
	</Sheet>
);

// The reasons, for admins only, and the decision. Approving keeps the time they asked.
export const DecideSheet = ({ row, person, people, photoUrl, onClose }) => {
	const decide = useDecideCheckIn();
	const [answer, setAnswer] = useState(null);
	const go = async (ok) => {
		setAnswer(ok);
		await decide.mutateAsync({ id: row.id, ok }).catch(() => {}); // the shared handler has shown the error
		onClose();
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`Approve ${person.name}’s check-${row.kind}?`}
			footer={
				<>
					<Button variant="danger" loading={decide.isPending && answer === false} disabled={decide.isPending} onClick={() => go(false)}>
						Decline
					</Button>
					<Button loading={decide.isPending && answer === true} disabled={decide.isPending} onClick={() => go(true)}>
						Approve
					</Button>
				</>
			}>
			{row.photo_path && (
				<div className="mb-1.5 h-[300px] max-h-[45dvh] overflow-hidden rounded-[14px] bg-base-300">
					{photoUrl && <img src={photoUrl} alt={`Photo of ${person.name}`} className="size-full object-cover" />}
				</div>
			)}
			<dl className="text-[15px]">
				{factsOf(row, people).map(([label, value]) => (
					<div key={label} className="flex justify-between gap-4 border-t border-base-300 py-2.5 first:border-0">
						<dt className="text-muted">{label}</dt>
						<dd className="text-right font-medium tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
		</Sheet>
	);
};

// start: { employeeId, kind, date } to fill the form in.
export const AddTimeSheet = ({ start, employees, onClose }) => {
	const add = useAddCheckIn();
	const [v, setV] = useState({ employeeId: "", kind: "in", time: "", note: "", ...start });
	const [error, setError] = useState("");
	const set = (k) => (value) => {
		setV((s) => ({ ...s, [k]: value }));
		setError("");
	};
	const save = async () => {
		if (!v.employeeId) return setError("Choose who");
		if (!v.time) return setError("Set the time");
		try {
			await add.mutateAsync({ ...v, note: v.note.trim() });
			onClose();
		} catch {
			// the shared handler has shown the error
		}
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title="Add a time"
			footer={
				<>
					<Button variant="danger" onClick={onClose} disabled={add.isPending}>
						Cancel
					</Button>
					<Button onClick={save} loading={add.isPending}>
						Save
					</Button>
				</>
			}>
			<label className="mb-3 block">
				<span className="mb-1.5 block text-[13px] font-medium">Who</span>
				<select className="select w-full" value={v.employeeId} onChange={(e) => set("employeeId")(e.target.value)}>
					<option value="">Choose…</option>
					{employees.map((e) => (
						<option key={e.id} value={e.id}>
							{e.name}
						</option>
					))}
				</select>
			</label>
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">What</div>
				<Segmented
					options={[
						{ value: "in", label: "Check in" },
						{ value: "out", label: "Check out" },
					]}
					value={v.kind}
					onChange={set("kind")}
				/>
			</div>
			<div className="grid grid-cols-2 gap-3">
				<DateField label="Day" value={v.date} max={toBangkokDateString()} onChange={set("date")} />
				<TimeField label="Time" value={v.time} step={1} initial={v.kind === "in" ? "09:00" : "18:00"} onChange={set("time")} />
			</div>
			<Field label="Note, optional" maxLength={120} value={v.note} onChange={(e) => set("note")(e.target.value)} />
			{error && (
				<p role="alert" className="text-sm text-error-content">
					{error}
				</p>
			)}
		</Sheet>
	);
};

// One person's day as it should be. first/last: that day's check-in and check-out (or null).
export const EditTimesSheet = ({ person, date, first, last, onClose }) => {
	const edit = useEditCheckIns();
	const was = { in: timeOf(first.at), out: last ? timeOf(last.at) : "" };
	const [v, setV] = useState({ ...was, note: "" });
	const [error, setError] = useState("");
	const set = (k) => (value) => {
		setV((s) => ({ ...s, [k]: value }));
		setError("");
	};
	const save = async () => {
		if (!v.in && v.out) return setError("Clear the check-out too, or set the check-in");
		if (v.out && v.out <= v.in) return setError("Check-out must be after check-in");
		try {
			await edit.mutateAsync({ employeeId: person.id, date, in: v.in, out: v.out, note: v.note.trim() });
			onClose();
		} catch {
			// the shared handler has shown the error
		}
	};
	return (
		<Sheet
			open
			onOpenChange={(o) => !o && onClose()}
			title={`Edit ${person.name}’s times`}
			description={dayLabel(date)}
			footer={
				<>
					<Button variant="danger" onClick={onClose} disabled={edit.isPending}>
						Cancel
					</Button>
					<Button onClick={save} loading={edit.isPending} disabled={v.in === was.in && v.out === was.out}>
						Save
					</Button>
				</>
			}>
			<div className="grid grid-cols-2 gap-3">
				<TimeField label="Check in" value={v.in} step={1} optional placeholder="None" initial={was.in} onChange={set("in")} />
				<TimeField label="Check out" value={v.out} step={1} optional placeholder="None" initial={was.out || "18:00"} onChange={set("out")} />
			</div>
			<Field label="Reason, optional" maxLength={120} value={v.note} onChange={(e) => set("note")(e.target.value)} />
			{!v.in && !v.out && <p className="text-sm text-muted">Saving removes this day’s check-in.</p>}
			{error && (
				<p role="alert" className="text-sm text-error-content">
					{error}
				</p>
			)}
		</Sheet>
	);
};
