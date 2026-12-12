import { useEffect, useState } from "react";
import { FormPage } from "../ui/FormPage";
import { Field } from "../ui/Field";
import { Segmented } from "../ui/Segmented";
import { Button } from "../ui/Button";
import { useAddTimeOff, useRequestDayOff } from "../../queries/employees";
import { toBangkokDateString } from "../../utils/dateUtils";
import { showToast } from "../../utils/toastUtils";

export const DeductCheck = ({ checked, onChange }) => (
	<label className="my-3 flex cursor-pointer items-start gap-2.5 rounded-box bg-base-200 p-3 text-[13px]">
		<input type="checkbox" className="checkbox checkbox-sm mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
		<span>
			<span className="font-medium">Take it off their pay</span>
			<span className="block text-muted">Untick for visa or work permit trips. Any day off still cancels the ฿1,000 reward.</span>
		</span>
	</label>
);

// Admin: "+ Add" (a day-off or an absence, approved at once). Staff (mode "request"): "Ask for a day off".
// employees: the people to pick from (admin); employeeId: fixed person (profile, or the staff member).
const TimeOffForm = ({ open, onOpenChange, mode = "admin", employees = [], employeeId = null, defaultDate }) => {
	const today = toBangkokDateString();
	const [v, setV] = useState({});
	const add = useAddTimeOff();
	const request = useRequestDayOff();

	useEffect(() => {
		if (open)
			setV({ who: employeeId ?? "", kind: "day_off", from: defaultDate ?? today, to: defaultDate ?? today, points: 1, reason: "", deducted: true, error: "" });
	}, [open, employeeId, defaultDate, today]);

	const set = (k) => (e) => setV((s) => ({ ...s, [k]: e?.target ? e.target.value : e, error: "" }));
	const save = async () => {
		if (!v.who) return setV((s) => ({ ...s, error: "Choose who" }));
		if (v.to < v.from) return setV((s) => ({ ...s, error: "The end date is before the start date" }));
		const half = v.points === 0.5;
		const to = half ? v.from : v.to;
		try {
			if (mode === "request") await request.mutateAsync({ employeeId: v.who, from: v.from, to, points: v.points, reason: v.reason });
			else await add.mutateAsync({ employeeId: v.who, kind: v.kind, from: v.from, to, points: v.points, reason: v.reason, deducted: v.deducted });
			onOpenChange(false);
		} catch (e) {
			setV((s) => ({ ...s, error: e.message }));
			if (!e.message) showToast.error("Couldn't save");
		}
	};

	const req = mode === "request";
	return (
		<FormPage
			open={open}
			onOpenChange={onOpenChange}
			title={req ? "Ask for a day off" : "Add time off"}
			description={req ? "The shop sees it on the Time off tab and decides. You'll see the answer on your profile." : "A day-off someone asked for in person, or an absence. It is approved straight away."}
			footer={
				<>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button loading={add.isPending || request.isPending} onClick={save}>
						{req ? "Send request" : "Add"}
					</Button>
				</>
			}>
			{!req && (
				<>
					<div className="mb-3">
						<div className="mb-1.5 text-[13px] font-medium">Kind</div>
						<Segmented
							options={[
								{ value: "day_off", label: "Day-off" },
								{ value: "absent", label: "Absent" },
							]}
							value={v.kind}
							onChange={set("kind")}
						/>
					</div>
					{!employeeId && (
						<label className="mb-3 block">
							<span className="mb-1.5 block text-[13px] font-medium">Employee</span>
							<select className="select w-full" value={v.who ?? ""} onChange={set("who")}>
								<option value="">Choose…</option>
								{employees.map((e) => (
									<option key={e.id} value={e.id}>
										{e.name}
									</option>
								))}
							</select>
						</label>
					)}
				</>
			)}
			<div className="mb-3">
				<div className="mb-1.5 text-[13px] font-medium">Length</div>
				<Segmented
					options={[
						{ value: 1, label: "Full day" },
						{ value: 0.5, label: "Half day" },
					]}
					value={v.points}
					onChange={set("points")}
				/>
			</div>
			<div className="grid grid-cols-2 gap-3">
				<Field label={v.points === 0.5 ? "Date" : "From"} type="date" value={v.from ?? ""} min={req ? today : undefined} onChange={(e) => setV((s) => ({ ...s, from: e.target.value, to: s.to < e.target.value ? e.target.value : s.to, error: "" }))} />
				{v.points !== 0.5 && <Field label="To" type="date" value={v.to ?? ""} min={v.from} onChange={set("to")} />}
			</div>
			<Field label={req ? "Reason" : "Reason (optional)"} value={v.reason ?? ""} onChange={set("reason")} placeholder="e.g. visa appointment" />
			{!req && <DeductCheck checked={v.deducted} onChange={set("deducted")} />}
			{v.error && <p className="text-sm text-error-content">{v.error}</p>}
		</FormPage>
	);
};

export default TimeOffForm;
